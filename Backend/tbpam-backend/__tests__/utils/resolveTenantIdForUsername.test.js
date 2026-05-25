import { resolveTenantIdForUsername } from '../../src/utils/tenantFilter.js';
import { requestContext } from '../../src/utils/requestContext.js';
import { makeGuacUserEntity, makeTenantUuid } from '../helpers/fixtures.js';
import { query } from '../../src/config/db.js';
import { cleanupTestData } from '../helpers/testDb.js';

afterAll(async () => {
    await cleanupTestData();
});

describe('resolveTenantIdForUsername', () => {
    test('returns null when username is falsy', async () => {
        expect(await resolveTenantIdForUsername(null)).toBeNull();
        expect(await resolveTenantIdForUsername('')).toBeNull();
    });

    test('returns tenant_id from requestContext when set (no DB hop)', async () => {
        const ctxTenantId = makeTenantUuid();
        const tid = await requestContext.run({ tenantId: ctxTenantId, tenantCode: 'c' }, () =>
            resolveTenantIdForUsername('whatever-username')
        );
        expect(tid).toBe(ctxTenantId);
    });

    test('falls back to DB lookup when no context', async () => {
        const { entityId, name } = await makeGuacUserEntity();
        const tenantId = makeTenantUuid();
        await query(
            `INSERT INTO tbpam_tenant_user_map (tenant_id, entity_id) VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [tenantId, entityId],
            { isWrite: true }
        );

        const tid = await resolveTenantIdForUsername(name);
        expect(tid).toBe(tenantId);
    });

    test('returns null when no context and no map row', async () => {
        const { name } = await makeGuacUserEntity();
        const tid = await resolveTenantIdForUsername(name);
        expect(tid).toBeNull();
    });

    test('super-admin context ignores tenantId, falls to DB', async () => {
        const { entityId, name } = await makeGuacUserEntity();
        const tenantId = makeTenantUuid();
        await query(
            `INSERT INTO tbpam_tenant_user_map (tenant_id, entity_id) VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [tenantId, entityId],
            { isWrite: true }
        );
        const tid = await requestContext.run(
            { tenantId: makeTenantUuid(), tenantCode: 'x', isSuperAdmin: true },
            () => resolveTenantIdForUsername(name)
        );
        expect(tid).toBe(tenantId);
    });
});
