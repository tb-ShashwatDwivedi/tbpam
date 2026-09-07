import { jest } from '@jest/globals';
import {
  aclPolicyRow,
  commandGroupRow,
  queueQueryResults,
  sampleAclFileContent,
} from '../helpers/commandAclTestFixtures.js';

const mockQuery = jest.fn();
const mockCreateSSHConnection = jest.fn();
const mockExecuteSSHCommand = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
  queryCybersio: jest.fn(),
}));

await jest.unstable_mockModule('../../src/helpers/apiHelperFunction.js', () => ({
  getHelperFunction: jest.fn(),
  postHelperFunction: jest.fn(),
  putHelperFunction: jest.fn(),
  deleteHelperFunction: jest.fn(),
  pathcHelperFunction: jest.fn(),
  vaultPostHelperFunction: jest.fn(),
  vaultGetHelperFunction: jest.fn(),
  vaultPutHelperFunction: jest.fn(),
  vaultDeleteHelperFunction: jest.fn(),
  vaultPostJsonHelperFunction: jest.fn(),
  getAuthToken: jest.fn(),
  logLogout: jest.fn(),
  resolvePamTokenInfo: jest.fn(),
}));

await jest.unstable_mockModule('../../src/helpers/netDataHelperFunction.js', () => ({
  getNetDataHelperFunction: jest.fn(),
}));

await jest.unstable_mockModule('../../src/services/notificationService.js', () => ({
  notificationService: {
    triggerNotification: jest.fn().mockResolvedValue(undefined),
    buildAdminActivityContext: jest.fn(),
    mergeActivitySnapshot: jest.fn(),
    sendEmail: jest.fn(),
  },
}));

await jest.unstable_mockModule('../../src/helpers/helpers.js', () => ({
  createSSHConnection: mockCreateSSHConnection,
  executeSSHCommand: mockExecuteSSHCommand,
  addHostToInventory: jest.fn(),
  addHostsToInventory: jest.fn(),
  runDiscoverAccountPlaybook: jest.fn(),
  parseDiscoverAccountOutput: jest.fn(),
}));

const { service } = await import('../../src/services/service.js');

describe('Command ACL — file parsing and grants', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('parseAclFile / generateAclFileContent', () => {
    it('parses connection and global sections from ACL file content', () => {
      const sections = service.parseAclFile(sampleAclFileContent);

      expect(sections['connection:192.168.0.19:tester3:224']).toEqual({
        blacklist: 'ls,rm,sudo',
        blockedMessage: '*** Command blocked ***',
      });
      expect(sections.global.blacklist).toBe('passwd');
    });

    it('round-trips sections through generateAclFileContent', () => {
      const parsed = service.parseAclFile(sampleAclFileContent);
      const regenerated = service.generateAclFileContent({ ...parsed });
      const reparsed = service.parseAclFile(regenerated);

      expect(reparsed['connection:192.168.0.19:tester3:224'].blacklist)
        .toBe('ls,rm,sudo');
      expect(reparsed.global.blacklist).toBe('passwd');
    });

    it('writes connection keys in connection:ip:user:deviceId format', () => {
      const content = service.generateAclFileContent({
        'connection:192.168.0.19:tester3:224': {
          blacklist: 'ls,rm',
          blockedMessage: 'blocked',
        },
      });

      expect(content).toContain('[connection:192.168.0.19:tester3:224]');
      expect(content).toContain('blacklist=ls,rm');
    });
  });

  describe('getApprovedCommandGrants', () => {
    it('builds a grant map keyed by username:asset_id', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 70, username: 'tester3', asset_id: '224', command: 'ls' },
          { id: 71, username: 'tester3', asset_id: '224', command: 'rm' },
          { id: 72, username: 'tester2', asset_id: '221', command: 'ls' },
        ],
      });

      const grants = await service.getApprovedCommandGrants();

      expect(grants.get('tester3:224')).toEqual(new Set(['ls', 'rm']));
      expect(grants.get('tester2:221')).toEqual(new Set(['ls']));
    });

    it('excludes a request id when excludeRequestId is provided', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 70, username: 'tester3', asset_id: '224', command: 'ls' },
          { id: 71, username: 'tester3', asset_id: '224', command: 'rm' },
        ],
      });

      const grants = await service.getApprovedCommandGrants(70);

      expect(grants.get('tester3:224')).toEqual(new Set(['rm']));
    });
  });
});

