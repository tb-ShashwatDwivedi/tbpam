import { testQuery } from '../helpers/testDb.js';

const SIDE_TABLES = [
  'tbpam_tenant_connection_map',
  'tbpam_tenant_user_map',
  'tbpam_tenant_user_group_map',
  'tbpam_tenant_connection_group_map',
  'tbpam_backfill_progress',
];

const TENANT_ID_TABLES = [
  'login_logs',
  'live_monitoring_keys',
  'command_groups',
  'acl_policy',
  'command_logs',
  'syslog_configuration',
  'notification_settings',
  'notification_rules',
  'notification_events',
  'itsm_ticket_details',
  'itsm_permission_schedules',
  'account_discovery',
  'report_schedules',
  'report_history',
  'script_manager',
  'script_execution',
];

async function columnType(table, column) {
  const res = await testQuery(
    `SELECT data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column]
  );
  return res.rows[0]?.data_type || null;
}

describe('TBPAM multitenancy schema (Plan 2 Task 2)', () => {
  describe('sidecar mapping tables', () => {
    it.each(SIDE_TABLES)('%s exists', async (t) => {
      const res = await testQuery(
        `SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`,
        [t]
      );
      expect(res.rowCount).toBe(1);
    });

    it('tbpam_tenant_user_map has UUID tenant_id and UNIQUE(entity_id)', async () => {
      expect(await columnType('tbpam_tenant_user_map', 'tenant_id')).toBe('uuid');
      expect(await columnType('tbpam_tenant_user_map', 'entity_id')).toBe('integer');
      const u = await testQuery(
        `SELECT 1 FROM pg_constraint c JOIN pg_class t ON c.conrelid=t.oid
         WHERE t.relname='tbpam_tenant_user_map' AND c.contype='u'`
      );
      expect(u.rowCount).toBeGreaterThan(0);
    });

    it('tbpam_tenant_user_group_map has partial unique index for is_tenant_root', async () => {
      const res = await testQuery(
        `SELECT indexname FROM pg_indexes
         WHERE schemaname='public' AND tablename='tbpam_tenant_user_group_map'
           AND indexname='uq_ttugm_root_per_tenant'`
      );
      expect(res.rowCount).toBe(1);
    });
  });

  describe('tenant_id columns on TBPAM-owned tables', () => {
    it.each(TENANT_ID_TABLES)('%s has tenant_id UUID', async (t) => {
      expect(await columnType(t, 'tenant_id')).toBe('uuid');
    });
  });

  describe('unique-constraint swaps', () => {
    it('notification_settings no longer has the global provider_type UNIQUE', async () => {
      const r = await testQuery(
        `SELECT 1 FROM pg_constraint WHERE conname='notification_settings_provider_type_key'`
      );
      expect(r.rowCount).toBe(0);
    });

    it('notification_settings has tenant-scoped partial unique index', async () => {
      const r = await testQuery(
        `SELECT 1 FROM pg_indexes WHERE schemaname='public'
         AND indexname='notification_settings_tenant_provider_uidx'`
      );
      expect(r.rowCount).toBe(1);
    });

    it('account_discovery has tenant-scoped unique index', async () => {
      const r = await testQuery(
        `SELECT 1 FROM pg_indexes WHERE schemaname='public'
         AND indexname='account_discovery_tenant_asset_user_uidx'`
      );
      expect(r.rowCount).toBe(1);
    });

    it('script_manager has tenant-scoped unique index', async () => {
      const r = await testQuery(
        `SELECT 1 FROM pg_indexes WHERE schemaname='public'
         AND indexname='script_manager_tenant_name_uidx'`
      );
      expect(r.rowCount).toBe(1);
    });
  });
});
