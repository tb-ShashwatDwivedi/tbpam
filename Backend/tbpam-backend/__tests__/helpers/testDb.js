// Real-DB test helpers for TBPAM.
//
// IMPORTANT: tests run against the real TBPAM/Guacamole database (PGHOST from
// .env). We MUST NOT truncate, drop, or mass-delete existing data. Every test
// that needs rows must stamp them with the shared `TEST_RUN_MARKER` (exported
// below) or reuse fixtures from fixtures.js, and cleanupTestData() removes ONLY
// rows carrying that marker.

import { query } from '../../src/config/db.js';
import { randomUUID } from 'crypto';

// Unique per-process marker, embedded in names/codes/metadata of test-inserted
// rows so cleanup can target them precisely without touching production data.
export const TEST_RUN_MARKER = `p2test-${process.pid}-${Date.now()}`;

export const testQuery = query;

// Produces a test-safe identifier with the shared run marker prefix, e.g.
//   markerId('tenant') -> 'p2test-12345-1700000000000-tenant-9f3a...'
export const markerId = (suffix = 'row') =>
  `${TEST_RUN_MARKER}-${suffix}-${randomUUID().slice(0, 8)}`;

// Generates a tenant UUID for tests. Not stored in the gateway DB (TBPAM has
// no FK into tenants); just a stable UUID we thread through sidecar rows.
export const makeTenantUuid = () => randomUUID();

// Remove ONLY rows stamped with TEST_RUN_MARKER. Safe to call in production DB.
export const cleanupTestData = async () => {
  const marker = `%${TEST_RUN_MARKER}%`;

  // 1. Delete Plan 2 sidecar rows that reference test Guac rows by name pattern.
  //    We look them up via the Guac stubs we seeded (identifier/name LIKE marker).
  await query(
    `DELETE FROM tbpam_tenant_user_group_map
     WHERE user_group_id IN (
       SELECT user_group_id FROM guacamole_user_group gug
       JOIN guacamole_entity ge ON ge.entity_id = gug.entity_id
       WHERE ge.name LIKE $1
     )`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM tbpam_tenant_user_map
     WHERE entity_id IN (
       SELECT entity_id FROM guacamole_entity WHERE name LIKE $1
     )`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM tbpam_tenant_connection_map
     WHERE connection_id IN (
       SELECT connection_id FROM guacamole_connection WHERE connection_name LIKE $1
     )`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM tbpam_tenant_connection_group_map
     WHERE connection_group_id IN (
       SELECT connection_group_id FROM guacamole_connection_group WHERE connection_group_name LIKE $1
     )`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM tbpam_backfill_progress WHERE step_name LIKE $1`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  // 2. Delete Guac stub rows inserted by fixtures (by our marker).
  //    Order matters: FKs cascade from guacamole_entity but we'll be explicit.
  await query(
    `DELETE FROM guacamole_user_group
     WHERE entity_id IN (SELECT entity_id FROM guacamole_entity WHERE name LIKE $1)`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM guacamole_user
     WHERE entity_id IN (SELECT entity_id FROM guacamole_entity WHERE name LIKE $1)`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM guacamole_entity WHERE name LIKE $1`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM guacamole_connection WHERE connection_name LIKE $1`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  await query(
    `DELETE FROM guacamole_connection_group WHERE connection_group_name LIKE $1`,
    [marker],
    { isWrite: true }
  ).catch(() => {});

  // 3. Plan 3 tenant-scoped read/write test rows.
  await query(`DELETE FROM login_logs WHERE username LIKE $1 OR session_id LIKE $1`, [marker], { isWrite: true }).catch(() => {});
  await query(`DELETE FROM command_groups WHERE group_name LIKE $1`, [marker], { isWrite: true }).catch(() => {});
  await query(`DELETE FROM command_logs WHERE username LIKE $1 OR session_id LIKE $1`, [marker], { isWrite: true }).catch(() => {});
  await query(`DELETE FROM account_discovery WHERE asset_hostname LIKE $1 OR asset_ip LIKE $1 OR username LIKE $1`, [marker], { isWrite: true }).catch(() => {});
  await query(`DELETE FROM script_manager WHERE script_name LIKE $1 OR username LIKE $1`, [marker], { isWrite: true }).catch(() => {});
};

// Asserts we have a working connection + at least one Guacamole table present.
export const verifyDatabaseReady = async () => {
  const res = await query(
    `SELECT count(*)::int AS n FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = 'guacamole_entity'`
  );
  if (!res.rows[0] || res.rows[0].n === 0) {
    throw new Error(
      'TBPAM test harness expects the real Guacamole schema on PGHOST=' +
        process.env.PGHOST +
        ' / PGDATABASE=' +
        process.env.PGDATABASE +
        '. Aborting so we do not corrupt an unrelated DB.'
    );
  }
};