describe('Command ACL — request consolidation and policy invalidation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('consolidateCommandRequestsForTriple', () => {
    it('keeps the canonical row and rejects duplicate pending/approved rows', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 68 }, { id: 69 }],
      });

      const result = await service.consolidateCommandRequestsForTriple({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
        keepRequestId: 70,
      });

      expect(result.superseded).toBe(2);
      expect(mockQuery).toHaveBeenCalledTimes(1);
      const updateSql = mockQuery.mock.calls[0][0];
      expect(updateSql).toContain("status = 'rejected'");
      expect(updateSql).toContain('id <> $4');
      expect(mockQuery.mock.calls[0][1]).toEqual(['tester3', '224', 'ls', 70]);
    });

    it('auto-selects canonical row when keepRequestId is omitted', async () => {
      queueQueryResults(mockQuery, [
        { rows: [{ id: 67 }] },
        { rows: [{ id: 69 }] },
      ]);

      await service.consolidateCommandRequestsForTriple({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
      });

      expect(mockQuery.mock.calls[0][0]).toContain('ORDER BY');
      expect(mockQuery.mock.calls[1][1][3]).toBe(67);
    });
  });

  describe('invalidateApprovedGrantsForPolicyScope', () => {
    it('resets approved grants to pending and consolidates duplicates per triple', async () => {
      queueQueryResults(mockQuery, [
        { rows: [{ command_list: JSON.stringify(['ls', 'rm']) }] },
        { rows: [{ id: 70 }] },
        { rows: [{ id: 67 }] },
        { rows: [{ id: 68 }] },
        { rows: [{ id: 71 }] },
        { rows: [{ id: 69 }] },
        { rows: [{ id: 72 }] },
      ]);

      const result = await service.invalidateApprovedGrantsForPolicyScope({
        users: JSON.stringify(['tester3']),
        devices: JSON.stringify([224]),
        command_groups: JSON.stringify(['restricted-cmds']),
      });

      expect(result.invalidated).toBe(2);

      const pendingUpdate = mockQuery.mock.calls.find((call) =>
        call[0].includes("SET status = 'pending'"),
      );
      expect(pendingUpdate[1]).toEqual(['tester3', '224', 'ls']);
    });

    it('returns zero when policy scope is incomplete', async () => {
      const result = await service.invalidateApprovedGrantsForPolicyScope({
        users: '[]',
        devices: '[]',
        command_groups: '[]',
      });

      expect(result.invalidated).toBe(0);
      expect(mockQuery).not.toHaveBeenCalled();
    });
  });

  describe('supersedePriorApprovedCommandRequests', () => {
    it('delegates to consolidateCommandRequestsForTriple with keepRequestId', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 68 }] });

      const result = await service.supersedePriorApprovedCommandRequests({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
        exceptRequestId: 70,
      });

      expect(result.superseded).toBe(1);
      expect(mockQuery.mock.calls[0][1]).toEqual(['tester3', '224', 'ls', 70]);
    });
  });
});

