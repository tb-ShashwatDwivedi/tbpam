#!/usr/bin/env node
/**
 * Generates tbpam_api_documentation.csv from route definitions and response templates.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'https://192.168.0.84:9999/v1/tbpam';
const OUT_FILES = [
  path.join(__dirname, '..', 'tbpam_api_documentation.csv'),
  path.join(__dirname, '..', 'tbPatch_api_documentation.csv'),
];

// Guacamole-native response samples (documented as-is per requirement)
const G = {
  authToken: {
    authToken: 'CC3A4A381C0263D9998E7369C8E149EE34B4B2156594A5CD04FE93FEF17A4C76',
    username: 'guacadmin',
    dataSource: 'postgresql',
    availableDataSources: ['postgresql'],
  },
  user: {
    username: 'guacadmin',
    password: 'guacadmin',
    attributes: { 'guac-full-name': 'Administrator' },
    lastActive: 1716000000000,
  },
  connection: {
    name: 'server-01',
    identifier: '1',
    parentIdentifier: 'ROOT',
    protocol: 'ssh',
    attributes: {},
    activeConnections: 0,
  },
  activeConnection: {
    username: 'guacadmin',
    identifier: '5c3a8b2e-uuid',
    connectionIdentifier: '1',
    connectionName: 'server-01',
    startDate: 1716000000000,
    remoteHost: '10.0.0.10',
  },
  historyConnection: {
    username: 'guacadmin',
    identifier: 'hist-uuid',
    connectionIdentifier: '1',
    connectionName: 'server-01',
    startDate: 1716000000000,
    endDate: 1716003600000,
    remoteHost: '10.0.0.10',
  },
  permissions: {
    connectionPermissions: { '1': 'READ' },
    connectionGroupPermissions: {},
    userGroupPermissions: {},
  },
  patchOp: [{ op: 'add', path: '/connectionPermissions/1', value: 'READ' }],
  sharingProfile: {
    identifier: '1',
    name: 'monitor_server-01_1',
    primaryConnectionIdentifier: '1',
    parameters: { 'read-only': 'true' },
    attributes: {},
  },
  tree: {
    name: 'ROOT',
    identifier: 'ROOT',
    type: 'ORGANIZATIONAL',
    activeConnections: 0,
    childConnections: [],
  },
  group: {
    identifier: 'finance',
    attributes: {},
  },
};

const paginated = (item) => ({
  status: 200,
  data: [item],
  pagination: {
    totalRecords: 1,
    totalPages: 1,
    currentPage: 0,
    limit: 10,
    hasNextPage: false,
    hasPreviousPage: false,
  },
});

const wrapGuac = (data) => ({ status: 200, data });

/** @type {Array<{name:string,method:string,path:string,body?:object,status?:string,code?:number,response:object,auth?:boolean}>} */
const endpoints = [
  // Public
  {
    name: 'getAuthToken',
    method: 'GET',
    path: '/getAuthToken?username=guacadmin&password=guacadmin',
    response: G.authToken,
    auth: false,
  },
  {
    name: 'health',
    method: 'GET',
    path: '/health',
    response: { success: true, message: 'Health check successful' },
    auth: false,
  },
  {
    name: 'chart_data (SSE)',
    method: 'GET',
    path: '/chart_data?after=-50&before=0&points=300',
    response: { note: 'Server-Sent Events stream: events disk_space, ram_usage, cpu_usage, system_io_usage' },
    auth: false,
  },
  {
    name: 'account-discovery stream (SSE)',
    method: 'GET',
    path: '/account-discovery/stream',
    response: { note: 'Server-Sent Events stream for account discovery progress' },
    auth: false,
  },
  {
    name: 'getLoginLogs',
    method: 'GET',
    path: '/login-logs?page=0&limit=10&search=&interval=',
    response: paginated({
      id: 1,
      session_id: 'token-uuid',
      username: 'guacadmin',
      login_time: '2026-05-18T10:00:00.000Z',
      logout_time: null,
      status: 'active',
      private_ip: '192.168.0.1',
    }),
    auth: false,
  },
  {
    name: 'getLoginLogsStats',
    method: 'GET',
    path: '/login-logs-stats?interval=1d',
    response: {
      status: 200,
      data: { total: 10, active: 2, failed: 1, blocked: 0 },
    },
    auth: false,
  },
  {
    name: 'getLoginLogsByInterval',
    method: 'GET',
    path: '/login-logs-by-interval?interval=1d&search=',
    response: { status: 200, data: [] },
    auth: false,
  },

  // Auth required (header: access_token)
  {
    name: 'logout',
    method: 'DELETE',
    path: '/logout',
    response: wrapGuac(null),
    code: 204,
  },
  {
    name: 'dashboard-kpi',
    method: 'GET',
    path: '/dashboard-kpi',
    response: {
      status: 200,
      data: { total_users: 5, total_connections: 12, total_active_connections: 2 },
    },
  },
  {
    name: 'pam-kpis',
    method: 'GET',
    path: '/pam-kpis?threshold_days=90',
    response: {
      status: 200,
      data: {
        threshold_days: 90,
        kpis: [
          {
            name: 'Total Privileged Accounts',
            description: 'tbPAM / Guacamole admin accounts (ADMINISTER permission)',
            data_type: 'Integer',
            formula: "COUNT(user_id WHERE system_permission='ADMINISTER')",
            value: 15,
          },
          {
            name: 'Approved Requests',
            description: 'Approved privileged requests',
            data_type: 'Integer',
            formula: "COUNT(request_id WHERE status='Approved')",
            value: 0,
          },
          {
            name: 'Denied Requests',
            description: 'Denied privileged requests',
            data_type: 'Integer',
            formula: "COUNT(request_id WHERE status='Denied')",
            value: 0,
          },
          {
            name: 'Session Recording Coverage',
            description: 'Recorded sessions percentage',
            data_type: 'Decimal(5,2)',
            formula: '(Recorded Sessions / Total Sessions) × 100',
            value: 51.31,
            meta: { total_sessions: 2177, recorded_sessions: 1117 },
          },
          {
            name: 'Dormant Privileged Accounts',
            description: 'Inactive tbPAM / Guacamole admin accounts',
            data_type: 'Integer',
            formula: 'COUNT(user_id WHERE last_login > threshold_days)',
            value: 4,
            meta: { threshold_days: 90 },
          },
        ],
      },
    },
  },
  {
    name: 'dashboard-cards',
    method: 'GET',
    path: '/dashboard-cards',
    response: {
      status: 200,
      data: {
        total_users: 5,
        top_users: [G.user],
        total_connections: 12,
        protocol_counts: { ssh: 8, rdp: 4 },
        total_active_sessions: 2,
        top_active_sessions: [G.activeConnection],
        total_history_sessions: 100,
        recent_history_sessions: [G.historyConnection],
        session_activity: [],
      },
    },
  },
  {
    name: 'login-logs-dashboard',
    method: 'GET',
    path: '/login-logs-dashboard',
    response: { status: 200, data: { latest_logs: [] } },
  },
  {
    name: 'activeConnections',
    method: 'GET',
    path: '/activeConnections?page=0&limit=10&search=',
    response: paginated({ ...G.activeConnection, connection_name: 'server-01' }),
  },
  {
    name: 'kill-connection',
    method: 'PATCH',
    path: '/kill-connection',
    body: { identifier: '5c3a8b2e-uuid' },
    response: wrapGuac(null),
  },
  {
    name: 'historyConnections',
    method: 'GET',
    path: '/historyConnections?page=0&limit=10&search=&interval=100d',
    response: paginated(G.historyConnection),
  },
  {
    name: 'history-connections-export',
    method: 'GET',
    path: '/history-connections-export?interval=1d&search=',
    response: { status: 200, data: [G.historyConnection] },
  },
  {
    name: 'tree',
    method: 'GET',
    path: '/tree?page=0&limit=1000&search=',
    response: {
      status: 200,
      data: { ...G.tree, childConnections: [G.connection], pagination: paginated(G.connection).pagination },
    },
  },
  {
    name: 'users',
    method: 'GET',
    path: '/users?page=0&limit=10&search=',
    response: paginated(G.user),
  },
  {
    name: 'createUser',
    method: 'POST',
    path: '/users',
    body: G.user,
    response: wrapGuac(G.user),
    code: 201,
  },
  {
    name: 'getUser',
    method: 'GET',
    path: '/users/:id',
    response: {
      status: 200,
      message: 'User details fetched successfully',
      data: {
        user_detail: G.user,
        user_permissions: G.permissions,
        user_user_groups: {},
        user_effective_connections: [{ connection_id: '1', connection_name: 'server-01' }],
      },
    },
  },
  {
    name: 'getUserPermissions',
    method: 'GET',
    path: '/users/:id/permissions',
    response: { status: 200, success: true, data: G.permissions },
  },
  {
    name: 'getUserEffectivePermissions',
    method: 'GET',
    path: '/users/:id/effective-permissions',
    response: { status: 200, success: true, data: G.permissions },
  },
  {
    name: 'updateUser',
    method: 'PUT',
    path: '/users/:id',
    body: G.user,
    response: wrapGuac(G.user),
  },
  {
    name: 'deleteUser',
    method: 'DELETE',
    path: '/users/:id',
    response: wrapGuac(null),
    code: 204,
  },
  {
    name: 'groups',
    method: 'GET',
    path: '/groups?page=0&limit=10&search=',
    response: paginated(G.group),
  },
  {
    name: 'createGroup',
    method: 'POST',
    path: '/groups',
    body: G.group,
    response: wrapGuac(G.group),
    code: 201,
  },
  {
    name: 'updateGroup',
    method: 'PUT',
    path: '/groups/:id',
    body: G.group,
    response: wrapGuac(G.group),
  },
  {
    name: 'groupPermission',
    method: 'PATCH',
    path: '/groups/permissions/:id',
    body: G.patchOp,
    response: wrapGuac(null),
  },
  {
    name: 'groupUserGroup',
    method: 'PATCH',
    path: '/groups/userGroups/:id',
    body: G.patchOp,
    response: wrapGuac(null),
  },
  {
    name: 'memberUsers',
    method: 'PATCH',
    path: '/groups/memberUsers/:id',
    body: G.patchOp,
    response: wrapGuac(null),
  },
  {
    name: 'memberUserGroups',
    method: 'PATCH',
    path: '/groups/memberUserGroups/:id',
    body: G.patchOp,
    response: wrapGuac(null),
  },
  {
    name: 'groupsDetail',
    method: 'GET',
    path: '/groups/:id',
    response: {
      status: 200,
      data: {
        group_detail: G.group,
        group_permission: G.permissions,
        group_user_groups: {},
        group_members: {},
        group_member_groups: {},
      },
    },
  },
  {
    name: 'deleteGroup',
    method: 'DELETE',
    path: '/groups/:id',
    response: wrapGuac(null),
    code: 204,
  },
  {
    name: 'connections',
    method: 'GET',
    path: '/connections?page=0&limit=10&search=',
    response: paginated(G.connection),
  },
  {
    name: 'createConnection',
    method: 'POST',
    path: '/connections',
    body: G.connection,
    response: { status: 201, data: G.connection, sharingProfile: G.sharingProfile },
    code: 201,
  },
  {
    name: 'updateConnection',
    method: 'PUT',
    path: '/connections/:id',
    body: G.connection,
    response: wrapGuac(G.connection),
  },
  {
    name: 'getConnection',
    method: 'GET',
    path: '/connections/:id',
    response: {
      status: 200,
      data: { connection: G.connection, parameters: { hostname: '10.0.0.10', port: '22' }, history: [] },
    },
  },
  {
    name: 'deleteConnection',
    method: 'DELETE',
    path: '/connections/:id',
    response: wrapGuac(null),
    code: 204,
  },
  {
    name: 'createConnectionGroup',
    method: 'POST',
    path: '/connnectionGroups',
    body: { name: 'DC-1', identifier: 'dc-1', parentIdentifier: 'ROOT', type: 'ORGANIZATIONAL' },
    response: wrapGuac({ identifier: 'dc-1', name: 'DC-1' }),
    code: 201,
  },
  {
    name: 'getConnectionVault',
    method: 'GET',
    path: '/connection/vault/:id?protocol=ssh',
    response: { status: 200, message: 'Vault generated successfully', success: true },
  },
  {
    name: 'assignConnectionToUser',
    method: 'PATCH',
    path: '/users/permission/:id',
    body: G.patchOp,
    response: wrapGuac(null),
  },
  {
    name: 'assignConnectionToGroup',
    method: 'PATCH',
    path: '/users/groups/:id',
    body: G.patchOp,
    response: wrapGuac(null),
  },
  {
    name: 'createSharingProfile',
    method: 'POST',
    path: '/sharing-profiles',
    body: G.sharingProfile,
    response: wrapGuac(G.sharingProfile),
    code: 201,
  },
  {
    name: 'getSharingProfiles',
    method: 'GET',
    path: '/sharing-profiles',
    response: wrapGuac([G.sharingProfile]),
  },
  {
    name: 'getSharingProfile',
    method: 'GET',
    path: '/sharing-profiles/:id',
    response: wrapGuac(G.sharingProfile),
  },
  {
    name: 'updateSharingProfile',
    method: 'PUT',
    path: '/sharing-profiles/:id',
    body: G.sharingProfile,
    response: wrapGuac(G.sharingProfile),
  },
  {
    name: 'deleteSharingProfile',
    method: 'DELETE',
    path: '/sharing-profiles/:id',
    response: wrapGuac(null),
    code: 204,
  },
  {
    name: 'get-connection-info',
    method: 'GET',
    path: '/get-connection-info?username=guacadmin&connectionId=1',
    response: { status: 200, success: true, data: { sessionId: 'uuid', connectionIdentifier: '1' } },
  },
  {
    name: 'generate-monitoring-key',
    method: 'POST',
    path: '/generate-monitoring-key',
    body: { sessionId: '5c3a8b2e-uuid' },
    response: { status: 200, success: true, data: { monitoringKey: 'key-value', expiresAt: '2026-05-18T11:00:00.000Z' } },
  },
  {
    name: 'getStoredMonitoringKey',
    method: 'GET',
    path: '/monitoring-key/:sessionId',
    response: { status: 200, success: true, data: { monitoringKey: 'key-value' } },
  },
  {
    name: 'cleanup-monitoring-keys',
    method: 'POST',
    path: '/cleanup-monitoring-keys',
    body: {},
    response: { status: 200, success: true, message: 'Expired keys cleaned up', deletedCount: 0 },
  },

  // Vault (HashiCorp — proxied)
  {
    name: 'vault get-dashboard-data',
    method: 'GET',
    path: '/vault/get-dashboard-data',
    response: { status: 200, data: { ha_status: {}, secret_engines: {}, auth_methods: {}, acl_policies: {} } },
  },
  {
    name: 'vault ha-status',
    method: 'GET',
    path: '/vault/ha-status',
    response: { status: 200, data: { ha_enabled: false } },
  },
  {
    name: 'vault health-status',
    method: 'GET',
    path: '/vault/health-status',
    response: { status: 200, data: { initialized: true, sealed: false, version: '1.15.0' } },
  },
  {
    name: 'vault secret-engine list',
    method: 'GET',
    path: '/vault/secret-engine',
    response: { status: 200, data: { 'secret/': { type: 'kv', description: '' } } },
  },
  {
    name: 'vault secret-engine create',
    method: 'POST',
    path: '/vault/secret-engine/:path',
    body: { type: 'kv', options: { version: '2' } },
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault secret-engine delete',
    method: 'DELETE',
    path: '/vault/secret-engine/:path',
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault authentication-method',
    method: 'GET',
    path: '/vault/authentication-method',
    response: { status: 200, data: {} },
  },
  {
    name: 'vault acl-policies list',
    method: 'GET',
    path: '/vault/acl-policies',
    response: { status: 200, data: { keys: ['default', 'root'] } },
  },
  {
    name: 'vault acl-policy get',
    method: 'GET',
    path: '/vault/acl-policies/:policyName',
    response: { status: 200, data: { policy: 'path \"*\" { capabilities = [\"read\"] }' } },
  },
  {
    name: 'vault acl-policy create',
    method: 'POST',
    path: '/vault/acl-policies/:policyName',
    body: { policy: 'path \"*\" { capabilities = [\"read\"] }' },
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault acl-policy delete',
    method: 'DELETE',
    path: '/vault/acl-policies/:policyName',
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault enable auth method',
    method: 'POST',
    path: '/vault/authentication-method/:path',
    body: { type: 'userpass' },
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault disable auth method',
    method: 'DELETE',
    path: '/vault/authentication-method/:path',
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault tune auth method',
    method: 'POST',
    path: '/vault/authentication-method/:path/tune',
    body: { default_lease_ttl: '768h' },
    response: { status: 204, data: null },
    code: 204,
  },
  {
    name: 'vault combined by path',
    method: 'GET',
    path: '/vault/combined/:secret/:path',
    response: { status: 200, data: { metadata: { keys: ['key1'] }, data: { data: { key1: 'value' } } } },
  },
  {
    name: 'vault combined by secret path',
    method: 'GET',
    path: '/vault/combined/:secret/:path/:secretPath',
    response: { status: 200, data: { metadata: {}, data: { data: {} } } },
  },
  {
    name: 'vault list secrets root',
    method: 'GET',
    path: '/vault/:secret',
    response: { status: 200, data: { keys: ['folder/'] } },
  },
  {
    name: 'vault list secrets by path',
    method: 'GET',
    path: '/vault/:secret/:path',
    response: { status: 200, data: { keys: ['my-secret'] } },
  },
  {
    name: 'vault get secret metadata',
    method: 'GET',
    path: '/vault/:secret/:path/:secretPath',
    response: { status: 200, data: { current_version: 1, created_time: '2026-05-18T10:00:00.000Z' } },
  },
  {
    name: 'vault create secret',
    method: 'POST',
    path: '/vault/:secret/:path',
    body: { data: { username: 'admin', password: 'secret' } },
    response: { status: 200, data: { version: 1 } },
  },
  {
    name: 'vault delete secret metadata',
    method: 'DELETE',
    path: '/vault/:secret/:path',
    response: { status: 204, data: null },
    code: 204,
  },

  // Syslog & command monitoring
  {
    name: 'configureSyslog',
    method: 'POST',
    path: '/syslog/configure',
    body: { syslogName: 'pam-syslog', protocol: 'udp', host: '192.168.0.1', port: 514, format: 'RFC5424' },
    response: { status: 200, success: true, message: 'Syslog configured successfully' },
  },
  {
    name: 'getSyslogConfiguration',
    method: 'GET',
    path: '/syslog/configuration',
    response: { status: 200, success: true, data: { syslogName: 'pam-syslog', protocol: 'udp', host: '192.168.0.1', port: 514 } },
  },
  {
    name: 'getCommandMonitoringData',
    method: 'GET',
    path: '/command-monitoring/get-data?connection_id=1&page=0&limit=10&search=',
    response: paginated({ command: 'ls -la', timestamp: '2026-05-18T10:00:00.000Z', connection_id: '1' }),
  },
  {
    name: 'command-acl-dashboard-data',
    method: 'GET',
    path: '/command-acl-dashboard-data',
    response: { status: 200, data: { total_policies: 5, total_groups: 3, blocked_commands: 12 } },
  },
  {
    name: 'getCommandGroups',
    method: 'GET',
    path: '/command-groups?page=0&limit=10&search=',
    response: paginated({ id: 1, name: 'dangerous', commands: ['rm -rf'] }),
  },
  {
    name: 'getCommandGroup',
    method: 'GET',
    path: '/command-groups/:id',
    response: { status: 200, data: { id: 1, name: 'dangerous', commands: ['rm -rf'] } },
  },
  {
    name: 'createCommandGroup',
    method: 'POST',
    path: '/command-groups',
    body: { name: 'dangerous', commands: ['rm -rf', 'shutdown'] },
    response: { status: 201, success: true, data: { id: 1, name: 'dangerous' } },
    code: 201,
  },
  {
    name: 'updateCommandGroup',
    method: 'PUT',
    path: '/command-groups/:id',
    body: { name: 'dangerous', commands: ['rm -rf'] },
    response: { status: 200, success: true, data: { id: 1, name: 'dangerous' } },
  },
  {
    name: 'deleteCommandGroup',
    method: 'DELETE',
    path: '/command-groups/:id',
    response: { status: 200, success: true, message: 'Command group deleted' },
  },
  {
    name: 'getCommandAclPolicies',
    method: 'GET',
    path: '/acl-policies?page=0&limit=10&search=',
    response: paginated({ id: 1, policy_name: 'default', devices: ['1'], command_groups: [1] }),
  },
  {
    name: 'getCommandAclPolicy',
    method: 'GET',
    path: '/acl-policies/:id',
    response: { status: 200, data: { id: 1, policy_name: 'default' } },
  },
  {
    name: 'createCommandAclPolicy',
    method: 'POST',
    path: '/acl-policies',
    body: { policy_name: 'finance-ssh', devices: ['1'], command_groups: [1], action: 'block' },
    response: { status: 201, success: true, data: { id: 1, policy_name: 'finance-ssh' } },
    code: 201,
  },
  {
    name: 'updateCommandAclPolicy',
    method: 'PUT',
    path: '/acl-policies/:id',
    body: { policy_name: 'finance-ssh', devices: ['1'], command_groups: [1] },
    response: { status: 200, success: true, data: { id: 1 } },
  },
  {
    name: 'deleteCommandAclPolicy',
    method: 'DELETE',
    path: '/acl-policies/:id',
    response: { status: 200, success: true, message: 'Policy deleted' },
  },
  {
    name: 'syncCommandLogs',
    method: 'POST',
    path: '/command-logs/sync',
    body: {},
    response: { status: 200, success: true, message: 'Command logs synced', synced: 10 },
  },
  {
    name: 'getCommandLogs',
    method: 'GET',
    path: '/command-logs?page=0&limit=10&type=&username=&asset_ip=&search=&interval=1d',
    response: paginated({
      id: 1,
      username: 'guacadmin',
      command: 'ls',
      asset_ip: '10.0.0.10',
      type: 'allowed',
      created_at: '2026-05-18T10:00:00.000Z',
    }),
  },
  {
    name: 'getThreatLogs',
    method: 'GET',
    path: '/threat/logs?page=0&limit=10&search=&interval=1d',
    response: paginated({ id: 1, ip: '1.2.3.4', reputation: 'malicious', event: 'blocked_login' }),
  },
  {
    name: 'exportThreatLogs',
    method: 'GET',
    path: '/threat/logs/export?interval=1d',
    response: { status: 200, data: [] },
  },
  {
    name: 'getSftpFileLogs',
    method: 'GET',
    path: '/sftp-file-logs?page=0&limit=10&search=&interval=1d&transfer_type=&status=',
    response: paginated({
      id: 1,
      username: 'guacadmin',
      filename: 'report.pdf',
      transfer_type: 'upload',
      status: 'success',
      created_at: '2026-05-18T10:00:00.000Z',
    }),
  },
  {
    name: 'getSftpFileLogStats',
    method: 'GET',
    path: '/sftp-file-logs/stats?interval=1d',
    response: { status: 200, data: { total: 50, uploads: 30, downloads: 20 } },
  },
  {
    name: 'auth-mode-switching POST',
    method: 'POST',
    path: '/auth-mode-switching',
    body: { auth_mode: 'ldap', connection_ids: ['1'], username: 'svc', password: 'secret' },
    response: { status: 200, success: true, message: 'Auth mode updated' },
  },
  {
    name: 'auth-mode-switching GET',
    method: 'GET',
    path: '/auth-mode-switching?page=0&limit=10&search=',
    response: paginated({ id: 1, auth_mode: 'ldap', updated_at: '2026-05-18T10:00:00.000Z' }),
  },
  {
    name: 'command-monitoring-export',
    method: 'GET',
    path: '/command-monitoring-export?interval=1d&type=&search=',
    response: { status: 200, data: [] },
  },
  {
    name: 'sftp-export',
    method: 'GET',
    path: '/sftp-export?interval=1d&search=&status=',
    response: { status: 200, data: [] },
  },

  // Notifications
  {
    name: 'notifications email-setup',
    method: 'POST',
    path: '/notifications/email-setup',
    body: {
      smtp_provider: 'gmail',
      host: 'smtp.gmail.com',
      port: 587,
      username: 'admin@example.com',
      password: 'app-password',
      from_address: 'admin@example.com',
    },
    response: { status: 200, success: true, data: { message: 'Email provider configured' } },
  },
  {
    name: 'notifications sms-setup',
    method: 'POST',
    path: '/notifications/sms-setup',
    body: {
      credentials: { account_sid: 'ACxxx', auth_token: 'token' },
      sender_id: '+1234567890',
    },
    response: { status: 200, success: true, data: { message: 'SMS provider configured' } },
  },
  {
    name: 'notifications settings',
    method: 'GET',
    path: '/notifications/settings',
    response: {
      status: 200,
      success: true,
      data: [{ provider_type: 'email', config: { host: 'smtp.gmail.com' }, updated_at: '2026-05-18T10:00:00.000Z' }],
    },
  },
  {
    name: 'notifications events',
    method: 'GET',
    path: '/notifications/events/:event_type?page=0&limit=20',
    response: paginated({
      id: 1,
      event_type: 'breach_attempt',
      message: 'Failed login',
      created_at: '2026-05-18T10:00:00.000Z',
    }),
  },
  {
    name: 'notifications create rule',
    method: 'POST',
    path: '/notifications/rules',
    body: {
      rule_name: 'Vault Failure Alert',
      event_type: 'vault_failure',
      channels: ['email'],
      recipients: { email: ['admin@example.com'] },
      enabled: true,
    },
    response: { status: 201, success: true, data: { id: 1, rule_name: 'Vault Failure Alert' } },
    code: 201,
  },
  {
    name: 'notifications get rules',
    method: 'GET',
    path: '/notifications/rules?page=0&limit=50&event_type=',
    response: { status: 200, success: true, data: [], pagination: paginated({}).pagination },
  },
  {
    name: 'notifications update rule',
    method: 'PUT',
    path: '/notifications/rules/:id',
    body: { enabled: false },
    response: { status: 200, success: true, data: { id: 1, enabled: false } },
  },
  {
    name: 'notifications delete rule',
    method: 'DELETE',
    path: '/notifications/rules/:id',
    response: { status: 200, success: true, message: 'Rule deleted successfully' },
  },
  {
    name: 'notifications test',
    method: 'POST',
    path: '/notifications/test',
    body: { channel: 'email', to: 'admin@example.com', event_type: 'test', message: 'Test message' },
    response: { success: true, data: { message: 'Email sent' } },
  },

  // IP reputation
  {
    name: 'getIpReputations',
    method: 'GET',
    path: '/ip-reputation?page=0&limit=10&search=&reputation=&source=',
    response: paginated({ id: 1, ip: '1.2.3.4', reputation: 'malicious', source: 'manual' }),
  },
  {
    name: 'createIpReputation',
    method: 'POST',
    path: '/ip-reputation',
    body: { ip: '1.2.3.4', reputation: 'malicious', source: 'manual', notes: 'Known bad actor' },
    response: { status: 201, success: true, data: { id: 1, ip: '1.2.3.4', reputation: 'malicious' } },
    code: 201,
  },
  {
    name: 'getIpReputation',
    method: 'GET',
    path: '/ip-reputation/:id',
    response: { status: 200, success: true, data: { id: 1, ip: '1.2.3.4', reputation: 'malicious' } },
  },
  {
    name: 'updateIpReputation',
    method: 'PUT',
    path: '/ip-reputation/:id',
    body: { reputation: 'trusted' },
    response: { status: 200, success: true, data: { id: 1, reputation: 'trusted' } },
  },
  {
    name: 'deleteIpReputation',
    method: 'DELETE',
    path: '/ip-reputation/:id',
    response: { status: 200, success: true, message: 'IP reputation entry deleted' },
  },

  // Account discovery
  {
    name: 'runAccountDiscovery',
    method: 'POST',
    path: '/account-discovery/run',
    body: { request_type: 'account_discovery', asset_name: 'server-01' },
    response: {
      success: true,
      message: 'Account discovery completed',
      data: {
        resolved_hosts: ['10.0.0.10'],
        hostsProcessed: 1,
        accountsStored: 3,
        accounts: [{ id: 1, host_ip: '10.0.0.10', username: 'root' }],
      },
    },
  },
  {
    name: 'getDiscoveredAccounts',
    method: 'GET',
    path: '/account-discovery/accounts?page=0&limit=10&search=',
    response: paginated({
      id: 1,
      host_ip: '10.0.0.10',
      username: 'root',
      discovery_run_id: 'uuid',
      discovered_at: '2026-05-18T10:00:00.000Z',
    }),
  },

  // Reports
  {
    name: 'generateReport',
    method: 'POST',
    path: '/reports/generate',
    body: {
      type: 'session_logs',
      format: 'pdf',
      dateRange: { start: '2026-05-01', end: '2026-05-18' },
      emailDistribution: ['admin@example.com'],
    },
    response: { status: 200, success: true, data: { reportId: 1, status: 'queued' } },
  },
  {
    name: 'getReportHistory',
    method: 'GET',
    path: '/reports/history?page=0&limit=20&search=&trigger=',
    response: paginated({ id: 1, type: 'session_logs', format: 'pdf', status: 'completed' }),
  },
  {
    name: 'getReportStats',
    method: 'GET',
    path: '/reports/stats',
    response: { status: 200, data: { total_reports: 10, completed: 8, failed: 1, pending: 1 } },
  },
  {
    name: 'getReportSchedules',
    method: 'GET',
    path: '/reports/schedules?page=0&limit=50',
    response: paginated({ id: 1, cron: '0 0 * * *', type: 'session_logs', enabled: true }),
  },
  {
    name: 'createReportSchedule',
    method: 'POST',
    path: '/reports/schedules',
    body: { cron: '0 0 * * *', type: 'session_logs', format: 'pdf', enabled: true },
    response: { status: 201, success: true, data: { id: 1 } },
    code: 201,
  },
  {
    name: 'updateReportSchedule',
    method: 'PUT',
    path: '/reports/schedules/:id',
    body: { enabled: false },
    response: { status: 200, success: true, data: { id: 1, enabled: false } },
  },
  {
    name: 'deleteReportSchedule',
    method: 'DELETE',
    path: '/reports/schedules/:id',
    response: { status: 200, success: true, message: 'Schedule deleted' },
  },
  {
    name: 'toggleReportScheduleStatus',
    method: 'PATCH',
    path: '/reports/schedules/:id/toggle',
    body: {},
    response: { status: 200, success: true, data: { id: 1, enabled: false } },
  },

  // Jira
  {
    name: 'verifyJiraTicket',
    method: 'GET',
    path: '/jira/verify/:issueKey',
    response: { status: 200, success: true, data: { issueKey: 'PAM-123', valid: true, summary: 'Access request' } },
  },

  // ITSM
  {
    name: 'itsm createTicket',
    method: 'POST',
    path: '/itsm/tickets',
    body: {
      username: 'guacadmin',
      asset_name: 'server-01',
      asset_ip: '10.0.0.10',
      start_time: '2026-05-18T10:00:00.000Z',
      end_time: '2026-05-18T12:00:00.000Z',
    },
    response: {
      status: 201,
      success: true,
      data: {
        id: 1,
        username: 'guacadmin',
        asset_name: 'server-01',
        asset_ip: '10.0.0.10',
        start_time: '2026-05-18T10:00:00.000Z',
        end_time: '2026-05-18T12:00:00.000Z',
      },
    },
    code: 201,
  },
  {
    name: 'itsm getTickets',
    method: 'GET',
    path: '/itsm/tickets?page=0&limit=10',
    response: {
      status: 200,
      success: true,
      data: [
        {
          id: 1,
          username: 'guacadmin',
          asset_name: 'server-01',
          permission_status: 'granted',
          connection_id: '1',
        },
      ],
      pagination: { total: 1, page: 0, limit: 10 },
    },
  },
  {
    name: 'itsm getTicket',
    method: 'GET',
    path: '/itsm/tickets/:id',
    response: { status: 200, success: true, data: { id: 1, username: 'guacadmin', permission_status: 'granted' } },
  },
  {
    name: 'itsm cancelTicket',
    method: 'DELETE',
    path: '/itsm/tickets/:id',
    response: { status: 200, success: true, message: 'Ticket cancelled and access revoked if it was active' },
  },

  // Script manager
  {
    name: 'createScript',
    method: 'POST',
    path: '/script/create',
    body: { name: 'health-check', script_type: 'bash', content: '#!/bin/bash\necho ok', description: 'Health check' },
    response: { status: 201, success: true, data: { id: 1, name: 'health-check' } },
    code: 201,
  },
  {
    name: 'updateScript',
    method: 'PUT',
    path: '/script/update/:scriptId',
    body: { name: 'health-check', content: '#!/bin/bash\necho ok' },
    response: { status: 200, success: true, data: { id: 1, name: 'health-check' } },
  },
  {
    name: 'scriptExecution',
    method: 'POST',
    path: '/script/run/:id',
    body: { connection_ids: ['1'], parameters: {} },
    response: { status: 200, success: true, data: { execution_id: 'uuid', status: 'running' } },
  },
  {
    name: 'scriptDelete',
    method: 'DELETE',
    path: '/script/delete/:id',
    response: { status: 200, success: true, message: 'Script deleted' },
  },
  {
    name: 'getScript',
    method: 'GET',
    path: '/script?page=0&limit=10&search=',
    response: paginated({ id: 1, name: 'health-check', script_type: 'bash' }),
  },
  {
    name: 'scriptDashboard',
    method: 'GET',
    path: '/script/dashboard',
    response: { status: 200, data: { total_scripts: 5, total_executions: 20, success_rate: 95 } },
  },
];

