import { describe, expect, it } from '@jest/globals';
import { humanizeUsername, mapLdapEntryToGuacAttributes } from '../../src/services/adLdapProfileService.js';

describe('adLdapProfileService', () => {
    it('humanizes dotted usernames', () => {
        expect(humanizeUsername('chandra.shekhar')).toBe('Chandra Shekhar');
    });

    it('maps typical AD entry fields to guac attributes', () => {
        const entry = {
            objectName: 'CN=Chandra Shekhar,CN=Users,DC=tech-bridge,DC=biz',
            attributes: [
                { type: 'displayName', vals: ['Chandra Shekhar'] },
                { type: 'mail', vals: ['chandra.shekhar@tech-bridge.biz'] },
                { type: 'company', vals: ['TechBridge Consultancy Services Pvt Ltd'] },
                { type: 'department', vals: ['Product CyberSIO'] },
                { type: 'title', vals: ['Associate Software Developer Intern'] },
            ],
        };

        const attrs = mapLdapEntryToGuacAttributes(entry, 'chandra.shekhar');
        expect(attrs['guac-full-name']).toBe('Chandra Shekhar');
        expect(attrs['guac-email-address']).toBe('chandra.shekhar@tech-bridge.biz');
        expect(attrs['guac-organization']).toBe('TechBridge Consultancy Services Pvt Ltd');
        expect(attrs['guac-organizational-role']).toBe('Associate Software Developer Intern');
    });

    it('falls back to username when name attributes are missing', () => {
        const entry = {
            objectName: 'CN=foo,DC=example,DC=com',
            attributes: [{ type: 'mail', vals: ['foo@example.com'] }],
        };
        const attrs = mapLdapEntryToGuacAttributes(entry, 'foo.bar');
        expect(attrs['guac-full-name']).toBe('Foo Bar');
    });
});