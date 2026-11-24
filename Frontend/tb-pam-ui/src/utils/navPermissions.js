/** Page gate is the matching tbpam.*.read (or the one action that opens that page). */
export const ROUTE_PERMISSIONS = {
  '/pam': 'tbpam.dashboard.read',
  '/pam/users': 'tbpam.users.read',
  '/pam/permissions': 'cybersio.permission.read',
  '/pam/roles': 'cybersio.role.read',
  '/pam/profile': 'cybersio.profile.read',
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

const KEEP_PERMISSION = /^(tbpam\.|cybersio\.(permission|role|profile)\.)/;

export const extractTbpamPermissions = (body) => {
  const list = body?.data?.effectivePermissions;
  if (!Array.isArray(list)) return [];
  return list.filter((permission) => typeof permission === 'string' && KEEP_PERMISSION.test(permission));
};

const permissionSet = (permissions) => new Set(
  (Array.isArray(permissions) ? permissions : []).filter((permission) => typeof permission === 'string'),
);

export const hasRequiredPermission = (permissions, required) => {
  if (required == null) return true;
  const needed = Array.isArray(required) ? required : [required];
  const have = permissionSet(permissions);
  return needed.some((permission) => have.has(permission));
};

export const canAccessRoute = (path, permissions) => {
  if (!Object.prototype.hasOwnProperty.call(ROUTE_PERMISSIONS, path)) return false;
  return hasRequiredPermission(permissions, ROUTE_PERMISSIONS[path]);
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
  if (canAccessRoute('/pam', ['tbpam.system.administer'])) throw new Error('administer is not a page grant');
  const extracted = extractTbpamPermissions({
    data: { effectivePermissions: ['cybersio.user.read', 'tbpam.dashboard.read', 'cybersio.role.read', 1] },
  });
  if (extracted.join() !== 'tbpam.dashboard.read,cybersio.role.read') throw new Error('extract filter');
};
