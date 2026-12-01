import { describe, expect, it } from '@jest/globals';
import {
  dockerExecCommand,
  buildEscrowListCommand,
  buildSoftHsmSlotsCommand,
  parseSoftHsmSlots,
  parseEscrowDirectoryEntries,
  isMissingEscrowListing,
  wrapTbpamCoreCommand,
  restartTbpamCoreCommand,
  restartGuacdCommand,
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

  it('restarts only guacd inside the core container for syslog', () => {
    const previous = process.env.TBPAM_CORE_CONTAINER_NAME;
    process.env.TBPAM_CORE_CONTAINER_NAME = 'tbpam-core';
    try {
      const cmd = restartGuacdCommand();
      expect(cmd).toMatch(/^docker exec tbpam-core /);
      expect(cmd).toContain('pkill -x guacd');
      expect(cmd).toContain('/usr/local/sbin/guacd');
      expect(cmd).toContain('LD_LIBRARY_PATH');
      expect(cmd).not.toContain('&;');
      expect(cmd).not.toContain('docker restart');
      expect(cmd).not.toContain('catalina');
    } finally {
      if (previous === undefined) delete process.env.TBPAM_CORE_CONTAINER_NAME;
      else process.env.TBPAM_CORE_CONTAINER_NAME = previous;
    }
  });

  it('restarts the core container instead of systemd when TBPAM_CORE_CONTAINER_NAME is set', () => {
    const previous = process.env.TBPAM_CORE_CONTAINER_NAME;
    process.env.TBPAM_CORE_CONTAINER_NAME = 'tbpam-core';
    try {
      expect(restartTbpamCoreCommand()).toBe(
        'docker restart tbpam-core && echo RESTART_SUCCESS || echo RESTART_FAILED',
      );
      expect(restartTbpamCoreCommand()).not.toContain('docker exec');
    } finally {
      if (previous === undefined) delete process.env.TBPAM_CORE_CONTAINER_NAME;
      else process.env.TBPAM_CORE_CONTAINER_NAME = previous;
    }
  });

  it('wraps tbPAM core file commands when TBPAM_CORE_CONTAINER_NAME is set', () => {
    const previous = process.env.TBPAM_CORE_CONTAINER_NAME;
    process.env.TBPAM_CORE_CONTAINER_NAME = 'tbpam-core';
    try {
      expect(wrapTbpamCoreCommand('cat /etc/guacamole/command-acl.conf')).toBe(
        "docker exec tbpam-core sh -lc 'cat /etc/guacamole/command-acl.conf'",
      );
    } finally {
      if (previous === undefined) delete process.env.TBPAM_CORE_CONTAINER_NAME;
      else process.env.TBPAM_CORE_CONTAINER_NAME = previous;
    }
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

  it('parses escrow .json files from ls -la output', () => {
    const stdout = `-rw------- 1 root root 128 Dec  1 12:00 192.168.0.31.json`;
    expect(parseEscrowDirectoryEntries(stdout)).toEqual(['192.168.0.31.json']);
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
