import { describe, expect, it } from '@jest/globals';
import { guacamolePasswordHash } from '../../src/services/coreBootstrapAdminService.js';

describe('guacamolePasswordHash', () => {
    it('matches stock guacadmin schema hash', () => {
        const salt = Buffer.from('FE24ADC5E11E2B25288D1704ABE67A79E342ECC26064CE69C5B3177795A82264', 'hex');
        const hash = guacamolePasswordHash('guacadmin', salt);
        expect(hash.toString('hex').toUpperCase()).toBe(
            'CA458A7D494E3BE824F5E1E175A1556C0F8EEF2C2D7DF3633BEC4A29C4411960',
        );
    });
});