function escapeCsvField(value) {
  if (value == null || value === '') return '';
  const str = typeof value === 'string' ? value : JSON.stringify(value, null, 4);
  return `"${str.replace(/"/g, '""')}"`;
}

function formatRequestBody(body) {
  if (!body) return '';
  return JSON.stringify(body, null, 2);
}

const lines = [
  'API Name,Method,URL,Request Body (raw),Sample Response Status,Sample Response Code,Sample Response Body',
];

for (const ep of endpoints) {
  const url = `${BASE}${ep.path}`;
  const reqBody = formatRequestBody(ep.body);
  const code = ep.code ?? (typeof ep.response === 'string' ? 200 : ep.response?.status ?? 200);
  const statusText = code >= 200 && code < 300 ? 'ok' : 'error';
  const respBody =
    typeof ep.response === 'string' ? ep.response : JSON.stringify(ep.response, null, 4);

  const authNote = ep.auth === false ? '' : ep.auth === undefined ? ' (Header: access_token)' : '';

  lines.push(
    [
      escapeCsvField(`${ep.name}${authNote}`),
      ep.method,
      ` ${url}`,
      escapeCsvField(reqBody),
      statusText,
      String(code),
      escapeCsvField(respBody),
    ].join(',')
  );
}

for (const out of OUT_FILES) {
  fs.writeFileSync(out, lines.join('\n'), 'utf8');
  console.log(`Wrote ${endpoints.length} APIs to ${out}`);
}
