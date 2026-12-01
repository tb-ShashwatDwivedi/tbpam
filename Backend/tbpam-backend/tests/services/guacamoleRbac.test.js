import {
    coreKeysFromIamPermissions,
    filterCoreSyncKeys,
    guacamoleSystemGrants,
    iamPermissionKey,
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
        ]);
        expect(guacamoleSystemPatch([], desired)).toEqual([
            { op: 'add', path: '/systemPermissions', value: 'ADMINISTER' },
        ]);
    });

    test('iamPermissionKey normalizes administer', () => {
        expect(iamPermissionKey({ permissionKey: 'tbpam.administer.administer' })).toBe('tbpam.administer');
        expect(iamPermissionKey({ permissionKey: 'tbpam.administer.administrator' })).toBe('tbpam.administer');
        expect(
            coreKeysFromIamPermissions([
                { permissionKey: 'tbpam.administer' },
                { permissionKey: 'tbpam.role.read' },
            ]),
        ).toEqual(['tbpam.administer']);
    });

    test('only core-sync keys count', () => {
        expect(filterCoreSyncKeys(['tbpam.dashboard.read', 'tbpam.assets.create'])).toEqual([
            'tbpam.assets.create',
        ]);
        expect(guacamoleSystemGrants(['tbpam.tbpamcore.create_user'])).toEqual([]);
    });

    test('administer key grants ADMINISTER', () => {
        expect(guacamoleSystemGrants(['tbpam.administer'])).toEqual(['ADMINISTER']);
    });

    test('tbpam.assets.create maps to connection grants', () => {
        expect(guacamoleSystemGrants(['tbpam.assets.create'])).toEqual([
            'CREATE_CONNECTION',
            'CREATE_CONNECTION_GROUP',
        ]);
    });

    test('dropping administer removes ADMINISTER', () => {
        expect(guacamoleSystemPatch(['ADMINISTER'], [])).toEqual([
            { op: 'remove', path: '/systemPermissions', value: 'ADMINISTER' },
        ]);
    });

    test('removing assets.create removes connection grants', () => {
        expect(guacamoleSystemPatch(
            ['CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'],
            guacamoleSystemGrants(['tbpam.users.read']),
        )).toEqual([
            { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION' },
            { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION_GROUP' },
        ]);
    });

    test('administer replaces a leftover create-connection grant', () => {
        expect(guacamoleSystemPatch(
            ['CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'],
            guacamoleSystemGrants(['tbpam.administer']),
        )).toEqual([
            { op: 'add', path: '/systemPermissions', value: 'ADMINISTER' },
            { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION' },
            { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION_GROUP' },
        ]);
    });

    test('reads systemPermissions only when the list is present', () => {
        expect(readSystemPermissions(null)).toEqual([]);
        expect(readSystemPermissions({ systemPermissions: ['ADMINISTER'] })).toEqual(['ADMINISTER']);
    });

    test('service key filters to core-sync keys', () => {
        const previous = process.env.CYBERSIO_SERVICE_KEY;
        process.env.CYBERSIO_SERVICE_KEY = 'test-service-key';
        expect(trustedEffectiveKeys('test-service-key', ['tbpam.administer', 'tbpam.users.read'])).toEqual([
            'tbpam.administer',
        ]);
        if (previous === undefined) delete process.env.CYBERSIO_SERVICE_KEY;
        else process.env.CYBERSIO_SERVICE_KEY = previous;
    });

    test('shouldSyncUsername', () => {
        const previous = process.env.TBPAM_CORE_API_ADMIN_USER;
        process.env.TBPAM_CORE_API_ADMIN_USER = 'guacadmin';
        expect(shouldSyncUsername('guacadmin')).toBe(false);
        expect(shouldSyncUsername('alice')).toBe(true);
        if (previous === undefined) delete process.env.TBPAM_CORE_API_ADMIN_USER;
        else process.env.TBPAM_CORE_API_ADMIN_USER = previous;
    });

    test('no core keys leave the account with no system permission adds', () => {
        expect(guacamoleSystemGrants(['tbpam.users.read'])).toEqual([]);
        expect(guacamoleSystemPatch([], [])).toEqual([]);
    });
});