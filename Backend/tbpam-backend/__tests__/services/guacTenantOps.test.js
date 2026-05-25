import { testQuery, makeTenantUuid, cleanupTestData } from '../helpers/testDb.js';
import { markerId } from '../helpers/fixtures.js';
import {
  ensureTenantRootGroup,
  createTenantScopedGuacResource,
  attachExistingGuacResourceToTenant,
  GuacResourceNotFoundError,
} from '../../src/services/guacTenantOps.js';
import {
  makeGuacUserEntity,
  makeGuacUserGroupEntity,
  makeGuacConnection,
  makeGuacConnectionGroup,
} from '../helpers/fixtures.js';

describe('guacTenantOps', () => {
  afterAll(async () => {
    await cleanupTestData();
  });

  describe('ensureTenantRootGroup', () => {
    it('creates the tenant root entity + user_group + map row', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('rootcode'); // unique per test run
      const res1 = await ensureTenantRootGroup(tenantId, tenantCode);
      expect(res1.created).toBe(true);
      expect(res1.userGroupId).toBeGreaterThan(0);
      expect(res1.entityId).toBeGreaterThan(0);
      expect(res1.name).toBe(`tenant::${tenantCode}::root`);

      const entRow = await testQuery(
        `SELECT type FROM guacamole_entity WHERE entity_id = $1`,
        [res1.entityId]
      );
      expect(entRow.rows[0].type).toBe('USER_GROUP');

      const mapRow = await testQuery(
        `SELECT tenant_id, is_tenant_root FROM tbpam_tenant_user_group_map
         WHERE user_group_id = $1`,
        [res1.userGroupId]
      );
      expect(mapRow.rows[0].tenant_id).toBe(tenantId);
      expect(mapRow.rows[0].is_tenant_root).toBe(true);
    });

    it('is idempotent when called twice with same tenant', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('rootcode2');
      const a = await ensureTenantRootGroup(tenantId, tenantCode);
      const b = await ensureTenantRootGroup(tenantId, tenantCode);
      expect(a.userGroupId).toBe(b.userGroupId);
      expect(b.created).toBe(false);
    });
  });

  describe('createTenantScopedGuacResource', () => {
    it('creates a connection + sidecar map + permission grant transactionally', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('txcode');

      const connName = markerId('conn');
      const result = await createTenantScopedGuacResource({
        type: 'connection',
        tenantId,
        tenantCode,
        createGuac: async (client) => {
          const r = await client.query(
            `INSERT INTO guacamole_connection (connection_name, protocol) VALUES ($1, 'ssh') RETURNING connection_id`,
            [connName]
          );
          return r.rows[0].connection_id;
        },
      });

      expect(result.id).toBeGreaterThan(0);
      expect(result.tenantId).toBe(tenantId);

      const mapRow = await testQuery(
        `SELECT tenant_id FROM tbpam_tenant_connection_map WHERE connection_id = $1`,
        [result.id]
      );
      expect(mapRow.rowCount).toBe(1);
      expect(mapRow.rows[0].tenant_id).toBe(tenantId);

      const permRow = await testQuery(
        `SELECT count(*)::int AS n FROM guacamole_connection_permission
         WHERE entity_id = (
           SELECT entity_id FROM guacamole_user_group WHERE user_group_id = $1
         ) AND connection_id = $2`,
        [result.tenantRootGroupId, result.id]
      );
      expect(permRow.rows[0].n).toBeGreaterThanOrEqual(1);
    });

    it('rolls back all three steps if the createGuac function throws', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('rollback');
      const connName = markerId('rbconn');
      let insertedId = null;

      await expect(
        createTenantScopedGuacResource({
          type: 'connection',
          tenantId,
          tenantCode,
          createGuac: async (client) => {
            const r = await client.query(
              `INSERT INTO guacamole_connection (connection_name, protocol) VALUES ($1, 'ssh') RETURNING connection_id`,
              [connName]
            );
            insertedId = r.rows[0].connection_id;
            throw new Error('boom after insert');
          },
        })
      ).rejects.toThrow(/boom after insert/);

      const stillThere = await testQuery(
        `SELECT 1 FROM guacamole_connection WHERE connection_id = $1`,
        [insertedId]
      );
      expect(stillThere.rowCount).toBe(0);

      const mapGone = await testQuery(
        `SELECT 1 FROM tbpam_tenant_connection_map WHERE tenant_id = $1`,
        [tenantId]
      );
      expect(mapGone.rowCount).toBe(0);
    });

    it('rejects unsupported resource types', async () => {
      await expect(
        createTenantScopedGuacResource({
          type: 'NOPE',
          tenantId: makeTenantUuid(),
          tenantCode: 'x',
          createGuac: () => 1,
        })
      ).rejects.toThrow(/unsupported type/);
    });
  });

  describe('attachExistingGuacResourceToTenant', () => {
    it('maps an existing user entity, grants permissions, adds to root group', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('ateuser');
      const { entityId, name } = await makeGuacUserEntity();

      const result = await attachExistingGuacResourceToTenant({
        type: 'user',
        name,
        tenantId,
        tenantCode,
      });

      expect(result.id).toBeGreaterThan(0);
      expect(result.alreadyMapped).toBe(false);

      const mapRow = await testQuery(
        `SELECT tenant_id FROM tbpam_tenant_user_map WHERE entity_id = $1`,
        [entityId]
      );
      expect(mapRow.rows[0].tenant_id).toBe(tenantId);

      const membership = await testQuery(
        `SELECT 1 FROM guacamole_user_group_member
         WHERE user_group_id = $1 AND member_entity_id = $2`,
        [result.tenantRootGroupId, entityId]
      );
      expect(membership.rowCount).toBe(1);

      const perms = await testQuery(
        `SELECT count(*)::int AS n FROM guacamole_user_permission
         WHERE affected_user_id = $1`,
        [result.id]
      );
      expect(perms.rows[0].n).toBeGreaterThanOrEqual(1);
    });

    it('is idempotent: second call flags alreadyMapped and does not duplicate rows', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('ateidem');
      const { name, entityId } = await makeGuacUserEntity();

      const first = await attachExistingGuacResourceToTenant({
        type: 'user', name, tenantId, tenantCode,
      });
      const second = await attachExistingGuacResourceToTenant({
        type: 'user', name, tenantId, tenantCode,
      });
      expect(first.alreadyMapped).toBe(false);
      expect(second.alreadyMapped).toBe(true);

      const mapRows = await testQuery(
        `SELECT count(*)::int AS n FROM tbpam_tenant_user_map WHERE entity_id = $1`,
        [entityId]
      );
      expect(mapRows.rows[0].n).toBe(1);

      const memberRows = await testQuery(
        `SELECT count(*)::int AS n FROM guacamole_user_group_member
         WHERE user_group_id = $1 AND member_entity_id = $2`,
        [first.tenantRootGroupId, entityId]
      );
      expect(memberRows.rows[0].n).toBe(1);
    });

    it('throws GuacResourceNotFoundError for a non-existent name', async () => {
      await expect(
        attachExistingGuacResourceToTenant({
          type: 'user',
          name: 'definitely-does-not-exist-' + Date.now(),
          tenantId: makeTenantUuid(),
          tenantCode: markerId('nf'),
        })
      ).rejects.toBeInstanceOf(GuacResourceNotFoundError);
    });

    it('maps a user_group', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('ateug');
      const { identifier, userGroupId } = await makeGuacUserGroupEntity();

      const result = await attachExistingGuacResourceToTenant({
        type: 'user_group', name: identifier, tenantId, tenantCode,
      });

      expect(result.id).toBe(userGroupId);
      const mapRow = await testQuery(
        `SELECT tenant_id FROM tbpam_tenant_user_group_map WHERE user_group_id = $1`,
        [userGroupId]
      );
      // The tenant root itself is also mapped here; we just check our target is mapped with tenantId.
      expect(mapRow.rows.some(r => r.tenant_id === tenantId)).toBe(true);
    });

    it('maps a connection', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('ateconn');
      const { connectionId, name } = await makeGuacConnection();

      const result = await attachExistingGuacResourceToTenant({
        type: 'connection', name, tenantId, tenantCode,
      });
      expect(result.id).toBe(connectionId);

      const mapRow = await testQuery(
        `SELECT tenant_id FROM tbpam_tenant_connection_map WHERE connection_id = $1`,
        [connectionId]
      );
      expect(mapRow.rows[0].tenant_id).toBe(tenantId);
    });

    it('maps a connection_group', async () => {
      const tenantId = makeTenantUuid();
      const tenantCode = markerId('atecg');
      const { connectionGroupId, name } = await makeGuacConnectionGroup();

      const result = await attachExistingGuacResourceToTenant({
        type: 'connection_group', name, tenantId, tenantCode,
      });
      expect(result.id).toBe(connectionGroupId);

      const mapRow = await testQuery(
        `SELECT tenant_id FROM tbpam_tenant_connection_group_map WHERE connection_group_id = $1`,
        [connectionGroupId]
      );
      expect(mapRow.rows[0].tenant_id).toBe(tenantId);
    });
  });
});
