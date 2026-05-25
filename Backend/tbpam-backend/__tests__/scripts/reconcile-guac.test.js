// Plan 4 — reconciler integration tests against the real TBPAM DB.
//
// Verifies:
//   * findOrphans returns entities that lack a sidecar map row.
//   * Running the pin step (attachExistingGuacResourceToTenant) via the same
//     code path the CLI uses maps the orphan to the supplied tenant and makes
//     it disappear from findOrphans.
//   * A second pin attempt is a no-op (alreadyMapped=true).

import {
    testQuery,
    makeTenantUuid,
    cleanupTestData,
    TEST_RUN_MARKER,
} from '../helpers/testDb.js';
import {
    makeGuacUserEntity,
    makeGuacConnection,
    makeGuacConnectionGroup,
    makeGuacUserGroupEntity,
    markerId,
} from '../helpers/fixtures.js';
import { findOrphans } from '../../scripts/reconcile-guac-tenants.js';
import { attachExistingGuacResourceToTenant } from '../../src/services/guacTenantOps.js';

const tenantCode = `reconcile-${TEST_RUN_MARKER}`;

describe('reconcile-guac-tenants', () => {
    afterAll(async () => {
        await cleanupTestData();
    });

    describe('findOrphans', () => {
        it('returns a seeded connection that has no sidecar map row', async () => {
            const conn = await makeGuacConnection();
            const orphans = await findOrphans('connection', 10000);
            const hit = orphans.find((o) => o.rawId === conn.connectionId);
            expect(hit).toBeDefined();
            expect(hit.name).toBe(conn.name);
            expect(hit.type).toBe('connection');
        });

        it('returns a seeded user entity that has no sidecar map row', async () => {
            const user = await makeGuacUserEntity();
            const orphans = await findOrphans('user', 10000);
            const hit = orphans.find((o) => o.rawId !== undefined && o.name === user.name);
            expect(hit).toBeDefined();
            expect(hit.entityId).toBe(user.entityId);
        });

        it('returns a seeded connection_group that has no sidecar map row', async () => {
            const cg = await makeGuacConnectionGroup();
            const orphans = await findOrphans('connection_group', 10000);
            const hit = orphans.find((o) => o.rawId === cg.connectionGroupId);
            expect(hit).toBeDefined();
            expect(hit.name).toBe(cg.name);
        });

        it('returns a seeded user_group that has no sidecar map row', async () => {
            const ug = await makeGuacUserGroupEntity();
            const orphans = await findOrphans('user_group', 10000);
            const hit = orphans.find((o) => o.rawId === ug.userGroupId);
            expect(hit).toBeDefined();
            expect(hit.name).toBe(ug.identifier);
        });
    });

    describe('reconcile → pin flow', () => {
        it('pins a connection orphan and removes it from subsequent findOrphans', async () => {
            const tenantId = makeTenantUuid();
            const conn = await makeGuacConnection();

            const before = await findOrphans('connection', 10000);
            expect(before.some((o) => o.rawId === conn.connectionId)).toBe(true);

            const result = await attachExistingGuacResourceToTenant({
                type: 'connection',
                name: conn.name,
                tenantId,
                tenantCode,
                parentGroupId: null,
            });
            expect(result.alreadyMapped).toBe(false);
            expect(result.id).toBe(conn.connectionId);

            const after = await findOrphans('connection', 10000);
            expect(after.some((o) => o.rawId === conn.connectionId)).toBe(false);

            const mapRow = await testQuery(
                `SELECT tenant_id FROM tbpam_tenant_connection_map WHERE connection_id = $1`,
                [conn.connectionId],
            );
            expect(mapRow.rowCount).toBe(1);
            expect(mapRow.rows[0].tenant_id).toBe(tenantId);
        });

        it('pinning twice is a no-op (alreadyMapped=true on second run)', async () => {
            const tenantId = makeTenantUuid();
            const cg = await makeGuacConnectionGroup();

            const a = await attachExistingGuacResourceToTenant({
                type: 'connection_group',
                name: cg.name,
                tenantId,
                tenantCode,
            });
            expect(a.alreadyMapped).toBe(false);

            const b = await attachExistingGuacResourceToTenant({
                type: 'connection_group',
                name: cg.name,
                tenantId,
                tenantCode,
            });
            expect(b.alreadyMapped).toBe(true);
            expect(b.id).toBe(cg.connectionGroupId);
        });

        it('pins a user orphan using entity_id as the map key', async () => {
            const tenantId = makeTenantUuid();
            const user = await makeGuacUserEntity();

            await attachExistingGuacResourceToTenant({
                type: 'user',
                name: user.name,
                tenantId,
                tenantCode,
            });

            // Verify map row keyed on entity_id (not user_id).
            const mapRow = await testQuery(
                `SELECT tenant_id FROM tbpam_tenant_user_map WHERE entity_id = $1`,
                [user.entityId],
            );
            expect(mapRow.rowCount).toBe(1);
            expect(mapRow.rows[0].tenant_id).toBe(tenantId);
        });
    });
});

// Silence the unused-import complaint if eslint is configured that way.
void markerId;
