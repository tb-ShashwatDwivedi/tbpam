import { jest, describe, expect, it, beforeEach, afterEach } from '@jest/globals';

const cybersioV2Request = jest.fn();
const isCybersioPeerConfigured = jest.fn(() => true);
const isCybersioServiceKeyConfigured = jest.fn(() => true);

jest.unstable_mockModule('../../src/services/cybersioInternalClient.js', () => ({
    cybersioV2Request,
    isCybersioPeerConfigured,
    isCybersioServiceKeyConfigured,
}));

const { seedIamBootstrap, seedIamAdminRole } = await import('../../src/services/iamBootstrapSeedService.js');

describe('seedIamBootstrap', () => {
    const prev = { ...process.env };

    beforeEach(() => {
        cybersioV2Request.mockReset();
        process.env.TBPAM_IAM_BOOTSTRAP = 'true';
        process.env.CYBERSIO_SERVICE_TOKEN = 'test-jwt';
    });

    afterEach(() => {
        process.env = { ...prev };
    });

    it('skips role seed when IAM auth is not configured', async () => {
        delete process.env.CYBERSIO_SERVICE_TOKEN;
        isCybersioServiceKeyConfigured.mockReturnValue(false);
        const result = await seedIamAdminRole({ trigger: 'test' });
        expect(result.skipped).toBe(true);
        expect(result.reason).toBe('iam-auth');
        expect(cybersioV2Request).not.toHaveBeenCalled();
    });

    it('bootstrap seeds role with service key via by-permission-keys', async () => {
        delete process.env.CYBERSIO_SERVICE_TOKEN;
        isCybersioServiceKeyConfigured.mockReturnValue(true);
        cybersioV2Request.mockImplementation(async ({ method, path, body }) => {
            if (method === 'POST' && path === '/v2/api/roles/by-permission-keys') {
                expect(body.permissionKeys).toEqual(['tbpam.administer.administer']);
                expect(body.productName).toBe('tbpam');
                return {
                    status: 201,
                    data: {
                        data: {
                            name: body.name,
                            created: [{ tenantId: 'tenant-1', roleId: 'role-1' }],
                            tenantCount: 1,
                        },
                    },
                };
            }
            if (method === 'GET' && path.includes('/roles?')) {
                return { status: 200, data: { data: [] } };
            }
            if (method === 'GET' && path.includes('/permissions?')) {
                return { status: 200, data: { data: [{ id: 'perm-1', permissionKey: 'tbpam.administer.administrator' }] } };
            }
            if (method === 'PATCH' && path.includes('/roles/')) {
                return { status: 200, data: {} };
            }
            return { status: 200, data: { data: [] } };
        });
        const result = await seedIamBootstrap({ trigger: 'test' });
        expect(result.ok).toBe(true);
        expect(cybersioV2Request).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'POST',
                path: '/v2/api/roles/by-permission-keys',
            }),
        );
    });
});