const { getLdapConfig } = require('./config');

/**
 * Extract CN from an LDAP distinguished name.
 */
const groupCnFromDn = (dn) => {
  if (!dn) return null;
  const match = String(dn).match(/CN=([^,]+)/i);
  return match ? match[1] : null;
};

const normalizeGroupInput = (memberOf) => {
  if (!memberOf) return [];
  const items = Array.isArray(memberOf) ? memberOf : [memberOf];
  return items
    .map((item) => {
      if (!item) return null;
      const str = String(item);
      return str.includes('CN=') ? groupCnFromDn(str) : str;
    })
    .filter(Boolean);
};

/**
 * Resolve platform role for an AD user.
 * Default: fixed LDAP_DEFAULT_ROLE from env (useGroupRoleMapping=false).
 * Optional: map LDAP group CN -> role via LDAP_ROLE_MAPPING when enabled.
 */
const resolveRolesFromMemberOf = (memberOf, providerId) => {
  const { roleMapping, rolePriority, defaultRole, useGroupRoleMapping } =
    getLdapConfig(providerId);
  const groupNames = normalizeGroupInput(memberOf);

  if (!useGroupRoleMapping) {
    return {
      platformRole: defaultRole,
      matchedRoles: [],
      ldapGroups: groupNames,
      roleSource: 'default'
    };
  }

  const matchedRoles = [];
  for (const groupName of groupNames) {
    const platformRole = roleMapping[groupName];
    if (platformRole) {
      matchedRoles.push({
        ldapGroup: groupName,
        platformRole: String(platformRole)
      });
    }
  }

  if (!matchedRoles.length) {
    return {
      platformRole: defaultRole,
      matchedRoles: [],
      ldapGroups: groupNames,
      roleSource: 'default'
    };
  }

  const priorityIndex = (roleName) => {
    const idx = rolePriority.indexOf(roleName);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  };

  matchedRoles.sort(
    (a, b) => priorityIndex(a.platformRole) - priorityIndex(b.platformRole)
  );

  return {
    platformRole: matchedRoles[0].platformRole,
    matchedRoles,
    ldapGroups: groupNames,
    roleSource: 'ldap_group'
  };
};

module.exports = {
  groupCnFromDn,
  resolveRolesFromMemberOf,
  normalizeGroupInput
};
