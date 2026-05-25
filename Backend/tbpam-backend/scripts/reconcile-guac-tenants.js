#!/usr/bin/env node
/**
 * Plan 4 — reconcile orphaned Guacamole entities to a tenant.
 *
 * Finds every `guacamole_connection / guacamole_connection_group / guacamole_user
 * (via guacamole_entity) / guacamole_user_group` that has no matching row in the
 * corresponding `tbpam_tenant_*_map`, and pins each one to a chosen tenant
 * (default: `default`) via `attachExistingGuacResourceToTenant`.
 *
 * Safe to run any time:
 *   * Idempotent — entities already mapped are skipped.
 *   * Read-only under `--dry-run`.
 *   * Failures are per-entity; the loop continues and reports a summary.
 *
 * Usage:
 *   node scripts/reconcile-guac-tenants.js \
 *       --tenant-id 00000000-0000-0000-0000-000000000001 \
 *       --tenant-code default \
 *       [--dry-run] [--limit 1000] [--types connection,user,user_group,connection_group]
 *
 * Exit codes: 0 success, 1 arg/config error, 2 one or more per-entity failures.
 */

import { fileURLToPath } from 'url';
import path from 'path';
import { query, closeAllPools } from '../src/config/db.js';
import {
    attachExistingGuacResourceToTenant,
    GuacResourceNotFoundError,
} from '../src/services/guacTenantOps.js';

const DEFAULT_LIMIT = 5000;
const ALL_TYPES = ['connection_group', 'connection', 'user_group', 'user'];

// ───────────────────────────── CLI parsing ─────────────────────────────────

const parseArgs = (argv) => {
    const out = { dryRun: false, limit: DEFAULT_LIMIT, types: ALL_TYPES, tenantCode: 'default' };
    for (let i = 0; i < argv.length; i++) {
        const tok = argv[i];
        const take = () => argv[++i];
        switch (tok) {
            case '--tenant-id':   out.tenantId = take(); break;
            case '--tenant-code': out.tenantCode = take(); break;
            case '--dry-run':     out.dryRun = true; break;
            case '--limit':       out.limit = Number.parseInt(take(), 10) || DEFAULT_LIMIT; break;
            case '--types':       out.types = take().split(',').map((s) => s.trim()).filter(Boolean); break;
            case '-h': case '--help': out.help = true; break;
            default:
                console.error(`[reconcile] unknown flag: ${tok}`);
                process.exit(1);
        }
    }
    return out;
};

const usage = () => `
Usage: reconcile-guac-tenants.js --tenant-id <uuid> [options]

Required:
  --tenant-id <uuid>               Target tenant UUID (from gateway tenants.id)

Optional:
  --tenant-code <code>             default: default
  --dry-run                        list orphans only, no writes
  --limit <n>                      max entities processed per type (default 5000)
  --types <csv>                    connection_group,connection,user_group,user
                                   default: all four (ordered to create parents first)
`.trim();

// ──────────────────────── orphan discovery queries ─────────────────────────

const findOrphans = async (type, limit) => {
    if (type === 'connection_group') {
        const res = await query(
            `SELECT gcg.connection_group_id AS id,
                    gcg.connection_group_name AS name,
                    gcg.parent_id
               FROM guacamole_connection_group gcg
          LEFT JOIN tbpam_tenant_connection_group_map m
                 ON m.connection_group_id = gcg.connection_group_id
              WHERE m.id IS NULL
              ORDER BY gcg.connection_group_id
              LIMIT $1`,
            [limit],
        );
        return res.rows.map((r) => ({ type, name: r.name, parentGroupId: r.parent_id ?? null, rawId: r.id }));
    }
    if (type === 'connection') {
        const res = await query(
            `SELECT gc.connection_id AS id,
                    gc.connection_name AS name,
                    gc.parent_id
               FROM guacamole_connection gc
          LEFT JOIN tbpam_tenant_connection_map m
                 ON m.connection_id = gc.connection_id
              WHERE m.id IS NULL
              ORDER BY gc.connection_id
              LIMIT $1`,
            [limit],
        );
        return res.rows.map((r) => ({ type, name: r.name, parentGroupId: r.parent_id ?? null, rawId: r.id }));
    }
    if (type === 'user_group') {
        const res = await query(
            `SELECT gug.user_group_id AS id,
                    ge.name AS name
               FROM guacamole_user_group gug
               JOIN guacamole_entity ge ON ge.entity_id = gug.entity_id
          LEFT JOIN tbpam_tenant_user_group_map m
                 ON m.user_group_id = gug.user_group_id
              WHERE m.id IS NULL
              ORDER BY gug.user_group_id
              LIMIT $1`,
            [limit],
        );
        return res.rows.map((r) => ({ type, name: r.name, rawId: r.id }));
    }
    if (type === 'user') {
        const res = await query(
            `SELECT gu.user_id AS id,
                    ge.entity_id AS entity_id,
                    ge.name AS name
               FROM guacamole_user gu
               JOIN guacamole_entity ge ON ge.entity_id = gu.entity_id
          LEFT JOIN tbpam_tenant_user_map m
                 ON m.entity_id = ge.entity_id
              WHERE m.id IS NULL
              ORDER BY gu.user_id
              LIMIT $1`,
            [limit],
        );
        return res.rows.map((r) => ({ type, name: r.name, rawId: r.id, entityId: r.entity_id }));
    }
    throw new Error(`findOrphans: unsupported type '${type}'`);
};

