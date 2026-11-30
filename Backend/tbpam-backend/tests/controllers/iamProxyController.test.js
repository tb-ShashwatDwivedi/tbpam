import { describe, expect, it } from '@jest/globals';
import {
    iamProxyRemainder,
    iamRequestRemainder,
    iamRequiredPermission,
    stripNonUuidProductIdFromUrl,
} from '../../src/controllers/iamProxyController.js';

describe('iamRequiredPermission', () => {
    it('maps roles / permissions / profiles to tbpam keys, not cybersio.*', () => {
        expect(iamRequiredPermission('GET', '/roles')).toBe('tbpam.role.read');
        expect(iamRequiredPermission('POST', '/roles')).toBe('tbpam.role.create');
        expect(iamRequiredPermission('PATCH', '/roles/abc')).toBe('tbpam.role.update');
        expect(iamRequiredPermission('DELETE', '/roles/abc')).toBe('tbpam.role.delete');
        expect(iamRequiredPermission('GET', '/profiles?page=0')).toBe('tbpam.profile.read');
        expect(iamRequiredPermission('POST', '/profiles')).toBe('tbpam.profile.create');
        expect(iamRequiredPermission('DELETE', '/profiles/1')).toBe('tbpam.profile.delete');
        expect(iamRequiredPermission('GET', '/permissions?product=tbpam')).toEqual([
            'tbpam.permission.read',
            'tbpam.role.read',
            'tbpam.role.create',
            'tbpam.role.update',
        ]);
        expect(iamRequiredPermission('DELETE', '/permissions/1')).toBe('tbpam.permission.delete');
        expect(iamRequiredPermission('GET', '/users')).toEqual([
            'tbpam.profile.read',
            'tbpam.profile.update',
            'tbpam.users.read',
        ]);
        expect(iamRequiredPermission('POST', '/users')).toBe('tbpam.users.create');
        expect(iamRequiredPermission('PATCH', '/users/abc')).toBe('tbpam.users.update');
        expect(iamRequiredPermission('DELETE', '/users/abc')).toBe('tbpam.users.delete');
        expect(iamRequiredPermission('GET', '/tenants')).toBeNull();
        expect(iamProxyRemainder('/v1/tbpam/roles?page=0')).toBe('/roles?page=0');
        expect(iamProxyRemainder('/v1/tbpam/identity-permissions')).toBe('/permissions');
        expect(
            iamRequiredPermission('GET', iamProxyRemainder('/v1/tbpam/identity-permissions?product=tbpam')),
        ).toEqual(['tbpam.permission.read', 'tbpam.role.read', 'tbpam.role.create', 'tbpam.role.update']);
        expect(iamRequestRemainder({ originalUrl: '/v1/tbpam/roles/1' })).toBe('/roles/1');
    });

    it('drops productId when it is a product code, not a UUID', () => {
        const uuid = 'a1b2c3d4-e5f6-4789-a012-3456789abcde';
        expect(stripNonUuidProductIdFromUrl('/roles?productId=tbpam&productCode=tbpam')).toBe(
            '/roles?productCode=tbpam',
        );
        expect(stripNonUuidProductIdFromUrl(`/roles?productId=${uuid}`)).toBe(`/roles?productId=${uuid}`);
    });
});
