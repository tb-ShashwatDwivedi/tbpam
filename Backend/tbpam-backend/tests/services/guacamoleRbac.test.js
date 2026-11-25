import {
    guacamoleSystemGrants,
    guacamoleSystemPatch,
    readSystemPermissions,
    shouldSyncUsername,
    trustedEffectiveKeys,
    TBPAM_ADMINISTER_KEY,
} from '../../src/helpers/guacamoleRbac.js';

describe('guacamole system permission sync', () => {
    test('administer from /me marks only ADMINISTER', () => {
        const desired = guacamoleSystemGrants([
            TBPAM_ADMINISTER_KEY,
            'tbpam.users.create',
            'tbpam.tbpamcore.create_user',
        ]);
        expect(guacamoleSystemPatch([], desired)).toEqual([
            { op: 'add', path: '/systemPermissions', value: 'ADMINISTER' },
        ]);
    });

    test('an old guacamole key marks the same core permission', () => {
        expect(guacamoleSystemGrants([
            'tbpam.guacamole.create_user',
        ])).toEqual(['CREATE_USER']);
    });

    test('every admin key spelling grants ADMINISTER', () => {
        expect(guacamoleSystemGrants(['tbpam.tbpamcore.administer'])).toEqual(['ADMINISTER']);
        expect(guacamoleSystemGrants(['tbpam.system.administer'])).toEqual(['ADMINISTER']);
        expect(guacamoleSystemGrants([
            'tbpam.system.administer',
            'tbpam.tbpamcore.create_user',
        ])).toEqual(['ADMINISTER']);
    });

    test('every audit key spelling grants AUDIT', () => {
        expect(guacamoleSystemGrants(['tbpam.tbpamcore.audit'])).toEqual(['AUDIT']);
        expect(guacamoleSystemGrants(['tbpam.system.audit'])).toEqual(['AUDIT']);
        expect(guacamoleSystemGrants(['tbpam.super.audit'])).toEqual(['AUDIT']);
    });

    test('create_user from /me marks CREATE_USER and nothing else', () => {
        const desired = guacamoleSystemGrants(['tbpam.tbpamcore.create_user']);
        expect(desired).toEqual(['CREATE_USER']);
        expect(guacamoleSystemPatch(['AUDIT'], desired)).toEqual([
            { op: 'remove', path: '/systemPermissions', value: 'AUDIT' },
            { op: 'add', path: '/systemPermissions', value: 'CREATE_USER' },
        ]);
    });

    test('dropping administer removes ADMINISTER and a stale CREATE_USER', () => {
        expect(guacamoleSystemPatch(['ADMINISTER', 'CREATE_USER'], [])).toEqual([
            { op: 'remove', path: '/systemPermissions', value: 'ADMINISTER' },
            { op: 'remove', path: '/systemPermissions', value: 'CREATE_USER' },
        ]);
    });

    test('audit and create connection can be selected together', () => {
        expect(guacamoleSystemGrants([
            'tbpam.tbpamcore.audit',
            'tbpam.tbpamcore.create_connection',
            'tbpam.assets.read',
        ])).toEqual(['AUDIT', 'CREATE_CONNECTION']);
    });

    test('reads systemPermissions only when the list is present', () => {
        expect(readSystemPermissions(null)).toEqual([]);
        expect(readSystemPermissions({ message: 'not found' })).toEqual([]);
        expect(readSystemPermissions({ systemPermissions: ['ADMINISTER'] })).toEqual(['ADMINISTER']);
        expect(readSystemPermissions({ data: { systemPermissions: ['CREATE_USER'] } })).toEqual(['CREATE_USER']);
    });

    test('a permission list is used only when the service key matches', () => {
        const previous = process.env.CYBERSIO_SERVICE_KEY;
        process.env.CYBERSIO_SERVICE_KEY = 'test-service-key';
        expect(trustedEffectiveKeys('test-service-key', ['tbpam.tbpamcore.administer', 1])).toEqual([
            'tbpam.tbpamcore.administer',
        ]);
        expect(trustedEffectiveKeys('wrong', ['tbpam.tbpamcore.administer'])).toBeUndefined();
        expect(trustedEffectiveKeys('test-service-key', 'nope')).toBeUndefined();
        if (previous === undefined) delete process.env.CYBERSIO_SERVICE_KEY;
        else process.env.CYBERSIO_SERVICE_KEY = previous;
    });

    test('the service admin account is not synced', () => {
        const previous = process.env.TBPAM_CORE_API_ADMIN_USER;
        process.env.TBPAM_CORE_API_ADMIN_USER = 'guacadmin';
        expect(shouldSyncUsername('guacadmin')).toBe(false);
        expect(shouldSyncUsername('GuacAdmin')).toBe(false);
        expect(shouldSyncUsername('unknown')).toBe(false);
        expect(shouldSyncUsername('')).toBe(false);
        expect(shouldSyncUsername('alice')).toBe(true);
        if (previous === undefined) delete process.env.TBPAM_CORE_API_ADMIN_USER;
        else process.env.TBPAM_CORE_API_ADMIN_USER = previous;
    });

    test('no core keys leave the account with no system permission adds', () => {
        expect(guacamoleSystemGrants(['tbpam.users.read'])).toEqual([]);
        expect(guacamoleSystemPatch([], [])).toEqual([]);
    });
});
