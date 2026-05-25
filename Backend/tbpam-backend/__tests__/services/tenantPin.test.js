import { bestEffortTenantPin } from '../../src/services/tenantPin.js';
import { requestContext } from '../../src/utils/requestContext.js';
import {
    makeGuacUserEntity,
    makeGuacUserGroupEntity,
    makeGuacConnection,
    makeGuacConnectionGroup,
    makeTenantUuid,
    markerId,
} from '../helpers/fixtures.js';
import { cleanupTestData, testQuery } from '../helpers/testDb.js';

afterAll(async () => {
    await cleanupTestData();
});

describe('bestEffortTenantPin', () => {
    test('skips when no tenant context', async () => {
        const { name } = await makeGuacUserEntity();
        const result = await bestEffortTenantPin('user', name);
        expect(result.skipped).toBe(true);
    });

    test('skips when tenant context lacks tenantId', async () => {
        const { name } = await makeGuacUserEntity();
        const result = await requestContext.run({ tenantCode: 'x' }, () =>
            bestEffortTenantPin('user', name)
        );
        expect(result.skipped).toBe(true);
    });

    test('skips when name is empty', async () => {
        const ctx = { tenantId: makeTenantUuid(), tenantCode: markerId('tp') };
        const result = await requestContext.run(ctx, () => bestEffortTenantPin('user', ''));
        expect(result.skipped).toBe(true);
    });

    test('maps a user when tenant context is set', async () => {
        const tenantId = makeTenantUuid();
        const tenantCode = markerId('tp');
        const { name, entityId } = await makeGuacUserEntity();

        const result = await requestContext.run({ tenantId, tenantCode }, () =>
            bestEffortTenantPin('user', name)
        );
        expect(result.mapped).toBe(true);

        const mapRow = await testQuery(
            `SELECT tenant_id FROM tbpam_tenant_user_map WHERE entity_id = $1`,
            [entityId]
        );
        expect(mapRow.rows[0].tenant_id).toBe(tenantId);
    });

    test('swallows GuacResourceNotFoundError and returns error info', async () => {
        const tenantId = makeTenantUuid();
        const tenantCode = markerId('tp');
        const result = await requestContext.run({ tenantId, tenantCode }, () =>
            bestEffortTenantPin('user', 'this-user-does-not-exist-' + Date.now())
        );
        expect(result.error).toBeDefined();
        expect(result.mapped).toBeUndefined();
    });

    test('maps a user_group', async () => {
        const tenantId = makeTenantUuid();
        const tenantCode = markerId('tp');
        const { identifier, userGroupId } = await makeGuacUserGroupEntity();

        const result = await requestContext.run({ tenantId, tenantCode }, () =>
            bestEffortTenantPin('user_group', identifier)
        );
        expect(result.mapped).toBe(true);

        const mapRow = await testQuery(
            `SELECT tenant_id FROM tbpam_tenant_user_group_map WHERE user_group_id = $1`,
            [userGroupId]
        );
        expect(mapRow.rows[0].tenant_id).toBe(tenantId);
    });

    test('maps a connection', async () => {
        const tenantId = makeTenantUuid();
        const tenantCode = markerId('tp');
        const { name, connectionId } = await makeGuacConnection();

        const result = await requestContext.run({ tenantId, tenantCode }, () =>
            bestEffortTenantPin('connection', name)
        );
        expect(result.mapped).toBe(true);

        const mapRow = await testQuery(
            `SELECT tenant_id FROM tbpam_tenant_connection_map WHERE connection_id = $1`,
            [connectionId]
        );
        expect(mapRow.rows[0].tenant_id).toBe(tenantId);
    });

    test('maps a connection_group', async () => {
        const tenantId = makeTenantUuid();
        const tenantCode = markerId('tp');
        const { name, connectionGroupId } = await makeGuacConnectionGroup();

        const result = await requestContext.run({ tenantId, tenantCode }, () =>
            bestEffortTenantPin('connection_group', name)
        );
        expect(result.mapped).toBe(true);

        const mapRow = await testQuery(
            `SELECT tenant_id FROM tbpam_tenant_connection_group_map WHERE connection_group_id = $1`,
            [connectionGroupId]
        );
        expect(mapRow.rows[0].tenant_id).toBe(tenantId);
    });
});
