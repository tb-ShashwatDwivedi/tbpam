/**
 * Administer is a superuser grant: it implies every page.
 *
 * The seeded catalog ships the admin permission under more than one key
 * `tbpam.administer` is the superuser grant for navigation.
 */
export const ADMINISTER_KEYS = [
  'tbpam.administer',
  'tbpam.administer.administer',
  'tbpam.administer.administrator',
];

/**
 * Workbench request pages are end-user/requestor flows and must NOT be
 * implicitly granted by tbpam.administer alone; they require their explicit
 * tbpam.*.read permission.
 */
export const WORKBENCH_REQUEST_ROUTES = new Set([
  '/pam/request-access',
  '/pam/asset-requests/my-requests',
  '/pam/command-request',
  '/pam/command-asset-requests',
]);

/** Audit pages are also granted by the AUDIT system permission. */
export const AUDIT_KEYS = ['tbpam.super.audit'];

/** Pages that the AUDIT system permission opens on its own. */
export const AUDIT_ROUTE_PERMISSIONS = new Set([
  '/pam/audit/active-connection',
  '/pam/audit/history-connection',
  '/pam/audit/logs',
  '/pam/command-monitoring',
  '/pam/sftp-file-transfer-audit-logs',
  '/pam/activity/logs',
  '/pam/session-list',
  '/pam/audit-command',
  '/pam/file-transfer',
  '/pam/login-logs',
  '/pam/operation-logs',
  '/pam/password-update-logs',
]);

/** Page gate is the matching tbpam.*.read (or the one action that opens that page). */
export const ROUTE_PERMISSIONS = {
  '/pam': 'tbpam.dashboard.read',
  '/pam/users': 'tbpam.users.read',
  '/pam/permissions': 'tbpam.permission.read',
  '/pam/roles': 'tbpam.role.read',
  '/pam/profile': 'tbpam.profile.read',
  '/pam/groups': 'tbpam.user_groups.read',
  '/pam/assets': 'tbpam.assets.read',
  '/pam/accounts': 'tbpam.accounts.read',
  '/pam/assets-permissions': 'tbpam.asset_permissions.read',
  '/pam/asset-settings': 'tbpam.asset_settings.read',
  '/pam/workbench/assets': 'tbpam.workbench_assets.read',
  '/pam/workbench/workflow-policies': 'tbpam.workflow_policies.read',
  '/pam/asset-requests/all': 'tbpam.asset_requests.read_all',
  '/pam/discover/accounts': 'tbpam.account_discovery.read',
  '/pam/discovery': 'tbpam.account_discovery.read',
  '/pam/vault/dashboard': 'tbpam.vault_dashboard.read',
  '/pam/vault/secret-engine': 'tbpam.secret_engines.read',
  '/pam/access': 'tbpam.vault_authentication.read',
  '/pam/acl-policies': 'tbpam.vault_acl_policies.read',
  '/pam/view/acl-policies/:policyName': 'tbpam.vault_acl_policies.read',
  '/pam/acl-policies/:policyName/edit': 'tbpam.vault_acl_policies.update',
  '/pam/command-acl': 'tbpam.command_acl.read',
  '/pam/command-request-logs': 'tbpam.command_request_logs.read',
  '/pam/audit/active-connection': 'tbpam.active_connections.read',
  '/pam/audit/history-connection': 'tbpam.history_connections.read',
  '/pam/ip-reputation': 'tbpam.ip_reputation.read',
  '/pam/audit/logs': 'tbpam.audit_logs.read',
  '/pam/command-monitoring': 'tbpam.command_monitoring.read',
  '/pam/sftp-file-transfer-audit-logs': 'tbpam.file_transfer_logs.read',
  '/pam/file-transfer': 'tbpam.file_transfer_logs.read',
  '/pam/activity/logs': 'tbpam.user_activity.read',
  '/pam/script-manager': 'tbpam.script_manager.read',
  '/pam/reports': 'tbpam.reports.read',
  '/pam/scanner/scanners': 'tbpam.scanner_integration.read',
  '/pam/scanner-integration': 'tbpam.scanner_integration.read',
  '/pam/scanner/file-review': 'tbpam.file_review.read',
  '/pam/scanner/file-activity': 'tbpam.file_activity_log.read',
  '/pam/direct-access/linux': 'tbpam.direct_access_linux.read',
  '/pam/direct-access/events': 'tbpam.direct_access_linux.read',
  '/pam/direct-access/targets': 'tbpam.direct_access_linux.read',
  '/pam/direct-access/windows': 'tbpam.direct_access_windows.read',
  '/pam/syslog': 'tbpam.syslog_configuration.read',
  '/pam/email': 'tbpam.email.read',
  '/pam/domain': 'tbpam.domain.read',
  '/pam/domain/': 'tbpam.domain.read',
  '/pam/anomalies/overview': 'tbpam.anomalies_overview.read',
  '/pam/anomalies/triage': 'tbpam.anomaly_triage.read',
  '/pam/anomalies/triage/:id': 'tbpam.anomaly_detail.read',
  '/pam/anomalies/sessions': 'tbpam.anomaly_sessions.read',
  '/pam/anomalies/privileged-users': 'tbpam.privileged_users.read',
  '/pam/anomalies/configuration': 'tbpam.anomaly_configuration.read',
  '/pam/request-access': 'tbpam.request_access.read',
  '/pam/asset-requests/my-requests': 'tbpam.my_asset_requests.read',
  '/pam/command-request': 'tbpam.command_request.read',
  '/pam/command-asset-requests': 'tbpam.command_asset_requests.read',
  '/pam/session-list': 'tbpam.session_audit.read',
  '/pam/audit-command': 'tbpam.session_audit.read',
  '/pam/login-logs': 'tbpam.login_logs.read',
  '/pam/operation-logs': 'tbpam.operation_logs.read',
  '/pam/password-update-logs': 'tbpam.password_update_logs.read',
  '/pam/unauthorized': null,
};

