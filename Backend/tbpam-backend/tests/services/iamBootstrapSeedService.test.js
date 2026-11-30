import { jest, describe, expect, it, beforeEach, afterEach } from '@jest/globals';

const cybersioV2Request = jest.fn();
const isCybersioPeerConfigured = jest.fn(() => true);
const isCybersioServiceKeyConfigured = jest.fn(() => true);

jest.unstable_mockModule('../../src/services/cybersioInternalClient.js', () => ({
    cybersioV2Request,
    isCybersioPeerConfigured,
    isCybersioServiceKeyConfigured,
}));

jest.unstable_mockModule('../../src/services/guacamoleRbacSync.js', () => ({
    syncGuacamoleSystemPermissions: jest.fn(async () => ({ ok: true })),
}));

const { seedIamBootstrap } = await import('../../src/services/iamBootstrapSeedService.js');

describe('seedIamBootstrap', () => {
    const prev = { ...process.env };

    beforeEach(() => {
        cybersioV2Request.mockReset();
        process.env.TBPAM_IAM_BOOTSTRAP = 'true';
        process.env.CYBERSIO_SERVICE_TOKEN = 'test-jwt';
        process.env.TBPAM_CORE_API_ADMIN_USER = 'guacadmin';
    });

    afterEach(() => {
        process.env = { ...prev };
    });

    it('skips when CYBERSIO_SERVICE_TOKEN is missing', async () => {
        delete process.env.CYBERSIO_SERVICE_TOKEN;
        const result = await seedIamBootstrap({ trigger: 'test' });
        expect(result.skipped).toBe(true);
        expect(result.reason).toBe('service-token');
        expect(cybersioV2Request).not.toHaveBeenCalled();
    });
});