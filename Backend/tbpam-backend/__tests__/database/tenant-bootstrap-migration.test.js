import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { testQuery, TEST_RUN_MARKER, cleanupTestData } from '../helpers/testDb.js';
import { makeGuacUserEntity, makeGuacConnection, makeGuacConnectionGroup, makeGuacUserGroupEntity } from '../helpers/fixtures.js';

const { Client } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MIGRATION_PATH = path.join(
  __dirname, '..', '..', 'scripts', 'migrations', '001_tbpam_tenancy_bootstrap.sql'
);

async function runMigration(defaultTenantId) {
  const raw = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const sql = raw.replace(/:'default_tenant_id'/g, `'${defaultTenantId}'`);
  const client = new Client({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
  });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

describe('001_tbpam_tenancy_bootstrap.sql', () => {
  const DEFAULT_TENANT = '99999999-9999-9999-9999-' + TEST_RUN_MARKER.slice(-12).padStart(12, '0').replace(/[^0-9a-f]/gi, '0');

  afterAll(async () => {
    // Best-effort: cleanup rows we inserted with the marker. We don't delete
    // the tenant_id values on real production rows (they'd have been NULL,
    // but after our migration run during the test they're now
    // DEFAULT_TENANT — a test UUID).
    // Reset any real-prod rows that the migration set to DEFAULT_TENANT back
    // to NULL so we leave the live DB untouched by the test.
    const tables = [
      'login_logs', 'live_monitoring_keys', 'command_groups', 'acl_policy',
      'command_logs', 'syslog_configuration', 'notification_settings',
      'notification_rules', 'notification_events', 'itsm_ticket_details',
      'itsm_permission_schedules', 'account_discovery', 'report_schedules',
      'report_history', 'script_manager', 'script_execution',
    ];
    for (const t of tables) {
      await testQuery(`UPDATE ${t} SET tenant_id = NULL WHERE tenant_id = $1`, [DEFAULT_TENANT]).catch(() => {});
    }
    // Undo sidecar map rows that point to our DEFAULT_TENANT.
    for (const m of [
      'tbpam_tenant_user_map',
      'tbpam_tenant_user_group_map',
      'tbpam_tenant_connection_map',
      'tbpam_tenant_connection_group_map',
    ]) {
      await testQuery(`DELETE FROM ${m} WHERE tenant_id = $1`, [DEFAULT_TENANT]).catch(() => {});
    }
    // Remove checkpoint rows that reference our test tenant.
    await testQuery(
      `DELETE FROM tbpam_backfill_progress WHERE details->>'default_tenant_id' = $1`,
      [DEFAULT_TENANT]
    ).catch(() => {});
    // Remove the tenant::default::root entity + user_group if no live tenant
    // still maps to it. On a clean test host this removes both; in a DB where
    // a real 'default' tenant exists we leave the entity alone (it's theirs).
    await testQuery(
      `DELETE FROM guacamole_user_group ug
       WHERE ug.entity_id IN (SELECT entity_id FROM guacamole_entity WHERE name = 'tenant::default::root')
         AND NOT EXISTS (
           SELECT 1 FROM tbpam_tenant_user_group_map m
           WHERE m.user_group_id = ug.user_group_id
         )`
    ).catch(() => {});
    await testQuery(
      `DELETE FROM guacamole_entity
       WHERE name = 'tenant::default::root' AND type = 'USER_GROUP'
         AND NOT EXISTS (
           SELECT 1 FROM guacamole_user_group ug WHERE ug.entity_id = guacamole_entity.entity_id
         )`
    ).catch(() => {});
    await cleanupTestData();
  });

  beforeAll(async () => {
    // Seed a few marker-tagged entities so we can verify post-migration they
    // got mapped. These will be cleaned up by cleanupTestData.
    await makeGuacUserEntity();
    await makeGuacUserGroupEntity();
    await makeGuacConnection();
    await makeGuacConnectionGroup();
    await runMigration(DEFAULT_TENANT);
  });

  it('writes all three checkpoint rows', async () => {
    const r = await testQuery(
      `SELECT step_name FROM tbpam_backfill_progress
       WHERE details->>'default_tenant_id' = $1`,
      [DEFAULT_TENANT]
    );
    const names = r.rows.map((x) => x.step_name).sort();
    expect(names).toEqual([
      'guac_sidecar_maps_default',
      'tenant_id_backfill_owned_tables',
      'tenant_root_group_default',
    ]);
  });

  it('creates the tenant::default::root user-group mapping', async () => {
    const r = await testQuery(
      `SELECT m.is_tenant_root, e.name
       FROM tbpam_tenant_user_group_map m
       JOIN guacamole_user_group ug ON ug.user_group_id = m.user_group_id
       JOIN guacamole_entity e ON e.entity_id = ug.entity_id
       WHERE m.tenant_id = $1 AND m.is_tenant_root = TRUE`,
      [DEFAULT_TENANT]
    );
    expect(r.rowCount).toBe(1);
    expect(r.rows[0].name).toBe('tenant::default::root');
  });

  it('maps our marker-tagged Guac connection to the default tenant', async () => {
    const r = await testQuery(
      `SELECT count(*)::int AS n
       FROM tbpam_tenant_connection_map m
       JOIN guacamole_connection c ON c.connection_id = m.connection_id
       WHERE m.tenant_id = $1 AND c.connection_name LIKE $2`,
      [DEFAULT_TENANT, `%${TEST_RUN_MARKER}%`]
    );
    expect(r.rows[0].n).toBe(1);
  });

  it('is idempotent on second run', async () => {
    await expect(runMigration(DEFAULT_TENANT)).resolves.not.toThrow();
  });
});
