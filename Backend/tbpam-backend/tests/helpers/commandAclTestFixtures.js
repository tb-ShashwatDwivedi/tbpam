/** Shared fixtures for command ACL / command request tests */

export const baseCommandRequestBody = {
  asset_id: '224',
  asset_name: 'cyberAsset',
  description: 'Need ls for troubleshooting',
  username: 'tester3',
  role: 'user',
  command: 'ls',
  priority: 'medium',
  status: 'pending',
};

export const pendingCommandRequest = {
  id: 70,
  asset_id: '224',
  asset_name: 'cyberAsset',
  description: 'Need ls',
  username: 'tester3',
  role: 'user',
  type: 'Command',
  command: 'ls',
  priority: 'medium',
  status: 'pending',
  comment: null,
  unblock_audit: null,
};

export const approvedCommandRequest = {
  ...pendingCommandRequest,
  id: 70,
  status: 'approved',
  unblock_audit: JSON.stringify({
    grantBased: true,
    command: 'ls',
    username: 'tester3',
    assetId: '224',
  }),
};

export const aclPolicyRow = {
  id: 1,
  policy_name: 'block-ls-policy',
  description: 'Block dangerous commands',
  protocol: 'SSH',
  priority: 1,
  default_action: 'deny',
  status: true,
  users: JSON.stringify(['tester3']),
  devices: JSON.stringify([224]),
  command_groups: JSON.stringify(['restricted-cmds']),
  connection_ips: JSON.stringify(['192.168.0.19']),
};

export const commandGroupRow = {
  id: 10,
  group_name: 'restricted-cmds',
  command_list: JSON.stringify(['ls', 'rm', 'sudo']),
  status: true,
};

export const sampleAclFileContent = `[connection:192.168.0.19:tester3:224]
blacklist=ls,rm,sudo
blocked_message=*** Command blocked ***

[global]
blacklist=passwd
blocked_message=*** Command blocked ***
`;

/**
 * Register sequential mock responses for mockQuery.
 * Each call to query() consumes the next queued result.
 */
export const queueQueryResults = (mockQuery, results) => {
  results.forEach((result) => {
    mockQuery.mockResolvedValueOnce(
      result === undefined ? { rows: [] } : result,
    );
  });
};