describe('Command ACL — approve and block checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('approveCommandUnblock rejects when command is not blocked', async () => {
    jest.spyOn(service, 'isCommandBlockedForUser').mockResolvedValue({
      blocked: false,
      blockedInDb: false,
      blockedInFile: false,
      dbMatches: [],
      fileSections: [],
    });

    const result = await service.approveCommandUnblock({
      username: 'tester3',
      assetId: '224',
      command: 'ls',
      requestId: 70,
    });

    expect(result.ok).toBe(false);
    expect(result.message).toContain('not blocked');
  });

  it('approveCommandUnblock succeeds when blocked in policy DB', async () => {
    jest.spyOn(service, 'isCommandBlockedForUser').mockResolvedValue({
      blocked: true,
      blockedInDb: true,
      blockedInFile: false,
      dbMatches: [{ policyId: 1, policyName: 'block-ls-policy' }],
      fileSections: [],
    });
    const supersedeSpy = jest.spyOn(service, 'supersedePriorApprovedCommandRequests')
      .mockResolvedValue({ superseded: 1 });

    const result = await service.approveCommandUnblock({
      username: 'tester3',
      assetId: '224',
      command: 'ls',
      requestId: 70,
    });

    expect(result.ok).toBe(true);
    expect(result.audit).toEqual({
      grantBased: true,
      command: 'ls',
      username: 'tester3',
      assetId: '224',
    });
    expect(supersedeSpy).toHaveBeenCalledWith({
      username: 'tester3',
      assetId: '224',
      command: 'ls',
      exceptRequestId: 70,
    });
  });

  it('isCommandBlockedForUser ignores grants when forApproval is true', async () => {
    jest.spyOn(service, 'findPoliciesBlockingCommand').mockResolvedValue([
      { policyId: 1, policyName: 'p1' },
    ]);
    jest.spyOn(service, 'getApprovedCommandGrants').mockResolvedValue(
      new Map([['tester3:224', new Set(['ls'])]]),
    );
    jest.spyOn(service, 'readAclFileSections').mockResolvedValue({});
    jest.spyOn(service, 'resolveDeviceIdsToConnectionIps').mockResolvedValue(['192.168.0.19']);

    const approvalCheck = await service.isCommandBlockedForUser({
      username: 'tester3',
      assetId: '224',
      command: 'ls',
      forApproval: true,
    });

    const runtimeCheck = await service.isCommandBlockedForUser({
      username: 'tester3',
      assetId: '224',
      command: 'ls',
      forApproval: false,
    });

    expect(approvalCheck.blocked).toBe(true);
    expect(runtimeCheck.blocked).toBe(false);
  });
});

