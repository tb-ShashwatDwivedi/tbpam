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

  const role = String(roleOrPermissions || 'USER').toUpperCase();
  if (role === 'ADMINISTER') return 'Administrator';
  if (role === 'AUDIT') return 'Auditor';
  return 'User';
};

export const parseRoleToSystemPermissions = (roleValue) => {
  const raw = String(roleValue ?? '').trim();
  if (!raw) return [];

  const parts = raw.split(/[,|/]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const perms = new Set();

  parts.forEach((part) => {
    if (part === 'user') return;
    if (['administrator', 'admin', 'administer'].includes(part)) {
      perms.add(SYSTEM_PERMISSIONS.ADMINISTER);
    }
    if (['auditor', 'audit'].includes(part)) {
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
