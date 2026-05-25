import { deriveTenantHint } from '../../src/services/cybersioSyncService.js';
import { makeGuacUserEntity, makeTenantUuid } from '../helpers/fixtures.js';
import { query } from '../../src/config/db.js';
import { cleanupTestData } from '../helpers/testDb.js';

afterAll(async () => {
    await cleanupTestData();
});

describe('cybersioSyncService.deriveTenantHint', () => {
    test('returns tenant UUID when a map row exists', async () => {
        const { entityId, name } = await makeGuacUserEntity();
        const tenantId = makeTenantUuid();
        await query(
            `INSERT INTO tbpam_tenant_user_map (tenant_id, entity_id) VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [tenantId, entityId],
            { isWrite: true }
        );

        const hint = await deriveTenantHint(name);
        expect(hint).toBe(tenantId);
    });

    test("returns 'default' when no map row exists", async () => {
        const { name } = await makeGuacUserEntity();

        const hint = await deriveTenantHint(name);
        expect(hint).toBe('default');
    });

    test("returns 'default' for a completely unknown username", async () => {
        const hint = await deriveTenantHint('some-user-that-should-not-exist-123abc');
        expect(hint).toBe('default');
    });

    test("returns 'default' when username is falsy", async () => {
        expect(await deriveTenantHint(null)).toBe('default');
        expect(await deriveTenantHint('')).toBe('default');
        expect(await deriveTenantHint(undefined)).toBe('default');
    });
});
