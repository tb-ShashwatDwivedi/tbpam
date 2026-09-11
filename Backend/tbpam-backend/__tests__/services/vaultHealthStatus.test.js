import { getVaultHttpStatus, isVaultUnhealthy } from '../../src/helpers/apiHelperFunction.js';

describe('vault health status helpers', () => {
    it('reads real Vault HTTP status from vault_status, not masked status', () => {
        expect(getVaultHttpStatus({ status: 200, vault_status: 503 })).toBe(503);
        expect(getVaultHttpStatus({ status: 200, vault_status: 501 })).toBe(501);
        expect(getVaultHttpStatus({ status: 503 })).toBe(503);
    });

    it('detects sealed or uninitialized Vault', () => {
        expect(isVaultUnhealthy({ status: 200, vault_status: 503 })).toBe(true);
        expect(isVaultUnhealthy({ status: 200, vault_status: 501 })).toBe(true);
        expect(isVaultUnhealthy({ status: 200, vault_status: 200 })).toBe(false);
        expect(isVaultUnhealthy({ status: 200 })).toBe(false);
    });
});