describe('Command ACL — policy create/update API behavior', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockQuery.mockResolvedValue({ rows: [] });
    mockCreateSSHConnection.mockResolvedValue({ end: jest.fn() });
    mockExecuteSSHCommand.mockResolvedValue({ stdout: '', stderr: '' });
  });

  it('writeAclFileContent docker-execs into TBPAM_CORE_CONTAINER_NAME', async () => {
    const previous = process.env.TBPAM_CORE_CONTAINER_NAME;
    process.env.TBPAM_CORE_CONTAINER_NAME = 'tbpam-core';
    mockExecuteSSHCommand.mockResolvedValue({ code: 0, stdout: '', stderr: '' });

    try {
      await service.writeAclFileContent('# acl\n');
      const commands = mockExecuteSSHCommand.mock.calls.map(([, command]) => command);
      expect(commands).toHaveLength(2);
      expect(commands[0]).toMatch(/^docker exec tbpam-core /);
      expect(commands[0]).toContain('/etc/guacamole/command-acl.conf.tmp');
      expect(commands[1]).toMatch(/^docker exec tbpam-core /);
      expect(commands[1]).toContain('mv ');
      expect(commands[1]).toContain('/etc/guacamole/command-acl.conf');
    } finally {
      if (previous === undefined) delete process.env.TBPAM_CORE_CONTAINER_NAME;
      else process.env.TBPAM_CORE_CONTAINER_NAME = previous;
    }
  });

  it('createCommandAclPolicy validates required devices', async () => {
    const result = await service.createCommandAclPolicy({
      policy_name: 'new-policy',
      users: ['tester3'],
      devices: [],
      command_groups: ['restricted-cmds'],
    });
    expect(result.status).toBe(400);
    expect(result.message).toContain('device');
  });

  it('createCommandAclPolicy validates required users', async () => {
    const result = await service.createCommandAclPolicy({
      policy_name: 'new-policy-users',
      users: [],
      devices: [224],
      command_groups: ['restricted-cmds'],
    });
    expect(result.status).toBe(400);
    expect(result.message).toContain('user');
  });

  it('createCommandAclPolicy invalidates grants and syncs ACL file after insert', async () => {
    jest.spyOn(service, 'resolveOrderedConnectionIps').mockResolvedValue(['192.168.0.19']);
    jest.spyOn(service, 'invalidateApprovedGrantsForPolicyScope').mockResolvedValue({ invalidated: 1 });
    const syncSpy = jest.spyOn(service, 'updateAclConfigFile').mockResolvedValue(undefined);

    queueQueryResults(mockQuery, [
      { rows: [] },
      { rows: [aclPolicyRow] },
    ]);

    const result = await service.createCommandAclPolicy({
      policy_name: 'block-ls-policy',
      users: ['tester3'],
      devices: [224],
      command_groups: ['restricted-cmds'],
      blocked_message: '*** Command blocked ***',
    });

    expect(result.status).toBe(201);
    expect(result.success).toBe(true);
    expect(service.invalidateApprovedGrantsForPolicyScope).toHaveBeenCalledWith(aclPolicyRow);
    expect(syncSpy).toHaveBeenCalledTimes(1);

    jest.restoreAllMocks();
  });

  it('updateCommandAclPolicy invalidates grants on every save and syncs ACL file', async () => {
    jest.spyOn(service, 'invalidateApprovedGrantsForPolicyScope').mockResolvedValue({ invalidated: 2 });
    const syncSpy = jest.spyOn(service, 'updateAclConfigFile').mockResolvedValue(undefined);

    queueQueryResults(mockQuery, [
      { rows: [aclPolicyRow] },
      { rows: [{ ...aclPolicyRow, description: 'updated desc' }] },
    ]);

    const result = await service.updateCommandAclPolicy(1, {
      description: 'updated desc',
    });

    expect(result.status).toBe(200);
    expect(service.invalidateApprovedGrantsForPolicyScope).toHaveBeenCalled();
    expect(syncSpy).toHaveBeenCalledTimes(1);

    jest.restoreAllMocks();
  });

  it('updateCommandAclPolicy returns 404 when policy does not exist', async () => {
    queueQueryResults(mockQuery, [{ rows: [] }]);

    const result = await service.updateCommandAclPolicy(999, { description: 'x' });

    expect(result.status).toBe(404);
  });
});

describe('Command ACL — getAclConfigFromDb grant filtering', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('subtracts approved commands from per-user connection sections', async () => {
    jest.spyOn(service, 'getApprovedCommandGrants').mockResolvedValue(
      new Map([['tester3:224', new Set(['ls'])]]),
    );

    queueQueryResults(mockQuery, [
      { rows: [aclPolicyRow] },
      { rows: [{ connection_id: 224, hostname: '192.168.0.19' }] },
      { rows: [commandGroupRow] },
    ]);

    const config = await service.getAclConfigFromDb();

    const section = config.newSections['connection:192.168.0.19:tester3:224'];
    expect(section).toBeDefined();
    expect(section.blacklist).toBe('rm,sudo');
    expect(section.blacklist).not.toContain('ls');

    jest.restoreAllMocks();
  });

  it('omits connection section when all commands are granted for user+asset', async () => {
    jest.spyOn(service, 'getApprovedCommandGrants').mockResolvedValue(
      new Map([['tester3:224', new Set(['ls', 'rm', 'sudo'])]]),
    );

    queueQueryResults(mockQuery, [
      { rows: [aclPolicyRow] },
      { rows: [{ connection_id: 224, hostname: '192.168.0.19' }] },
      { rows: [commandGroupRow] },
    ]);

    const config = await service.getAclConfigFromDb();

    expect(config.newSections['connection:192.168.0.19:tester3:224']).toBeUndefined();

    jest.restoreAllMocks();
  });
});
