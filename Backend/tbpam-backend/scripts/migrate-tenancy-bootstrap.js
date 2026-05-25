#!/usr/bin/env node
/**
 * TBPAM multitenancy bootstrap runner.
 *
 * 1. Fetches the 'default' tenant UUID from the gateway DB (GATEWAY_PG_* env).
 * 2. Runs scripts/migrations/001_tbpam_tenancy_bootstrap.sql against the TBPAM
 *    DB (TBPAM_PG_*, falling back to PG* from .env).
 *
 * Idempotent and additive — safe to re-run. Prints a JSON summary of backfill
 * progress checkpoints on success.
 *
 * Usage:
 *   node scripts/migrate-tenancy-bootstrap.js
 *   node scripts/migrate-tenancy-bootstrap.js --default-tenant-id=<uuid>   # skip gateway lookup
 *   node scripts/migrate-tenancy-bootstrap.js --dry-run                     # print SQL, do not execute
 */

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const { Client } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
    const args = { dryRun: false, defaultTenantId: null };
    for (const a of argv.slice(2)) {
        if (a === '--dry-run') args.dryRun = true;
        else if (a.startsWith('--default-tenant-id=')) args.defaultTenantId = a.split('=')[1];
    }
    return args;
}

function envConfig(prefix) {
    return {
        host: process.env[`${prefix}HOST`] || process.env.PGHOST,
        port: Number(process.env[`${prefix}PORT`] || process.env.PGPORT || 5432),
        user: process.env[`${prefix}USER`] || process.env.PGUSER,
        password: process.env[`${prefix}PASSWORD`] || process.env.PGPASSWORD,
        database: process.env[`${prefix}DATABASE`] || process.env.PGDATABASE,
    };
}

async function fetchDefaultTenantId() {
    const cfg = envConfig('GATEWAY_PG_');
    if (!cfg.host || !cfg.database) {
        throw new Error(
            'Gateway DB not configured: set GATEWAY_PGHOST/GATEWAY_PGDATABASE (and GATEWAY_PGUSER/GATEWAY_PGPASSWORD) or pass --default-tenant-id=<uuid>'
        );
    }
    const client = new Client(cfg);
    await client.connect();
    try {
        const { rows } = await client.query(
            `SELECT id FROM tenants WHERE code = 'default' LIMIT 1`
        );
        if (rows.length === 0) {
            throw new Error('default tenant not found in gateway DB — run gateway 001_tenancy_bootstrap.sql first');
        }
        return rows[0].id;
    } finally {
        await client.end();
    }
}

async function main() {
    const args = parseArgs(process.argv);

    const defaultTenantId = args.defaultTenantId || (await fetchDefaultTenantId());
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(defaultTenantId)) {
        throw new Error(`Invalid default tenant UUID: ${defaultTenantId}`);
    }

    const sqlPath = path.join(__dirname, 'migrations', '001_tbpam_tenancy_bootstrap.sql');
    const rawSql = fs.readFileSync(sqlPath, 'utf8');

    // psql-style :'default_tenant_id' substitution. We intentionally rewrite
    // the file contents instead of using $1 because several statements inside
    // DO blocks can't accept parameter binding.
    const sql = rawSql.replace(/:'default_tenant_id'/g, `'${defaultTenantId}'`);

    console.log(`default_tenant_id = ${defaultTenantId}`);
    if (args.dryRun) {
        console.log('---- DRY RUN: SQL that would be executed ----');
        console.log(sql);
        return;
    }

    const tbpamCfg = envConfig('TBPAM_PG_');
    const client = new Client(tbpamCfg);
    await client.connect();
    try {
        await client.query(sql);
        const { rows } = await client.query(
            `SELECT step_name, completed_at, details FROM tbpam_backfill_progress ORDER BY completed_at`
        );
        console.log('Backfill complete. Progress checkpoints:');
        console.log(JSON.stringify(rows, null, 2));
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
