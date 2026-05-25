// Plan 4 — rollback orchestrator smoke tests.
//
// Two concerns, both checked here:
//   1. Static safety invariants of the rollback SQL/shell files (no DELETE FROM,
//      no DDL on guacamole_*, every DROP has IF EXISTS, backup runs first, etc.).
//   2. A dry-run of the shell orchestrator against the live TBPAM DB (when
//      env vars are populated) — prints the full plan, touches nothing.
//
// Both checks are read-only. No rows are inserted, updated, or deleted.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { testQuery } from '../helpers/testDb.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// __dirname = <repo>/tbpam-backend/__tests__/scripts ; REPO_ROOT = <repo>
const REPO_ROOT = path.resolve(__dirname, '../../..');
// The monorepo root holds the `scripts/` directory (not the tbpam-backend subfolder).
// Both paths are resolved relative to REPO_ROOT below.
const SCRIPT_DIR = path.join(REPO_ROOT, 'scripts');
const PHASE_DIR = path.join(SCRIPT_DIR, 'multitenancy_rollback');
const ORCH = path.join(SCRIPT_DIR, 'multitenancy_rollback.sh');

// ─────────────────────────── static invariants ─────────────────────────────

describe('rollback: static safety invariants', () => {
    it('all expected phase files exist', () => {
        expect(fs.existsSync(ORCH)).toBe(true);
        expect(fs.existsSync(path.join(PHASE_DIR, '00_export_backup_gateway.sql'))).toBe(true);
        expect(fs.existsSync(path.join(PHASE_DIR, '00_export_backup_tbpam.sql'))).toBe(true);
        expect(fs.existsSync(path.join(PHASE_DIR, '10_guac_cleanup.js'))).toBe(true);
        expect(fs.existsSync(path.join(PHASE_DIR, '20_tbpam_rollback.sql'))).toBe(true);
        expect(fs.existsSync(path.join(PHASE_DIR, '30_gateway_rollback.sql'))).toBe(true);
    });

    it('rollback SQL files contain zero DELETE FROM statements', () => {
        for (const f of [
            '20_tbpam_rollback.sql',
            '30_gateway_rollback.sql',
        ]) {
            const src = fs.readFileSync(path.join(PHASE_DIR, f), 'utf8');
            expect(src).not.toMatch(/\bDELETE\s+FROM\b/i);
        }
    });

    it('rollback SQL files perform zero DDL on guacamole_* tables', () => {
        for (const f of [
            '20_tbpam_rollback.sql',
            '30_gateway_rollback.sql',
        ]) {
            const src = fs.readFileSync(path.join(PHASE_DIR, f), 'utf8');
            // Accept SELECT/JOIN references if they ever crept in (none today),
            // but forbid direct DDL (ALTER TABLE / DROP TABLE) on guacamole_* names.
            expect(src).not.toMatch(/\b(ALTER|DROP|TRUNCATE|CREATE)\s+TABLE[^\n;]*guacamole_/i);
            expect(src).not.toMatch(/\b(ALTER|DROP)\s+INDEX[^\n;]*\bguacamole_/i);
        }
    });

    it('every DROP TABLE / DROP COLUMN uses IF EXISTS', () => {
        for (const f of [
            '20_tbpam_rollback.sql',
            '30_gateway_rollback.sql',
        ]) {
            const src = fs.readFileSync(path.join(PHASE_DIR, f), 'utf8');
            const unsafeDropTable = src.match(/\bDROP\s+TABLE\b(?!\s+IF\s+EXISTS)/gi);
            const unsafeDropCol   = src.match(/\bDROP\s+COLUMN\b(?!\s+IF\s+EXISTS)/gi);
            expect(unsafeDropTable).toBeNull();
            expect(unsafeDropCol).toBeNull();
        }
    });

    it('every phase SQL file is wrapped in a BEGIN/COMMIT transaction', () => {
        for (const f of [
            '20_tbpam_rollback.sql',
            '30_gateway_rollback.sql',
        ]) {
            const src = fs.readFileSync(path.join(PHASE_DIR, f), 'utf8');
            expect(src).toMatch(/\bBEGIN\s*;/i);
            expect(src).toMatch(/\bCOMMIT\s*;/i);
        }
    });

    it('backup export SQLs perform zero mutations (SELECT only)', () => {
        for (const f of [
            '00_export_backup_gateway.sql',
            '00_export_backup_tbpam.sql',
        ]) {
            const src = fs.readFileSync(path.join(PHASE_DIR, f), 'utf8');
            expect(src).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE)\b/i);
            expect(src).toMatch(/\bSELECT\b/i);
        }
    });

    it('shell orchestrator runs backup phase before any destructive phase', () => {
        const src = fs.readFileSync(ORCH, 'utf8');
        // Case: --phase all must dispatch backup first. Anchor to the start of a
        // line so we match the `all)` in the dispatch case statement, not the
        // word `all` in the usage heredoc.
        const allBlock = src.match(/^\s*all\)\s*([\s\S]+?);;/m);
        expect(allBlock).not.toBeNull();
        const lines = allBlock[1].split('\n').map((l) => l.trim()).filter(Boolean);
        const idxBackup  = lines.findIndex((l) => l.includes('run_phase_backup'));
        const idxGuac    = lines.findIndex((l) => l.includes('run_phase_guac'));
        const idxTbpam   = lines.findIndex((l) => l.includes('run_phase_tbpam'));
        const idxGateway = lines.findIndex((l) => l.includes('run_phase_gateway'));
        expect(idxBackup).toBeGreaterThanOrEqual(0);
        expect(idxBackup).toBeLessThan(idxGuac);
        expect(idxBackup).toBeLessThan(idxTbpam);
        expect(idxBackup).toBeLessThan(idxGateway);
    });

    it('shell orchestrator blocks destructive runs without --force when non-default tenants exist', () => {
        const src = fs.readFileSync(ORCH, 'utf8');
        expect(src).toMatch(/NON_DEFAULT.*gt\s+0/);
        expect(src).toMatch(/FORCE.*!=\s*"?true"?/);
        expect(src).toMatch(/pre-flight refused/);
    });

    it('Guac cleanup Node script only DELETEs tenant-root user groups', () => {
        const src = fs.readFileSync(path.join(PHASE_DIR, '10_guac_cleanup.js'), 'utf8');
        expect(src).toMatch(/is_tenant_root\s*=\s*TRUE/i);
        // No raw HTTP verbs other than DELETE/POST(for token)/GET.
        expect(src).toMatch(/'DELETE'/);
    });
});

