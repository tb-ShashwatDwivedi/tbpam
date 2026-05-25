// Integration tests for Plan 3 Task 6:
// TBPAM-owned tables respect `MULTITENANCY_ENFORCE` flag for reads & writes.
//
// We run each test under:
//   (a) enforcement OFF → helpers are no-ops, cross-tenant rows remain visible.
//   (b) enforcement ON + tenant A context → only tenant A rows.
//   (c) enforcement ON + super-admin → all rows.
//
// All test rows are stamped with TEST_RUN_MARKER so cleanupTestData can purge
// them without touching unrelated data.

import { requestContext } from '../../src/utils/requestContext.js';
import { query } from '../../src/config/db.js';
import { cleanupTestData, markerId, makeTenantUuid } from '../helpers/testDb.js';
import { service } from '../../src/services/service.js';

const origEnforce = process.env.MULTITENANCY_ENFORCE;

afterAll(async () => {
  if (origEnforce === undefined) delete process.env.MULTITENANCY_ENFORCE;
  else process.env.MULTITENANCY_ENFORCE = origEnforce;
  await cleanupTestData();
});

const withCtx = (ctx, fn) => new Promise((resolve, reject) => {
  requestContext.run(ctx, () => Promise.resolve(fn()).then(resolve, reject));
});

