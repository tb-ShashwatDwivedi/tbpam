export const SYSTEM_PERMISSIONS = {
  ADMINISTER: 'ADMINISTER',
  AUDIT: 'AUDIT',
};

export const buildSystemPermissionPatch = (original = [], current = []) => {
  const payload = [];
  const orig = Array.isArray(original) ? original : [];
  const next = Array.isArray(current) ? current : [];

  orig.forEach((perm) => {
    if (!next.includes(perm)) {
      payload.push({ op: 'remove', path: '/systemPermissions', value: perm });
    }
  });
  next.forEach((perm) => {
    if (!orig.includes(perm)) {
      payload.push({ op: 'add', path: '/systemPermissions', value: perm });
    }
  });

  return payload;
};

/**
 * Role spellings that mean "administrator" / "auditor".
 *
 * GET /users returns the role as a display label (`Administrator` / `Auditor`)
 * while the PATCH payload uses the raw system permission codes
 * (`ADMINISTER` / `AUDIT`). Both spellings are accepted here.
 */
const ADMIN_ROLE_TOKENS = ['administrator', 'admin', 'administer'];
const AUDIT_ROLE_TOKENS = ['auditor', 'audit'];

/** Map the GET /users role field to permission values used on PATCH. */
export const roleFieldToSystemPermissions = (role) => {
  const normalized = String(role || 'USER').trim().toLowerCase();
  const perms = [];
  if (ADMIN_ROLE_TOKENS.includes(normalized)) perms.push(SYSTEM_PERMISSIONS.ADMINISTER);
  if (AUDIT_ROLE_TOKENS.includes(normalized)) perms.push(SYSTEM_PERMISSIONS.AUDIT);
  return perms;
};

export const getUserRoleLabel = (roleOrPermissions) => {
  if (Array.isArray(roleOrPermissions)) {
    const labels = [];
    if (roleOrPermissions.includes(SYSTEM_PERMISSIONS.ADMINISTER)) {
      labels.push('Administrator');
    }
    if (roleOrPermissions.includes(SYSTEM_PERMISSIONS.AUDIT)) {
      labels.push('Auditor');
    }
    return labels.length ? labels.join(', ') : 'User';
  }

  const perms = roleFieldToSystemPermissions(roleOrPermissions);
  if (perms.includes(SYSTEM_PERMISSIONS.ADMINISTER)) return 'Administrator';
  if (perms.includes(SYSTEM_PERMISSIONS.AUDIT)) return 'Auditor';
  return 'User';
};

/**
 * Read roles from user row/detail once GET /users includes role or systemPermissions.
 * Supports: role (ADMINISTER|AUDIT|USER), systemPermissions[], system_permissions[].
 */
export const resolveSystemPermissionsFromUser = (user = {}) => {
  if (!user || typeof user !== 'object') return [];

  if (Array.isArray(user.systemPermissions)) return user.systemPermissions;
  if (Array.isArray(user.system_permissions)) return user.system_permissions;

  if (user.role) return roleFieldToSystemPermissions(user.role);
  if (user.pamRole) return roleFieldToSystemPermissions(user.pamRole);

  return [];
};

export const resolveUserRoleFromRow = (user = {}) => {
  const perms = resolveSystemPermissionsFromUser(user);
  return getUserRoleLabel(perms.length ? perms : user?.role || user?.pamRole || 'USER');
};

/**
 * Edit user GET payload: prefer role on user_detail; fallback to bundled permissions until API adds role.
 */
export const resolveSystemPermissionsFromUserRecord = (userDetails = {}) => {
  const userData = userDetails.user_detail || userDetails;
  const fromUser = resolveSystemPermissionsFromUser(userData);
  if (fromUser.length) return fromUser;
  return userDetails.user_permissions?.systemPermissions || [];
};

export const parseRoleToSystemPermissions = (roleValue) => {
  const raw = String(roleValue ?? '').trim();
  if (!raw) return [];

  const parts = raw.split(/[,|/]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const perms = new Set();

  parts.forEach((part) => {
    if (part === 'user') return;
    if (ADMIN_ROLE_TOKENS.includes(part)) {
      perms.add(SYSTEM_PERMISSIONS.ADMINISTER);
    }
    if (AUDIT_ROLE_TOKENS.includes(part)) {
      perms.add(SYSTEM_PERMISSIONS.AUDIT);
    }
  });

  return Array.from(perms);
};

export const applyUserSystemPermissions = async (username, original, current, patchApiData, apiUrl) => {
  const payload = buildSystemPermissionPatch(original, current);
  if (!payload.length) return;
  await patchApiData(apiUrl, payload);
};
