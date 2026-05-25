import { requestContext } from '../../src/utils/requestContext.js';
import {
  currentTenantId,
  tenantScope,
  guacJoin,
  tenantIdForWrite,
} from '../../src/utils/tenantFilter.js';

const ACME = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

const withCtx = (ctx, fn) => new Promise((resolve, reject) => {
  requestContext.run(ctx, () => {
    try { resolve(fn()); } catch (e) { reject(e); }
  });
});

describe('tenantFilter helpers', () => {
  const origEnforce = process.env.MULTITENANCY_ENFORCE;
  afterAll(() => {
    if (origEnforce === undefined) delete process.env.MULTITENANCY_ENFORCE;
    else process.env.MULTITENANCY_ENFORCE = origEnforce;
  });

  describe('currentTenantId', () => {
    beforeEach(() => { process.env.MULTITENANCY_ENFORCE = 'false'; });

    it('returns tenant UUID for a regular user', async () => {
      const got = await withCtx({ tenantId: ACME, isSuperAdmin: false }, currentTenantId);
      expect(got).toBe(ACME);
    });

    it('returns null for super-admin', async () => {
      const got = await withCtx({ tenantId: null, isSuperAdmin: true }, currentTenantId);
      expect(got).toBeNull();
    });

    it('returns null outside any run() when enforce OFF', () => {
      expect(currentTenantId()).toBeNull();
    });

    it('throws outside any run() when enforce ON', () => {
      process.env.MULTITENANCY_ENFORCE = 'true';
      expect(() => currentTenantId()).toThrow(/Tenant context missing/);
    });
  });

  describe('tenantScope', () => {
    beforeEach(() => { process.env.MULTITENANCY_ENFORCE = 'false'; });

    it('returns tenant filter for a regular user', async () => {
      const r = await withCtx({ tenantId: ACME, isSuperAdmin: false }, () => tenantScope(1));
      expect(r).toEqual({ clause: 'tenant_id = $1', params: [ACME], nextIndex: 2 });
    });

    it('returns TRUE no-op for super-admin', async () => {
      const r = await withCtx({ tenantId: null, isSuperAdmin: true }, () => tenantScope(3));
      expect(r).toEqual({ clause: 'TRUE', params: [], nextIndex: 3 });
    });

    it('returns TRUE no-op outside context when enforce OFF', () => {
      expect(tenantScope(5)).toEqual({ clause: 'TRUE', params: [], nextIndex: 5 });
    });

    it('respects custom column name', async () => {
      const r = await withCtx({ tenantId: ACME, isSuperAdmin: false }, () =>
        tenantScope(2, 'tm.tenant_id')
      );
      expect(r.clause).toBe('tm.tenant_id = $2');
    });
  });

  describe('guacJoin', () => {
    beforeEach(() => { process.env.MULTITENANCY_ENFORCE = 'false'; });

    it('builds a join clause for a regular user', async () => {
      const r = await withCtx({ tenantId: ACME, isSuperAdmin: false }, () =>
        guacJoin({
          entityCol: 'entity_id',
          mapTable: 'tbpam_tenant_user_map',
          alias: 'm',
          outerRef: 'ge.entity_id',
          paramIndex: 2,
        })
      );
      expect(r.join).toContain('INNER JOIN tbpam_tenant_user_map m');
      expect(r.join).toContain('m.entity_id = ge.entity_id');
      expect(r.join).toContain('m.tenant_id = $2');
      expect(r.params).toEqual([ACME]);
      expect(r.nextIndex).toBe(3);
    });

    it('returns empty join for super-admin', async () => {
      const r = await withCtx({ tenantId: null, isSuperAdmin: true }, () =>
        guacJoin({
          entityCol: 'connection_id',
          mapTable: 'tbpam_tenant_connection_map',
          outerRef: 'gc.connection_id',
          paramIndex: 1,
        })
      );
      expect(r.join).toBe('');
      expect(r.params).toEqual([]);
    });

    it('throws when required args are missing', () => {
      expect(() => guacJoin({})).toThrow();
    });
  });

  describe('tenantIdForWrite', () => {
    beforeEach(() => { process.env.MULTITENANCY_ENFORCE = 'false'; });

    it('returns the tenant UUID for a regular user', async () => {
      const v = await withCtx({ tenantId: ACME, isSuperAdmin: false }, () => tenantIdForWrite());
      expect(v).toBe(ACME);
    });

    it('requires an explicit override for super-admin', async () => {
      await expect(
        withCtx({ tenantId: null, isSuperAdmin: true }, () => tenantIdForWrite())
      ).rejects.toThrow(/explicit tenant_id/);
      const v = await withCtx({ tenantId: null, isSuperAdmin: true }, () => tenantIdForWrite('o'));
      expect(v).toBe('o');
    });
  });
});