/**
 * Only tbPAM-owned keys are kept.
 *
 * The identity service grants its own baseline permissions (e.g.
 * `cybersio.role.read`) to every user. Those cannot be revoked from tbPAM,
 * so they must not gate a tbPAM page — every page needs a `tbpam.*` key that
 * an administrator grants through the Roles screen.
 */
const KEEP_PERMISSION = /^tbpam\./;

export const extractTbpamPermissions = (body) => {
  const list = body?.data?.effectivePermissions;
  if (!Array.isArray(list)) return [];
  return list.filter((permission) => typeof permission === 'string' && KEEP_PERMISSION.test(permission));
};

const permissionSet = (permissions) => new Set(
  (Array.isArray(permissions) ? permissions : []).filter((permission) => typeof permission === 'string'),
);

/** Legacy plural IAM keys (`tbpam.roles.read`) still unlock the matching route. */
const pamKeyVariants = (key) => {
  const raw = String(key || '');
  const keys = [raw];
  const m = /^tbpam\.([^.]+)\.([^.]+)$/.exec(raw);
  if (!m) return keys;
  const [, res, act] = m;
  if (res.endsWith('s') && res.length > 2) keys.push(`tbpam.${res.slice(0, -1)}.${act}`);
  else if (!res.endsWith('s')) keys.push(`tbpam.${res}s.${act}`);
  return keys;
};

export const hasRequiredPermission = (permissions, required, { allowAdminister = true } = {}) => {
  if (required == null) return true;
  const have = permissionSet(permissions);
  // administer is a superuser grant â€” it implies every page except explicit-only workbench request routes.
  if (allowAdminister && ADMINISTER_KEYS.some((key) => have.has(key))) return true;
  const needed = Array.isArray(required) ? required : [required];
  return needed.some((permission) => pamKeyVariants(permission).some((variant) => have.has(variant)));
};

export const canAccessRoute = (path, permissions) => {
  if (!Object.prototype.hasOwnProperty.call(ROUTE_PERMISSIONS, path)) return false;
  const required = ROUTE_PERMISSIONS[path];
  const needed = AUDIT_ROUTE_PERMISSIONS.has(path)
    ? [required, ...AUDIT_KEYS]
    : required;
  return hasRequiredPermission(permissions, needed, {
    allowAdminister: !WORKBENCH_REQUEST_ROUTES.has(path),
  });
};

export const filterNavItems = (items, permissions) => {
  const out = [];
  for (const item of items || []) {
    const children = Array.isArray(item.childList)
      ? filterNavItems(item.childList, permissions)
      : null;
    if (children?.length) {
      out.push({ ...item, childList: children });
      continue;
    }
    if (!item.childList && item.href && canAccessRoute(item.href, permissions)) {
      out.push(item);
    }
  }
  return out;
};

const collectHrefs = (items, seen = new Set()) => {
  for (const item of items || []) {
    if (item.href) seen.add(item.href);
    if (item.childList) collectHrefs(item.childList, seen);
  }
  return seen;
};

/** Workbench entries already present under Discovery are not repeated. */
export const filterNavigationTree = (permissions, main, workbench) => {
  const filtered = filterNavItems(main, permissions);
  const seen = collectHrefs(filtered);
  const extra = filterNavItems(workbench, permissions).filter((item) => !seen.has(item.href));
  return [...filtered, ...extra];
};

export const firstAllowedHref = (items) => {
  for (const item of items || []) {
    if (item.href && !item.childList) return item.href;
    if (item.childList) {
      const href = firstAllowedHref(item.childList);
      if (href) return href;
    }
  }
  return '/pam/unauthorized';
};

