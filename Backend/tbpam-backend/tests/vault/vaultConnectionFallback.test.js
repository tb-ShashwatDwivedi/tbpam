import { describe, expect, it } from '@jest/globals';
import { isVaultInfrastructureError } from '../../src/vault/vaultConnectionFallback.js';

describe('isVaultInfrastructureError', () => {
  it('detects vault broker outages', () => {
    expect(isVaultInfrastructureError({ statusCode: 502, message: 'Vault login failed' })).toBe(true);
    expect(isVaultInfrastructureError({ message: 'Vault unreachable: ECONNREFUSED' })).toBe(true);
    expect(isVaultInfrastructureError({ statusCode: 404, message: 'No credentials for this IP' })).toBe(false);
  });
});