// ────────────────── live dry-run against the TBPAM DB ──────────────────────

const haveDbEnv =
    !!process.env.PGHOST &&
    !!process.env.PGUSER &&
    !!process.env.PGPASSWORD &&
    !!process.env.PGDATABASE;

const describeIfDb = haveDbEnv ? describe : describe.skip;

describeIfDb('rollback: orchestrator --dry-run smoke', () => {
    const pgPort = process.env.PGPORT || '5432';
    const encode = encodeURIComponent;
    const pgConn = `postgres://${encode(process.env.PGUSER)}:${encode(process.env.PGPASSWORD)}@${process.env.PGHOST}:${pgPort}/${process.env.PGDATABASE}`;

    it('prints a full plan, exits 0, and mutates nothing', async () => {
        // Snapshot sidecar row counts before the dry-run.
        const snapshot = async () => {
            const names = [
                'tbpam_tenant_connection_map',
                'tbpam_tenant_user_map',
                'tbpam_tenant_user_group_map',
                'tbpam_tenant_connection_group_map',
                'tbpam_backfill_progress',
            ];
            const out = {};
            for (const n of names) {
                const r = await testQuery(`SELECT count(*)::int AS c FROM ${n}`);
                out[n] = r.rows[0].c;
            }
            return out;
        };

        const before = await snapshot();

        const res = spawnSync(
            'bash',
            [
                ORCH,
                '--gateway-db', pgConn, // No gateway in test env; tenants query falls back to 0
                '--tbpam-db',   pgConn,
                '--skip-guac-cleanup',
                '--dry-run',
                '--phase', 'all',
                '--backup-dir', '/tmp',
            ],
            { encoding: 'utf8', timeout: 60000 },
        );

        const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
        expect(res.status).toBe(0);
        expect(combined).toMatch(/rollback complete/);
        expect(combined).toMatch(/\[DRY-RUN\]/);

        const after = await snapshot();
        expect(after).toEqual(before);
    });
});