export const assertNavPermissionFilter = () => {
  const sample = ['tbpam.dashboard.read', 'tbpam.users.read', 'tbpam.request_access.read'];
  const main = [
    { name: 'Dashboard', href: '/pam' },
    {
      name: 'User Management',
      childList: [
        { name: 'Users', href: '/pam/users' },
        { name: 'Groups', href: '/pam/groups' },
      ],
    },
    { name: 'Reports', href: '/pam/reports' },
    {
      name: 'Discovery',
      childList: [{ name: 'Assets Connections', href: '/pam/workbench/assets' }],
    },
  ];
  const workbench = [
    { name: 'Asset Connections', href: '/pam/workbench/assets' },
    { name: 'Request Access', href: '/pam/request-access' },
  ];
  const filtered = filterNavigationTree(sample, main, workbench);
  if (filtered.map((item) => item.name).join() !== 'Dashboard,User Management,Request Access') {
    throw new Error(`unexpected nav: ${filtered.map((item) => item.name).join()}`);
  }
  if (filtered[1].childList.length !== 1 || filtered[1].childList[0].href !== '/pam/users') {
    throw new Error('groups should be hidden');
  }
  const withAssets = filterNavigationTree(['tbpam.workbench_assets.read'], main, workbench);
  if (withAssets.some((item) => item.name === 'Asset Connections')) {
    throw new Error('workbench duplicate should stay under Discovery');
  }
  if (firstAllowedHref([]) !== '/pam/unauthorized') throw new Error('empty redirect');
  if (!canAccessRoute('/pam/unauthorized', [])) throw new Error('unauthorized is open');

  /* administer is a superuser grant — every page opens. */
  for (const key of ADMINISTER_KEYS) {
    if (!canAccessRoute('/pam', [key])) throw new Error(`${key} should grant the dashboard`);
    if (!canAccessRoute('/pam/users', [key])) throw new Error(`${key} should grant user management`);
    if (!canAccessRoute('/pam/roles', [key])) throw new Error(`${key} should grant roles`);
    if (!canAccessRoute('/pam/permissions', [key])) throw new Error(`${key} should grant permissions`);
    if (!canAccessRoute('/pam/profile', [key])) throw new Error(`${key} should grant profiles`);
    if (!canAccessRoute('/pam/audit/logs', [key])) throw new Error(`${key} should grant audit logs`);
  }
  /* administer alone must NOT open or show the 4 workbench request modules. */
  for (const reqRoute of WORKBENCH_REQUEST_ROUTES) {
    if (canAccessRoute(reqRoute, [ADMINISTER_KEYS[0]])) {
      throw new Error(`administer alone should not grant ${reqRoute}`);
    }
  }
  if (!canAccessRoute('/pam/request-access', [ADMINISTER_KEYS[0], 'tbpam.request_access.read'])) {
    throw new Error('explicit request_access.read with administer should grant /pam/request-access');
  }
  const administered = filterNavigationTree([ADMINISTER_KEYS[0]], main, workbench);
  if (administered.some((item) => item.name === 'Request Access')) {
    throw new Error('administer alone should not see Request Access in navigation');
  }
  const administeredNames = administered.map((item) => item.name);
  for (const item of main) {
    if (!administeredNames.includes(item.name)) {
      throw new Error(`administer should see ${item.name}`);
    }
  }
  const userManagement = administered.find((item) => item.name === 'User Management');
  if (!userManagement || userManagement.childList.length !== 2) {
    throw new Error('administer should see every user management page');
  }

  /* audit opens the audit pages only. */
  for (const key of AUDIT_KEYS) {
    if (!canAccessRoute('/pam/audit/logs', [key])) throw new Error(`${key} should grant audit logs`);
    if (canAccessRoute('/pam/users', [key])) throw new Error(`${key} should not grant user management`);
    if (canAccessRoute('/pam', [key])) throw new Error(`${key} should not grant the dashboard`);
  }

  /* an ordinary read grant still does not open an admin page. */
  if (canAccessRoute('/pam/users', ['tbpam.dashboard.read'])) {
    throw new Error('a read grant should not open user management');
  }
  const extracted = extractTbpamPermissions({
    data: { effectivePermissions: ['cybersio.user.read', 'tbpam.dashboard.read', 'cybersio.role.read', 1] },
  });
  if (extracted.join() !== 'tbpam.dashboard.read') throw new Error('extract filter');

  /* The management pages are gated by tbPAM keys, not by the identity
     service's baseline grants. */
  if (!canAccessRoute('/pam/roles', ['tbpam.role.read'])) throw new Error('roles should need tbpam.role.read');
  if (!canAccessRoute('/pam/permissions', ['tbpam.permission.read'])) {
    throw new Error('permissions should need tbpam.permission.read');
  }
  if (!canAccessRoute('/pam/profile', ['tbpam.profile.read'])) {
    throw new Error('profile should need tbpam.profile.read');
  }
  for (const baseline of ['cybersio.role.read', 'cybersio.permission.read', 'cybersio.profile.read']) {
    if (canAccessRoute('/pam/roles', [baseline]) || canAccessRoute('/pam/permissions', [baseline])
      || canAccessRoute('/pam/profile', [baseline])) {
      throw new Error(`${baseline} must not open a tbPAM management page`);
    }
  }
};
