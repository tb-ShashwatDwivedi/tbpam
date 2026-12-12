import { jest } from '@jest/globals';
import crypto from 'crypto';

const mockQuery = jest.fn();
const mockUserCanReadConnection = jest.fn();
const mockPrepareConnectionVaultForLaunch = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
    query: mockQuery,
}));

await jest.unstable_mockModule('../../src/services/connectionAccessService.js', () => ({
    userCanReadConnection: mockUserCanReadConnection,
}));

await jest.unstable_mockModule('../../src/services/pamConnectionVaultPrep.js', () => ({
    prepareConnectionVaultForLaunch: mockPrepareConnectionVaultForLaunch,
}));

await jest.unstable_mockModule('../../src/config/coreUrls.js', () => ({
    getDefaultCoreUrl: () => 'https://core.example/tbPAM',
    getCoreLoginOrder: () => [{ id: 'core1', url: 'https://core.example/tbPAM' }],
}));

const { createPamLaunchSession, consumePamLaunchGrant } = await import(
    '../../src/services/pamSessionService.js'
);

describe('pamSessionService', () => {
    const originalGateway = process.env.PAM_SESSION_GATEWAY_ENABLED;

    beforeAll(() => {
        process.env.PAM_SESSION_GATEWAY_ENABLED = 'true';
    });

    afterAll(() => {
        process.env.PAM_SESSION_GATEWAY_ENABLED = originalGateway;
    });

    beforeEach(() => {
        jest.clearAllMocks();
        mockUserCanReadConnection.mockResolvedValue(true);
        mockPrepareConnectionVaultForLaunch.mockResolvedValue({ success: true, status: 200 });
        mockQuery.mockImplementation(async (sql) => {
            const text = String(sql);
            if (text.includes('FROM guacamole_connection')) {
                return { rows: [{ connection_id: 10, connection_name: 'ssh-1', protocol: 'ssh' }] };
            }
            if (text.startsWith('INSERT INTO pam_sessions')) {
                return { rows: [{ id: 'sess-1' }] };
            }
            if (text.startsWith('INSERT INTO pam_launch_grants')) {
                return { rows: [{ id: 'grant-1' }] };
            }
            if (text.startsWith('UPDATE pam_launch_grants')) {
                return {
                    rows: [{
                        pam_session_id: '550e8400-e29b-41d4-a716-446655440000',
                        tenant_id: 't1',
                        username: 'alice',
                        core_url: 'https://core.example/tbPAM',
                        core_id: 'core1',
                        status: 'launch_grant_issued',
                    }],
                };
            }
            if (text.startsWith('UPDATE pam_sessions')) {
                return { rows: [] };
            }
            return { rows: [] };
        });
    });

    it('rejects unsupported protocols in gateway pilot', async () => {
        const result = await createPamLaunchSession({
            connectionId: 10,
            protocol: 'rdp',
            username: 'alice',
        });
        expect(result.success).toBe(false);
        expect(result.code).toBe('PROTOCOL_NOT_SUPPORTED');
    });

    it('creates session and returns opaque launch grant', async () => {
        const result = await createPamLaunchSession({
            connectionId: 10,
            protocol: 'ssh',
            username: 'alice',
            tenantId: 't1',
        });
        expect(result.success).toBe(true);
        expect(result.data.launchGrant).toBeTruthy();
        expect(result.data.pamSessionId).toBeTruthy();
        expect(result.data.launchGrant).not.toMatch(/authToken/i);
    });

    it('consumes grant atomically and rejects replay', async () => {
        const secret = 'test-grant-secret';
        const hash = crypto.createHash('sha256').update(secret, 'utf8').digest('hex');
        let consumed = false;
        mockQuery.mockImplementation(async (sql, params) => {
            const text = String(sql);
            if (text.startsWith('UPDATE pam_launch_grants')) {
                if (!consumed && params?.[0] === hash) {
                    consumed = true;
                    return {
                        rows: [{
                            pam_session_id: '550e8400-e29b-41d4-a716-446655440000',
                            tenant_id: 't1',
                            username: 'alice',
                            core_url: 'https://core.example/tbPAM',
                            core_id: 'core1',
                            status: 'launch_grant_issued',
                        }],
                    };
                }
                return { rows: [] };
            }
            if (text.startsWith('UPDATE pam_sessions')) {
                return { rows: [] };
            }
            return { rows: [] };
        });

        const first = await consumePamLaunchGrant({
            grantSecret: secret,
            connectionId: 10,
            protocol: 'ssh',
        });
        expect(first.ok).toBe(true);

        const second = await consumePamLaunchGrant({
            grantSecret: secret,
            connectionId: 10,
            protocol: 'ssh',
        });
        expect(second.ok).toBe(false);
    });
});