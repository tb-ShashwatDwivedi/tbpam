import { describe, expect, it } from '@jest/globals';
import {
  dockerExecCommand,
  buildEscrowListCommand,
  buildSoftHsmSlotsCommand,
  parseSoftHsmSlots,
  parseEscrowDirectoryEntries,
  isMissingEscrowListing,
} from '../../src/vault/hsmHostCommands.js';

describe('hsmHostCommands', () => {
  it('wraps SoftHSM and escrow commands for the HSM container', () => {
    expect(buildSoftHsmSlotsCommand({ container: 'tbpam-hsm' })).toBe(
      "docker exec tbpam-hsm sh -lc 'softhsm2-util --show-slots'",
    );
    expect(buildEscrowListCommand({ container: 'tbpam-hsm', escrowDir: '/opt/escrow' })).toContain(
      'docker exec tbpam-hsm',
    );
    expect(buildEscrowListCommand({ container: 'tbpam-hsm', escrowDir: '/opt/escrow' })).toContain(
      '|| true',
    );
  });

  it('leaves commands unwrapped when no container is configured', () => {
    expect(buildSoftHsmSlotsCommand({})).toBe('softhsm2-util --show-slots');
    expect(dockerExecCommand('', 'echo hi')).toBe('echo hi');
  });

  it('rejects unsafe container names', () => {
    expect(() => dockerExecCommand('tbpam-hsm; rm -rf /', 'true')).toThrow('Invalid HSM_CONTAINER_NAME');
  });

  it('treats a missing escrow directory as an empty listing', () => {
    expect(isMissingEscrowListing('ls: cannot access \'/opt/escrow\': No such file or directory', 2)).toBe(
      true,
    );
    expect(parseEscrowDirectoryEntries('')).toEqual([]);
  });

  it('parses SoftHSM slots with tokens present', () => {
    const stdout = `Available slots:
Slot 1734817695
    Slot info:
        Description:      SoftHSM slot ID 0x6767379f
        Token present:    yes
    Token info:
        Initialized:      yes
        Label:            MyToken
Slot 1
    Slot info:
        Token present:    yes
    Token info:
        Initialized:      no
        Label:
`;
    const slots = parseSoftHsmSlots(stdout);
    expect(slots).toHaveLength(2);
    expect(slots[0]).toMatchObject({
      token_present: true,
      initialized: true,
      label: 'MyToken',
    });
  });
});