describe('Plan 3 Task 6 — tenant-scoped reads/writes', () => {
  describe('command_groups', () => {
    const tenantA = makeTenantUuid();
    const tenantB = makeTenantUuid();
    const nameA = markerId('cg-A');
    const nameB = markerId('cg-B');
    const nameLegacy = markerId('cg-legacy');

    beforeAll(async () => {
      process.env.MULTITENANCY_ENFORCE = 'true';
      // Seed one row per tenant and one unpinned legacy row.
      await withCtx({ tenantId: tenantA }, async () => {
        await service.createCommandGroup({ group_name: nameA, command_list: [] });
      });
      await withCtx({ tenantId: tenantB }, async () => {
        await service.createCommandGroup({ group_name: nameB, command_list: [] });
      });
      await query(
        `INSERT INTO command_groups (group_name, status, command_list) VALUES ($1, true, '[]'::jsonb)`,
        [nameLegacy],
        { isWrite: true }
      );
    });

    test('tenant A sees only its own rows', async () => {
      const res = await withCtx({ tenantId: tenantA }, () =>
        service.getCommandGroups({ page: 0, limit: 100, search: '' })
      );
      const names = (res.data || []).map((r) => r.group_name);
      expect(names).toContain(nameA);
      expect(names).not.toContain(nameB);
      expect(names).not.toContain(nameLegacy);
    });

    test('super-admin sees rows from all tenants (and unpinned)', async () => {
      const res = await withCtx({ tenantId: null, isSuperAdmin: true }, () =>
        service.getCommandGroups({ page: 0, limit: 500, search: '' })
      );
      const names = (res.data || []).map((r) => r.group_name);
      expect(names).toEqual(expect.arrayContaining([nameA, nameB, nameLegacy]));
    });

    test('no-context + enforce OFF → helpers are no-ops (all visible)', async () => {
      process.env.MULTITENANCY_ENFORCE = 'false';
      try {
        const res = await service.getCommandGroups({ page: 0, limit: 500, search: '' });
        const names = (res.data || []).map((r) => r.group_name);
        expect(names).toEqual(expect.arrayContaining([nameA, nameB, nameLegacy]));
      } finally {
        process.env.MULTITENANCY_ENFORCE = 'true';
      }
    });

    test('tenant A cannot fetch tenant B group by id', async () => {
      const bRow = await query(`SELECT id FROM command_groups WHERE group_name = $1`, [nameB]);
      const idB = bRow.rows[0].id;
      const res = await withCtx({ tenantId: tenantA }, () => service.getCommandGroup(idB));
      expect(res.status).toBe(404);
    });

    test('INSERT stamps tenant_id from context', async () => {
      const uniq = markerId('cg-stamp');
      await withCtx({ tenantId: tenantA }, async () => {
        await service.createCommandGroup({ group_name: uniq, command_list: [] });
      });
      const row = await query(`SELECT tenant_id FROM command_groups WHERE group_name = $1`, [uniq]);
      expect(row.rows[0].tenant_id).toBe(tenantA);
    });
  });

  describe('login_logs', () => {
    const tenantX = makeTenantUuid();
    const tenantY = makeTenantUuid();
    const userX = markerId('lgx');
    const userY = markerId('lgy');
    const userLegacy = markerId('lglegacy');

    beforeAll(async () => {
      process.env.MULTITENANCY_ENFORCE = 'true';
      await query(
        `INSERT INTO login_logs (username, login_time, status, tenant_id) VALUES ($1, NOW(), 'active', $2)`,
        [userX, tenantX],
        { isWrite: true }
      );
      await query(
        `INSERT INTO login_logs (username, login_time, status, tenant_id) VALUES ($1, NOW(), 'active', $2)`,
        [userY, tenantY],
        { isWrite: true }
      );
      await query(
        `INSERT INTO login_logs (username, login_time, status) VALUES ($1, NOW(), 'active')`,
        [userLegacy],
        { isWrite: true }
      );
    });

    test('tenant X sees only its own login_logs', async () => {
      const res = await withCtx({ tenantId: tenantX }, () =>
        service.getLoginLogs({ page: 0, limit: 500, search: '' })
      );
      const names = (res.data || []).map((r) => r.username);
      expect(names).toContain(userX);
      expect(names).not.toContain(userY);
    });

    test('super-admin sees all (including legacy)', async () => {
      const res = await withCtx({ tenantId: null, isSuperAdmin: true }, () =>
        service.getLoginLogs({ page: 0, limit: 500, search: '' })
      );
      const names = (res.data || []).map((r) => r.username);
      expect(names).toEqual(expect.arrayContaining([userX, userY, userLegacy]));
    });
  });

  describe('script_manager', () => {
    const tenantP = makeTenantUuid();
    const scriptP = markerId('sc-P');

    beforeAll(async () => {
      process.env.MULTITENANCY_ENFORCE = 'true';
      await withCtx({ tenantId: tenantP }, async () => {
        await service.createScript({
          username: markerId('sc-user'),
          script_name: scriptP,
          type: 'bash',
          tags: [],
          description: 'test',
          script_content: 'echo hi',
          asset_ids: [],
        });
      });
    });

    test('INSERT stamps tenant_id', async () => {
      const r = await query(`SELECT tenant_id FROM script_manager WHERE script_name = $1`, [scriptP]);
      expect(r.rows[0].tenant_id).toBe(tenantP);
    });
  });

  describe('account_discovery', () => {
    const tenantQ = makeTenantUuid();
    const assetQ = markerId('ad-ip');
    const userQ = markerId('ad-user');

    beforeAll(async () => {
      process.env.MULTITENANCY_ENFORCE = 'true';
    });

    test('INSERT via service stores tenant_id with tenant-scoped upsert', async () => {
      const tenantIdForWrite = (await import('../../src/utils/tenantFilter.js')).tenantIdForWrite;
      await withCtx({ tenantId: tenantQ }, async () => {
        const tid = tenantIdForWrite();
        await query(
          `INSERT INTO account_discovery
             (asset_hostname, asset_ip, username, tenant_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (tenant_id, asset_ip, username) WHERE tenant_id IS NOT NULL DO UPDATE SET
             discovered_at = CURRENT_TIMESTAMP`,
          [assetQ, assetQ, userQ, tid],
          { isWrite: true }
        );
      });
      const r = await query(
        `SELECT tenant_id FROM account_discovery WHERE asset_ip = $1 AND username = $2`,
        [assetQ, userQ]
      );
      expect(r.rowCount).toBe(1);
      expect(r.rows[0].tenant_id).toBe(tenantQ);
    });
  });
});
