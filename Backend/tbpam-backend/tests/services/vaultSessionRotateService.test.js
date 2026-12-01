import { describe, it, expect } from '@jest/globals';
import { queueVaultRotateOnSessionEnd } from '../../src/services/vaultSessionRotateService.js';

describe('vaultSessionRotateService', () => {
  it('accepts vault checkout queue for linux connections', () => {
    expect(() => queueVaultRotateOnSessionEnd(42, '10.0.0.8', 'ssh')).not.toThrow();
  });

  it('skips rdp vault rotate queue', () => {
    expect(() => queueVaultRotateOnSessionEnd(42, '10.0.0.8', 'rdp')).not.toThrow();
  });
});