import { describe, expect, it } from '@jest/globals';
import {
    iamProxyRemainder,
    iamRequiredPermission,
    stripNonUuidProductIdFromUrl,
} from '../../src/controllers/iamProxyController.js';

describe('iamRequiredPermission', () => {
    it('maps roles / permissions / profiles to tbpam keys, not cybersio.*', () => {
        expect(iamRequiredPermission('GET', '/roles')).toBe('tbpam.roles.read');
        expect(iamRequiredPermission('POST', '/roles')).toBe('tbpam.roles.update');
        expect(iamRequiredPermission('PATCH', '/roles/abc')).toBe('tbpam.roles.update');
        expect(iamRequiredPermission('GET', '/profiles?page=0')).toBe('tbpam.profiles.read');
        expect(iamRequiredPermission('DELETE', '/profiles/1')).toBe('tbpam.profiles.update');
        expect(iamRequiredPermission('GET', '/permissions?product=tbpam')).toEqual([
            'tbpam.permissions.read',
            'tbpam.roles.read',
            'tbpam.roles.update',
        ]);
        expect(iamRequiredPermission('GET', '/users')).toEqual([
            'tbpam.profiles.read',
            'tbpam.profiles.update',
            'tbpam.users.read',
        ]);
        expect(iamRequiredPermission('POST', '/users')).toBeNull();
        expect(iamRequiredPermission('GET', '/tenants')).toBeNull();
        expect(iamProxyRemainder('/iam/roles?page=0')).toBe('/roles?page=0');
        expect(iamRequiredPermission('GET', iamProxyRemainder('/iam/roles'))).toBe('tbpam.roles.read');
    });

    it('drops productId when it is a product code, not a UUID', () => {
        const uuid = 'a1b2c3d4-e5f6-4789-a012-3456789abcde';
        expect(stripNonUuidProductIdFromUrl('/roles?productId=tbpam&productCode=tbpam')).toBe(
            '/roles?productCode=tbpam',
        );
        expect(stripNonUuidProductIdFromUrl(`/roles?productId=${uuid}`)).toBe(`/roles?productId=${uuid}`);
    });
});