// ─────────────────────────────── main loop ─────────────────────────────────

const main = async () => {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) { console.log(usage()); process.exit(0); }
    if (!args.tenantId) {
        console.error(usage());
        console.error('\n[reconcile] --tenant-id is required');
        process.exit(1);
    }

    const summary = {
        tenantId: args.tenantId,
        tenantCode: args.tenantCode,
        dryRun: args.dryRun,
        byType: {},
        totals: { found: 0, pinned: 0, skipped: 0, failed: 0 },
    };

    for (const type of args.types) {
        if (!ALL_TYPES.includes(type)) {
            console.error(`[reconcile] unsupported --types entry: ${type}`);
            process.exit(1);
        }
        const typeStats = { found: 0, pinned: 0, skipped: 0, failed: 0, errors: [] };
        summary.byType[type] = typeStats;

        let orphans = [];
        try {
            orphans = await findOrphans(type, args.limit);
        } catch (err) {
            console.error(`[reconcile] ${type}: orphan query failed: ${err.message}`);
            typeStats.failed += 1;
            typeStats.errors.push({ stage: 'query', message: err.message });
            continue;
        }

        typeStats.found = orphans.length;
        summary.totals.found += orphans.length;
        console.log(`[reconcile] ${type}: found ${orphans.length} orphan(s)`);

        for (const orphan of orphans) {
            if (!orphan.name) {
                // Unnamed rows (shouldn't exist in practice) — skip rather than fail.
                typeStats.skipped += 1;
                summary.totals.skipped += 1;
                console.warn(`[reconcile] ${type}: skipping orphan rawId=${orphan.rawId} (no name)`);
                continue;
            }
            if (args.dryRun) {
                console.log(`[DRY-RUN] would pin ${type} name=${orphan.name}${orphan.parentGroupId != null ? ` parent=${orphan.parentGroupId}` : ''} → tenant ${args.tenantCode}`);
                continue;
            }
            try {
                const result = await attachExistingGuacResourceToTenant({
                    type,
                    name: orphan.name,
                    tenantId: args.tenantId,
                    tenantCode: args.tenantCode,
                    parentGroupId: orphan.parentGroupId ?? null,
                });
                if (result.alreadyMapped) {
                    typeStats.skipped += 1;
                    summary.totals.skipped += 1;
                } else {
                    typeStats.pinned += 1;
                    summary.totals.pinned += 1;
                    console.log(`[reconcile] ${type}: pinned name=${orphan.name} → tenant ${args.tenantCode}`);
                }
            } catch (err) {
                typeStats.failed += 1;
                summary.totals.failed += 1;
                const msg = err instanceof GuacResourceNotFoundError
                    ? `entity vanished between query and pin: ${err.message}`
                    : err.message;
                typeStats.errors.push({ name: orphan.name, message: msg });
                console.error(`[reconcile] ${type}: FAILED name=${orphan.name}: ${msg}`);
            }
        }
    }

    console.log('\n[reconcile] summary:\n' + JSON.stringify(summary, null, 2));
    await closeAllPools().catch(() => {});
    process.exit(summary.totals.failed > 0 ? 2 : 0);
};

// Allow being imported by tests without triggering main().
const thisFile = fileURLToPath(import.meta.url);
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(thisFile);
if (invokedDirectly) {
    main().catch(async (err) => {
        console.error(`[reconcile] fatal: ${err.stack || err.message}`);
        await closeAllPools().catch(() => {});
        process.exit(1);
    });
}

export { main, findOrphans };
