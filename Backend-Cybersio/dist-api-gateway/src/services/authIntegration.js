require('../config/loadEnv');
const crypto = require('crypto');
const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');
const {
  isAccessTokenSessionValid,
  isRefreshTokenSessionValid,
  touchUserSession,
  trimActiveSessionsForNewLogin,
  getSessionRemainingSeconds
} = require('./userSessionValidation');
const {
  getSessionLifetimeSeconds,
  getAccessTokenExpiresIn,
  getRefreshTokenExpiresIn
} = require('../utils/sessionTimeout');
const { getRealmSessionLifetimeSeconds } = require('../utils/realmSessionTimeout');
const { getServiceUrl, isServiceHealthy } = require('./ServiceDiscovery');
const { parseServiceBaseUrl } = require('../utils/serviceEnvUrl');
const { getHealthyServiceTarget } = require('../utils/healthyServiceTarget');
const { query } = require('../database/db');
const { getPrimaryDatabase } = require('../config/ha_config');
const { getUserTypeFromRoles } = require('./platformLicenseRoleValidation');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const ldapAuthService = require('./ldap/ldapAuthService');
const { isLdapAuthConfigured } = require('../ldap/config');
const { log } = require('console');
const { ApiError } = require('../middleware/errorHandler');
const mfaService = require('../modules/mfa/mfa.service');
const tbiamIntegration = require('./tbiamIntegration');
const profileService = require('./profileService');
const { enqueueTbpamSyncJob } = require('./tbpamSyncQueue');
const { isTbpamPeerConfigured, tbpamInternalRequest, resolveTbpamServiceBaseUrl } = require('./tbpamHmacClient');

// Local helpers for tokens, formatting, and password policy
const BCRYPT_ROUNDS = Math.min(
  15,
  Math.max(10, Number.parseInt(process.env.BCRYPT_ROUNDS, 10) || 12)
);

const isBcryptHash = (value) =>
  typeof value === 'string' && /^\$2[aby]\$/.test(value);

const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);

const verifyStoredPassword = async (plain, stored) => {
  if (plain == null || stored == null) return false;
  const s = String(stored);
  if (isBcryptHash(s)) return bcrypt.compare(plain, s);
  return plain === s;
};

const mapSsoUserRow = (row) => ({
  ...row,
  user_id: row.sso_user_id,
  account_type: 'sso'
});

const isSsoAccount = (user) => user?.account_type === 'sso' || Boolean(user?.sso_user_id);

const resolveAccountTypeFromToken = (decoded) => {
  if (decoded?.account_type === 'sso' || decoded?.auth_provider === 'keycloak') return 'sso';
  if (decoded?.account_type === 'local') return 'local';
  return 'local';
};

const resolveUserIdFromToken = (decoded, accountType = 'local') => {
  if (accountType === 'sso') return decoded?.sso_user_id || decoded?.user_id;
  return decoded?.user_id || decoded?.admin_id;
};

/** Load local or SSO user row with role/group aggregates. */
const loadUserAccountById = async (userId, accountType = 'local') => {
  if (accountType === 'sso') {
    const result = await query(
      `SELECT su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm,
              su.keycloak_id, su.first_name, su.last_name, su.user_contact,
              COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
       FROM sso_users su
       LEFT JOIN sso_user_roles sur ON su.sso_user_id = sur.sso_user_id
       LEFT JOIN roles r ON sur.role_id = r.role_id
       WHERE su.sso_user_id = $1 AND su.is_deleted = false
       GROUP BY su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm,
                su.keycloak_id, su.first_name, su.last_name, su.user_contact`,
      [userId]
    );
    if (!result.rows[0]) return null;
    return mapSsoUserRow({ ...result.rows[0], groups: [] });
  }

  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id, u.realm,
            COALESCE(array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL), '{}'::text[]) AS groups,
            COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
     FROM users u
     LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
     LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
     LEFT JOIN user_roles ur ON u.user_id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.role_id
     WHERE u.user_id = $1 AND u.is_deleted = false
     GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id, u.realm`,
    [userId]
  );
  if (!result.rows[0]) return null;
  return { ...result.rows[0], account_type: 'local' };
};

const buildCurrentUserResponse = async (user, decoded, accountType) => {
  let rbacCatalogProfile = null;
  try {
    if (accountType === 'sso') {
      const profileBody = await fetchRbacCatalogSsoUserProfile(
        user.sso_user_id || user.user_id,
        user.realm || decoded.realm || decoded.keycloak_realm
      );
      if (profileBody?.success && profileBody.data) rbacCatalogProfile = profileBody.data;
    } else {
      const profileBody = await fetchRbacCatalogExternalUserProfile(user.user_name);
      if (profileBody?.success && profileBody.data) rbacCatalogProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC profile fetch failed for current user', {
      accountType,
      error: e.message,
      userId: user.user_id
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogProfile);
  const formatted = formatUser({
    ...user,
    iam_roles: decoded.iam_roles || user.iam_roles || [],
    keycloak_realm_roles: decoded.keycloak_realm_roles || user.keycloak_realm_roles || [],
    keycloak_client_roles: decoded.keycloak_client_roles || user.keycloak_client_roles || {}
  });
  let ssoIdpTbiamRoles = [];
  if (accountType === 'sso') {
    const ssoUserContext = { ...user, ...formatted, liveKeycloakRolesFetched: user.liveKeycloakRolesFetched };
    ssoIdpTbiamRoles = collectSsoIdpTbiamRoles(ssoUserContext, decoded);
    const mergedClientRoles = mergeKeycloakClientRoles(
      formatted.keycloak_client_roles,
      decoded.keycloak_client_roles
    );
    const decodedClientRoles = Object.values(mergedClientRoles).flatMap((roles) =>
      Array.isArray(roles) ? roles : []
    );
    const legacyRoleSources = [
      formatted.roles,
      decoded.roles,
      decoded.iam_roles,
      decoded.keycloak_realm_roles,
      decodedClientRoles,
      formatted.iam_roles,
      formatted.keycloak_realm_roles,
      Object.values(formatted.keycloak_client_roles || {}).flatMap((roles) =>
        Array.isArray(roles) ? roles : []
      )
    ];
    formatted.roles = buildSsoIamRoles(mergeRoleNames(...legacyRoleSources), ssoIdpTbiamRoles);
    if (ssoIdpTbiamRoles.length) {
      formatted.iam_roles = ssoIdpTbiamRoles;
    }
  }

  formatted.roles = resolveDisplayRoleNames({
    userRoles: formatted.roles,
    rbacClaims,
    rbacProfile: rbacCatalogProfile
  });

  return {
    success: true,
    message: 'Current user retrieved',
    account_type: accountType,
    realm: formatted.realm || decoded.realm || decoded.keycloak_realm || null,
    user: formatted,
    permissions: decoded.permissions?.length
      ? decoded.permissions
      : rbacClaims.permissions,
    role_name:
      accountType === 'sso' && ssoIdpTbiamRoles.length
        ? ssoIdpTbiamRoles
        : decoded.role_name?.length
          ? decoded.role_name
          : rbacClaims.roleNames,
    rbacCatalogExternalUserProfile: rbacCatalogProfile
  };
};

const formatUser = (user) => ({
  user_id: user.user_id,
  sso_user_id: user.sso_user_id || null,
  account_type: user.account_type || (user.sso_user_id ? 'sso' : 'local'),
  admin_id: user.admin_id,
  user_name: user.user_name,
  user_email: user.user_email,
  user_active_status: user.user_active_status,
  realm: user.realm || user.keycloak_realm || null,
  groups: Array.isArray(user.groups) ? user.groups : [],
  roles: Array.isArray(user.roles) ? user.roles : [],
  iam_roles: Array.isArray(user.iam_roles) ? user.iam_roles : [],
  keycloak_realm: user.keycloak_realm || user.realm || null,
  keycloak_realm_roles: Array.isArray(user.keycloak_realm_roles) ? user.keycloak_realm_roles : [],
  keycloak_client_roles:
    user.keycloak_client_roles && typeof user.keycloak_client_roles === 'object'
      ? user.keycloak_client_roles
      : {}
});

const formatUserBasic = (user) => ({
  user_id: user.user_id,
  user_name: user.user_name,
  user_email: user.user_email,
  email: user.user_email,
  created_at: user.created_at
});

const extractRbacClaims = (rbacProfile) => {
  if (!rbacProfile || typeof rbacProfile !== 'object') {
    return {
      roleNames: [],
      permissions: []
    };
  }

  const roleNames = new Set();
  const permissions = new Set();

  const pushText = (value, target) => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) {
        target.add(trimmed);
      }
    }
  };

  const collectPermissionValue = (entry) => {
    if (typeof entry === 'string') {
      pushText(entry, permissions);
      return;
    }

    if (Array.isArray(entry)) {
      entry.forEach((item) => pushText(item, permissions));
      return;
    }

    if (entry && typeof entry === 'object') {
      pushText(entry.permission_name, permissions);
    }
  };

  (rbacProfile.roles_summary || []).forEach((summary) => {
    pushText(summary?.role_name, roleNames);
  });

  (rbacProfile.role_assignments || []).forEach((assignment) => {
    pushText(assignment?.role?.role_name, roleNames);
    (assignment?.catalog_permissions || []).forEach((permission) => {
      pushText(permission?.permission_name, permissions);
    });
  });

  (rbacProfile.casbin_roles || []).forEach((role) => {
    pushText(role, roleNames);
  });

  (rbacProfile.catalog_permissions || []).forEach((permission) => {
    pushText(permission?.permission_name, permissions);
  });

  (rbacProfile.casbin_implicit_permissions || []).forEach(collectPermissionValue);

  return {
    roleNames: [...roleNames],
    permissions: [...permissions]
  };
};

/** Short-lived storage for browser redirect SSO (avoid tokens in query strings). */
const pendingSsoSessions = new Map();
const PENDING_SSO_TTL_MS = parseInt(process.env.IAM_SSO_PENDING_TTL_MS || '120000', 10);

const cleanupPendingSso = () => {
  const now = Date.now();
  for (const [k, v] of pendingSsoSessions.entries()) {
    if (v.expiresAt <= now) pendingSsoSessions.delete(k);
  }
};
setInterval(cleanupPendingSso, 60 * 1000).unref();

const normalizeTbiamRoleKey = (role) =>
  String(role || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');

const isTbiamCatalogRoleName = (role) => {
  const key = normalizeTbiamRoleKey(role);
  if (!key) return false;
  if (key === 'tbiam-admin' || key === 'tbiam-read-only-user') return true;
  if (key === 'tbiam-user' || key === 'tbiam-manager') return true;
  return /^tbiam-(user|manager)-\d+$/.test(key);
};

/** TB IAM catalog roles from IdP only (token / Keycloak), never from gateway DB `user.roles`. */
const collectTbiamRolesFromUser = (user = {}) => {
  const out = new Set();
  const push = (r) => {
    if (isTbiamCatalogRoleName(r)) out.add(normalizeTbiamRoleKey(r));
  };
  (user.iam_roles || []).forEach(push);
  (user.keycloak_realm_roles || []).forEach(push);
  const clientRoles = user.keycloak_client_roles;
  if (clientRoles && typeof clientRoles === 'object') {
    for (const roles of Object.values(clientRoles)) {
      if (Array.isArray(roles)) roles.forEach(push);
    }
  }
  return [...out];
};

const normalizeTbiamRoleNameList = (roles) =>
  [...new Set((Array.isArray(roles) ? roles : []).map(normalizeTbiamRoleKey).filter(Boolean))].sort();

const stripTbiamCatalogRoles = (roles) =>
  (Array.isArray(roles) ? roles : [])
    .map((role) => String(role || '').trim())
    .filter((role) => role && !isTbiamCatalogRoleName(role));

/** Legacy admin aliases injected by expandEquivalentRoles — not real IdP IAM assignments. */
const SSO_IAM_SYNTHETIC_ROLE_KEYS = new Set([
  'cybersio-admin',
  'admin',
  'tbsiemadmin',
  'tbiam-admin'
]);

const stripSsoIamSyntheticRoles = (roles) =>
  (Array.isArray(roles) ? roles : [])
    .map((role) => String(role || '').trim())
    .filter((role) => {
      if (!role) return false;
      if (isTbiamCatalogRoleName(role)) return false;
      return !SSO_IAM_SYNTHETIC_ROLE_KEYS.has(normalizeTbiamRoleKey(role));
    });

/**
 * SSO/IAM role list: non-catalog roles preserved; TB IAM catalog roles come only from IdP (no admin aliases).
 */
const buildSsoIamRoles = (existingRoles, idpTbiamRoles, syncedTbiamRoles = null) => {
  const tbiam = normalizeTbiamRoleNameList(
    syncedTbiamRoles?.length ? syncedTbiamRoles : idpTbiamRoles
  );
  return mergeRoleNames(stripSsoIamSyntheticRoles(existingRoles), tbiam);
};

/** Keep non-catalog roles; replace TB IAM catalog roles with the IdP (or post-sync) set. */
const buildRolesWithIdpTbiam = (existingRoles, idpTbiamRoles, syncedTbiamRoles = null) => {
  const tbiam = normalizeTbiamRoleNameList(
    syncedTbiamRoles?.length ? syncedTbiamRoles : idpTbiamRoles
  );
  return expandEquivalentRoles(mergeRoleNames(stripTbiamCatalogRoles(existingRoles), tbiam));
};

const hasLiveKeycloakRoleMappings = (user = {}, decoded = {}) =>
  Boolean(
    user.liveKeycloakRolesFetched ||
    (Array.isArray(user.keycloak_realm_roles) && user.keycloak_realm_roles.length > 0) ||
    Object.values(user.keycloak_client_roles || {}).some(
      (roles) => Array.isArray(roles) && roles.length > 0
    ) ||
    (Array.isArray(decoded.keycloak_realm_roles) && decoded.keycloak_realm_roles.length > 0) ||
    Object.values(decoded.keycloak_client_roles || {}).some(
      (roles) => Array.isArray(roles) && roles.length > 0
    )
  );

/** TB IAM catalog roles for SSO: prefer Keycloak mappings over stale gateway JWT role lists. */
const collectSsoIdpTbiamRoles = (user = {}, decoded = {}) => {
  if (hasLiveKeycloakRoleMappings(user, decoded)) {
    return collectTbiamRolesFromUser({
      keycloak_realm_roles: mergeRoleNames(
        user.keycloak_realm_roles,
        decoded.keycloak_realm_roles
      ),
      keycloak_client_roles: mergeKeycloakClientRoles(
        user.keycloak_client_roles,
        decoded.keycloak_client_roles
      )
    });
  }
  const iamOnly = collectTbiamRolesFromUser({
    iam_roles: mergeRoleNames(decoded.iam_roles, user.iam_roles)
  });
  if (iamOnly.length) return iamOnly;
  return collectTbiamRolesFromUser({
    iam_roles: mergeRoleNames(decoded.iam_roles, user.iam_roles),
    keycloak_realm_roles: mergeRoleNames(decoded.keycloak_realm_roles, user.keycloak_realm_roles),
    keycloak_client_roles: mergeKeycloakClientRoles(
      user.keycloak_client_roles,
      decoded.keycloak_client_roles
    )
  });
};

const mergeRoleNames = (...roleLists) =>
  [...new Set(roleLists.flatMap((list) => (Array.isArray(list) ? list : []))
    .map((role) => String(role || '').trim())
    .filter(Boolean))];

const mergeKeycloakClientRoles = (...roleMaps) => {
  const out = {};
  for (const map of roleMaps) {
    if (!map || typeof map !== 'object') continue;
    for (const [clientId, roles] of Object.entries(map)) {
      if (!Array.isArray(roles)) continue;
      out[clientId] = mergeRoleNames(out[clientId], roles);
    }
  }
  return out;
};

const expandEquivalentRoles = (roles = []) => {
  const expanded = new Set(
    (Array.isArray(roles) ? roles : [])
      .map((role) => String(role || '').trim())
      .filter(Boolean)
  );
  const lower = new Set([...expanded].map((role) => role.toLowerCase()));

  const hasTbiamAdmin = lower.has('tbiam-admin');
  const hasCybersioAdmin = lower.has('cybersio-admin') || lower.has('admin');

  if (hasTbiamAdmin || hasCybersioAdmin) {
    expanded.add('tbiam-admin');
    expanded.add('cybersio-admin');
    expanded.add('admin');
    expanded.add('tbsiemadmin');
  }

  return [...expanded];
};

const isNumericRoleToken = (role) => /^\d+$/.test(String(role ?? '').trim());

/**
 * Prefer RBAC catalog role names for API responses / localStorage (not numeric role ids).
 */
const resolveDisplayRoleNames = ({
  userRoles = [],
  rbacClaims = null,
  rbacProfile = null
} = {}) => {
  const rbacNames = rbacClaims?.roleNames?.length
    ? rbacClaims.roleNames
    : (rbacProfile?.roles_summary || [])
      .map((summary) => summary?.role_name)
      .filter(Boolean);

  if (rbacNames.length) {
    return expandEquivalentRoles(rbacNames);
  }

  const idToName = new Map(
    (rbacProfile?.roles_summary || [])
      .filter((summary) => summary?.role_id != null && summary?.role_name)
      .map((summary) => [String(summary.role_id), summary.role_name])
  );

  const sourceRoles = Array.isArray(userRoles) ? userRoles : [];
  const resolved = sourceRoles
    .map((role) => {
      const token = String(role ?? '').trim();
      if (!token) return null;
      if (isNumericRoleToken(token) && idToName.has(token)) {
        return idToName.get(token);
      }
      return isNumericRoleToken(token) ? null : role;
    })
    .filter(Boolean);

  if (resolved.length) {
    return expandEquivalentRoles(resolved);
  }

  return expandEquivalentRoles(sourceRoles.filter((role) => !isNumericRoleToken(role)));
};

const tbiamRoleListsEqual = (storedRoles, tokenRoles) => {
  const a = normalizeTbiamRoleNameList(
    (Array.isArray(storedRoles) ? storedRoles : []).filter(isTbiamCatalogRoleName)
  );
  const b = normalizeTbiamRoleNameList(tokenRoles);
  return a.length === b.length && a.every((r, i) => r === b[i]);
};

const httpsAgent = new (require('https').Agent)({ rejectUnauthorized: false });

const getRbacServiceBaseUrl = async () => {
  const target = await getHealthyServiceTarget({
    serviceName: 'RBAC',
    envVarName: 'RBAC_SERVICE_URL',
    fallbackTarget: 'https://localhost:5003',
    healthPath: '/health',
    targetSuffixToStrip: '/api/v1/rbac'
  });

  if (target) {
    return target;
  }

  try {
    if (await isServiceHealthy('rbac')) return getServiceUrl('rbac');
  } catch (e) {
    logger.warn('RBAC service discovery failed, using env URL', { error: e.message });
  }
  return parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://localhost:5003');
};

const syncTbiamRolesToRbacCatalog = async (externalUserId, roleNames) => {
  const id = String(externalUserId || '').trim();
  const names = (Array.isArray(roleNames) ? roleNames : []).filter(isTbiamCatalogRoleName);
  if (!id || names.length === 0) return null;
  const rbacUrl = await getRbacServiceBaseUrl();
  const url = `${rbacUrl}/api/v1/rbac/catalog/external-users/${encodeURIComponent(id)}/sync-roles`;
  const response = await axios.post(url, { role_names: names }, {
    timeout: 20000,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    httpsAgent
  });
  return response.data;
};

/** Sync SSO user roles into RBAC sso_user_role_mappings (realm-scoped). */
const syncSsoRolesToRbacCatalog = async ({ ssoUserId, realm, keycloakId, username, roleNames }) => {
  const names = (Array.isArray(roleNames) ? roleNames : [])
    .map((r) => normalizeTbiamRoleKey(r))
    .filter(isTbiamCatalogRoleName);
  if (!ssoUserId || !realm) return null;
  const rbacUrl = await getRbacServiceBaseUrl();
  const url = `${rbacUrl}/api/v1/rbac/catalog/sso-user-role-mappings/sync`;
  const response = await axios.post(
    url,
    {
      sso_user_id: String(ssoUserId),
      realm: String(realm),
      keycloak_id: keycloakId ? String(keycloakId) : null,
      username: username ? String(username) : null,
      role_names: names
    },
    {
      timeout: 20000,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      httpsAgent
    }
  );
  return response.data;
};

// const generateToken = (user) => {
//  console.log("user in generateToken>>>>>>>", user);
//   const payload = {
//     user_id: user.user_id,
//     username: user.user_name,
//     email: user.user_email,
//     roles: user.roles || [],
//     groups: user.groups || [],
//     admin_id: user.admin_id || null
//   };
//   const secret = process.env.JWT_SECRET || 'supersecretkey';
//   const expiresIn = process.env.JWT_EXPIRES_IN || '15m';
//   return jwt.sign(payload, secret, { expiresIn });
// };

const loadUserProfilesForAuth = async (user, accountType = 'local') => {
  if (accountType === 'sso') {
    return [];
  }

  try {
    return await profileService.getUserProfilesSummary(user.user_id);
  } catch (error) {
    logger.warn('Failed to fetch user profiles for auth', {
      userId: user.user_id,
      accountType,
      error: error.message,
    });
    return [];
  }
};

const generateToken = (sessionData) => {
  const payload = {
    user_id: sessionData.user_id,
    sso_user_id: sessionData.sso_user_id || null,
    account_type: sessionData.account_type || 'local',
    realm: sessionData.realm || sessionData.keycloak_realm || null,
    username: sessionData.user_name,
    email: sessionData.user_email,
    roles: sessionData.roles || [],
    groups: sessionData.groups || [],
    admin_id: sessionData.admin_id || null,
    role_name: Array.isArray(sessionData.rbac_role_names) ? sessionData.rbac_role_names : [],
    permissions: Array.isArray(sessionData.rbac_permissions) ? sessionData.rbac_permissions : [],
    iam_roles: Array.isArray(sessionData.iam_roles) ? sessionData.iam_roles : [],
    keycloak_realm_roles: Array.isArray(sessionData.keycloak_realm_roles)
      ? sessionData.keycloak_realm_roles
      : [],
    keycloak_client_roles:
      sessionData.keycloak_client_roles && typeof sessionData.keycloak_client_roles === 'object'
        ? sessionData.keycloak_client_roles
        : {},
    auth_provider: sessionData.auth_provider || null,
    user_profiles: Array.isArray(sessionData.user_profiles) ? sessionData.user_profiles : [],

    // IMPORTANT
    session_id: sessionData.session_id,
    jwt_id: sessionData.jwt_id
  };

  const secret = process.env.JWT_SECRET || 'supersecretkey';

  const expiresIn =
    sessionData.session_lifetime_seconds ??
    ((process.env.JWT_EXPIRY && String(process.env.JWT_EXPIRY).trim()) ||
      getAccessTokenExpiresIn() ||
      process.env.JWT_EXPIRES_IN ||
      '15m');

  return jwt.sign(payload, secret, { expiresIn });
};
// const generateRefreshToken = (user) => {
//   const payload = { user_id: user.user_id };
//   const secret = process.env.JWT_REFRESH_SECRET || 'refreshsecretkey';
//   const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
//   return jwt.sign(payload, secret, { expiresIn });
// };
const generateRefreshToken = (sessionData) => {
  const payload = {
    user_id: sessionData.user_id,
    sso_user_id: sessionData.sso_user_id || null,
    account_type: sessionData.account_type || 'local',
    auth_provider: sessionData.auth_provider || null,
    session_id: sessionData.session_id,
    jwt_id: sessionData.jwt_id
  };

  const secret =
    process.env.JWT_REFRESH_SECRET ||
    'refreshsecretkey';

  const expiresIn =
    sessionData.session_lifetime_seconds ??
    (getRefreshTokenExpiresIn() ||
      process.env.JWT_REFRESH_EXPIRES_IN ||
      '7d');

  return jwt.sign(payload, secret, { expiresIn });
};
/**
 * Decode Keycloak access token without verification to extract roles
 */
const decodeKeycloakToken = (accessToken) => {
  try {
    // Decode without verification to extract payload
    const decoded = jwt.decode(accessToken, { complete: true });
    if (!decoded || !decoded.payload) {
      logger.warn('Failed to decode Keycloak access token');
      return null;
    }

    const payload = decoded.payload;
    logger.debug('Decoded Keycloak token payload', {
      sub: payload.sub,
      resource_access: payload.resource_access
    });

    return payload;
  } catch (error) {
    logger.error('Failed to decode Keycloak access token', { error: error.message });
    return null;
  }
};

/**
 * Extract IAM roles from Keycloak token resource_access for client "1234"
 */
const extractIamRolesFromKeycloakToken = (keycloakToken, iamClientId) => {
  const cid = iamClientId || process.env.IAM_CLIENT_ID;
  if (!keycloakToken || !keycloakToken.resource_access || !cid) return [];
  const clientAccess = keycloakToken.resource_access[cid];
  if (clientAccess && Array.isArray(clientAccess.roles)) return clientAccess.roles;
  return [];
};

const extractKeycloakRolesFromToken = (keycloakToken) => {
  const realmRoles =
    keycloakToken?.realm_access && Array.isArray(keycloakToken.realm_access.roles)
      ? [...keycloakToken.realm_access.roles]
      : [];
  const clientRoles = {};
  if (keycloakToken?.resource_access && typeof keycloakToken.resource_access === 'object') {
    for (const [clientId, access] of Object.entries(keycloakToken.resource_access)) {
      if (access && Array.isArray(access.roles)) clientRoles[clientId] = [...access.roles];
    }
  }
  return { realmRoles, clientRoles };
};

/**
 * Keycloak admin API helpers
 */
const getKeycloakAdminToken = async () => {
  const kc = getKeycloakConfig();
  const tokenUrl = `${kc.baseUrl}/realms/master/protocol/openid-connect/token`;
  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: kc.clientId,
    client_secret: kc.clientSecret
  });
  const response = await axios.post(tokenUrl, params, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 15000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  console.log('response.data in getKeycloakAdminToken>>>>>>>', response.data);
  return response.data?.access_token;
};

const fetchKeycloakRealmRolesForUser = async (adminToken, keycloakUserId, realm = null) => {
  const kc = getKeycloakConfig(realm ? { realm } : {});
  console.log('kc in fetchKeycloakRealmRolesForUser>>>>>>>', keycloakUserId);
  const url = `${kc.baseUrl}/admin/realms/${kc.realm}/users/${keycloakUserId}/role-mappings/realm`;
  const response = await axios.get(url, {
    headers: { Authorization: `Bearer ${adminToken}` },
    timeout: 15000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  console.log('response.data in fetchKeycloakRealmRolesForUser>>>>>>>', response.data);
  const roles = Array.isArray(response.data) ? response.data : [];
  console.log('roles in fetchKeycloakRealmRolesForUser>>>>>>>', roles);
  return roles.map(r => r.name).filter(Boolean);
};

const fetchKeycloakAllRoleMappingsForUser = async (adminToken, keycloakUserId, realm = null) => {
  const kc = getKeycloakConfig(realm ? { realm } : {});
  const url = `${kc.baseUrl}/admin/realms/${kc.realm}/users/${keycloakUserId}/role-mappings`;
  const response = await axios.get(url, {
    headers: { Authorization: `Bearer ${adminToken}` },
    timeout: 15000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });

  const body = response.data && typeof response.data === 'object' ? response.data : {};
  const realmRoles = Array.isArray(body.realmMappings)
    ? body.realmMappings.map((r) => r?.name).filter(Boolean)
    : [];
  const clientRoles = {};
  const clientMappings = body.clientMappings && typeof body.clientMappings === 'object'
    ? body.clientMappings
    : {};

  for (const [clientId, mapping] of Object.entries(clientMappings)) {
    const roles = Array.isArray(mapping?.mappings)
      ? mapping.mappings.map((r) => r?.name).filter(Boolean)
      : [];
    if (roles.length) {
      clientRoles[clientId] = roles;
    }
  }

  return { realmRoles, clientRoles };
};

const syncKeycloakRolesToSsoUser = async (ssoUserId, roleNames, username = null) => {
  const names = normalizeTbiamRoleNameList(roleNames).filter(isTbiamCatalogRoleName);
  const safeUsername = username ? String(username).trim() : null;

  await query('BEGIN', [], { isWrite: true });
  try {
    await query(`DELETE FROM sso_user_roles WHERE sso_user_id = $1`, [ssoUserId], { isWrite: true });

    const assigned = [];
    for (const roleName of names) {
      const roleInsert = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        [roleName],
        { isWrite: true }
      );
      const roleId = roleInsert.rows[0].role_id;
      assigned.push(roleInsert.rows[0].role_name);
      await query(
        `INSERT INTO sso_user_roles (sso_user_id, role_id, username)
         VALUES ($1, $2, $3)
         ON CONFLICT (sso_user_id, role_id)
         DO UPDATE SET username = COALESCE(EXCLUDED.username, sso_user_roles.username)`,
        [ssoUserId, roleId, safeUsername],
        { isWrite: true }
      );
    }

    await query('COMMIT', [], { isWrite: true });
    return assigned;
  } catch (e) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    throw e;
  }
};

const validatePassword = async (password, username, email, lastHashes = []) => {
  if (!password || password.length < 8) return 'Password must be at least 8 characters';
  if (username && password.toLowerCase().includes(String(username).toLowerCase())) return 'Password cannot contain username';
  if (email) {
    const local = String(email).split('@')[0];
    if (password.toLowerCase().includes(local.toLowerCase())) return 'Password cannot contain email local part';
  }
  for (const prev of lastHashes) {
    if (prev != null && (await verifyStoredPassword(password, prev))) {
      return 'Cannot reuse a recent password';
    }
  }
  return null;
};

/**
 * Get Auth service URL
 */
const getAuthServiceUrl = async () => {
  try {
    const isHealthy = await isServiceHealthy('auth');
    if (!isHealthy) {
      throw new Error('Auth service is not healthy');
    }
    return getServiceUrl('auth');
  } catch (error) {
    logger.error('Failed to get Auth service URL', { error: error.message });
    throw error;
  }
};

/**
 * Get Keycloak configuration
 */
const parseJsonEnvObject = (raw, fallback = {}) => {
  if (raw == null || String(raw).trim() === '') return fallback;
  try {
    return JSON.parse(String(raw).trim());
  } catch (e) {
    logger.warn('Failed to parse JSON env value', { error: e.message });
    return fallback;
  }
};

const iamRealmSettingsService = require('./iamRealmSettingsService');

const getIamRealmClientsMap = () => iamRealmSettingsService.getIamRealmClientsMap();

const getDefaultIamRealm = () => iamRealmSettingsService.getDefaultIamRealm();

const parseRedirectUriAllowlist = () => {
  const raw =
    process.env.IAM_REDIRECT_URI_ALLOWLIST || process.env.IAM_REDIRECT_URI || '';
  return String(raw)
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
};

const resolveIamRedirectUri = (requestedUri, realmKey) => {
  const allowlist = parseRedirectUriAllowlist();
  const realmClients = getIamRealmClientsMap();
  const perRealm = realmClients[realmKey] || {};
  const fromRealm =
    perRealm.redirectUri || perRealm.redirect_uri || null;
  const fallback = process.env.IAM_REDIRECT_URI || allowlist[0] || null;

  let chosen = requestedUri || fromRealm || fallback;
  if (!chosen) return null;

  if (allowlist.length > 0 && !allowlist.includes(chosen)) {
    logger.warn('redirect_uri not in IAM_REDIRECT_URI_ALLOWLIST; using realm/default', {
      requested: requestedUri,
      realm: realmKey
    });
    chosen = fromRealm && allowlist.includes(fromRealm)
      ? fromRealm
      : allowlist.includes(fallback)
        ? fallback
        : allowlist[0];
  }
  return chosen;
};

/**
 * Realm list for login dropdown (from iam_realm_settings DB; env fallback; never throws).
 */
const listKeycloakRealmsForSelection = (options) =>
  iamRealmSettingsService.listKeycloakRealmsForSelection(options);

const getKeycloakConfig = (options = {}) => {
  const realmKey = String(options.realm || getDefaultIamRealm()).trim();
  const realmClients = getIamRealmClientsMap();
  const perRealm = realmClients[realmKey] || {};

  const clientId =
    perRealm.clientId ||
    perRealm.client_id ||
    process.env.IAM_CLIENT_ID ||
    'cybersio';
  const clientSecret =
    perRealm.clientSecret ||
    perRealm.client_secret ||
    process.env.IAM_CLIENT_SECRET ||
    null;
  const redirectUri = resolveIamRedirectUri(options.redirectUri, realmKey);

  return {
    baseUrl: process.env.IAM_BASE_URL,
    realm: realmKey,
    clientId,
    clientSecret,
    redirectUri
  };
};

const encodeSsoState = (payload) =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');

const decodeSsoState = (state) => {
  if (!state || String(state).trim() === '') return null;
  const s = String(state).trim();
  try {
    return JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  } catch (e1) {
    try {
      return JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
    } catch (e2) {
      return null;
    }
  }
};

/**
 * Generate Keycloak authorization URL
 */
const getKeycloakAuthUrl = (options = {}) => {
  const kc = getKeycloakConfig(options);
  if (!kc.baseUrl || !kc.realm || !kc.clientId || !kc.redirectUri) {
    throw new Error(
      'IAM SSO is not configured: set IAM_BASE_URL, IAM_REALMS, IAM_REALM_CLIENTS (or IAM_CLIENT_ID/SECRET), IAM_REDIRECT_URI'
    );
  }
  const state = encodeSsoState({
    realm: kc.realm,
    redirectUri: kc.redirectUri,
    ts: Date.now()
  });
  const params = new URLSearchParams({
    client_id: kc.clientId,
    redirect_uri: kc.redirectUri,
    response_type: 'code',
    scope: 'openid profile email',
    state
  });
  return `${kc.baseUrl}/realms/${kc.realm}/protocol/openid-connect/auth?${params.toString()}`;
};

const getKeycloakSsoLoginRedirect = async (options = {}) => {
  await iamRealmSettingsService.ensureIamRealmCacheFresh();
  const authUrl = getKeycloakAuthUrl(options);
  const kc = getKeycloakConfig(options);
  return {
    authUrl,
    redirectUrl: authUrl,
    clientId: kc.clientId,
    realm: kc.realm,
    redirectUri: kc.redirectUri
  };
};

/**
 * Exchange authorization code for tokens
 */
const exchangeCodeForTokens = async (code, options = {}) => {
  try {
    await iamRealmSettingsService.ensureIamRealmCacheFresh();
    const config = getKeycloakConfig(options);
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    const response = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: code,
      redirect_uri: config.redirectUri
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('tbiam tokens exchanged successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to exchange code for tokens', { error: error.message });
    throw error;
  }
};

/**
 * Build user profile from access token JWT when userinfo endpoint is unavailable.
 */
const keycloakUserFromAccessToken = (accessToken, iamClientId) => {
  const decoded = decodeKeycloakToken(accessToken);
  if (!decoded?.sub) return null;

  let iamRoles = extractIamRolesFromKeycloakToken(decoded, iamClientId);
  const kr = extractKeycloakRolesFromToken(decoded);

  return {
    sub: decoded.sub,
    preferred_username: decoded.preferred_username || decoded.username || decoded.sub,
    email: decoded.email || decoded.mail || decoded.upn || null,
    given_name: decoded.given_name || null,
    family_name: decoded.family_name || null,
    iam_roles: iamRoles,
    keycloak_realm_roles: kr.realmRoles,
    keycloak_client_roles: kr.clientRoles
  };
};

const SSO_PLACEHOLDER_EMAIL_DOMAIN = 'sso.local';

const normalizeSsoEmailLocalPart = (value, maxLen = 50) => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (normalized || 'user').slice(0, maxLen);
};

/**
 * sso_users.user_email is NOT NULL; Keycloak may omit email on userinfo/JWT.
 */
const resolveSsoUserEmail = ({ email, username, realm, keycloakId, fallbackEmail }) => {
  const direct = String(email || '').trim();
  if (direct.includes('@')) {
    return direct.slice(0, 100);
  }

  const existing = String(fallbackEmail || '').trim();
  if (existing.includes('@')) {
    return existing.slice(0, 100);
  }

  const local = normalizeSsoEmailLocalPart(username || keycloakId, 50);
  const realmPart = normalizeSsoEmailLocalPart(realm, 30);
  return `${local}@${realmPart}.${SSO_PLACEHOLDER_EMAIL_DOMAIN}`.slice(0, 100);
};

/**
 * Align Keycloak host/realm with token `iss` (handles IAM_BASE_URL port drift vs issuer).
 */
const mergeKeycloakConfigFromTokenIss = (config, accessToken) => {
  const decoded = decodeKeycloakToken(accessToken);
  if (!decoded?.iss) return config;

  try {
    const issUrl = new URL(decoded.iss);
    const issRealm = decoded.iss.match(/\/realms\/([^/]+)\/?$/i)?.[1];
    const baseUrl = `${issUrl.protocol}//${issUrl.host}`;
    return {
      ...config,
      baseUrl,
      realm: issRealm || config.realm
    };
  } catch {
    return config;
  }
};

/**
 * Get user info from Keycloak (must use same realm as code exchange — from options/state).
 */
const getKeycloakUserInfo = async (accessToken, options = {}) => {
  let config = getKeycloakConfig(options);
  config = mergeKeycloakConfigFromTokenIss(config, accessToken);
  const userInfoUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/userinfo`;

  try {
    const response = await axios.get(userInfoUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      timeout: 10000,
      httpsAgent
    });

    logger.info('Keycloak user info retrieved successfully', { realm: config.realm });
    return response.data;
  } catch (error) {
    const status = error.response?.status;
    logger.warn('tbiam userinfo request failed; falling back to JWT claims', {
      realm: config.realm,
      baseUrl: config.baseUrl,
      status,
      error: error.message
    });

    const fromToken = keycloakUserFromAccessToken(accessToken, config.clientId);
    if (fromToken) return fromToken;

    logger.error('Failed to get tbiam user info', { error: error.message, status });
    const err = new Error(
      status === 401
        ? 'Keycloak userinfo unauthorized — check IAM_REALM_CLIENTS secret and IAM_BASE_URL (issuer port)'
        : error.message
    );
    err.status = status || 502;
    throw err;
  }
};

/**
 * Create or update user from Keycloak data
 */
const createOrUpdateUserFromKeycloak = async (
  keycloakUser,
  keycloakAccessToken = null,
  iamClientId = null,
  realm = null
) => {
  try {
    const { sub: keycloakId, preferred_username: username, email, given_name: firstName, family_name: lastName } =
      keycloakUser;
    const realmName = String(realm || getKeycloakConfig().realm || '').trim();
    if (!realmName) {
      const err = new Error('Keycloak realm is required for SSO user provisioning');
      err.status = 500;
      throw err;
    }

    const safeUsername = String(username || keycloakId || 'sso-user').trim();

    let iamRoles = Array.isArray(keycloakUser.iam_roles) ? keycloakUser.iam_roles : [];
    let keycloakRealmRoles = Array.isArray(keycloakUser.keycloak_realm_roles)
      ? keycloakUser.keycloak_realm_roles
      : [];
    let keycloakClientRoles =
      keycloakUser.keycloak_client_roles && typeof keycloakUser.keycloak_client_roles === 'object'
        ? keycloakUser.keycloak_client_roles
        : {};
    if (keycloakAccessToken) {
      const decodedToken = decodeKeycloakToken(keycloakAccessToken);
      if (decodedToken) {
        iamRoles = extractIamRolesFromKeycloakToken(decodedToken, iamClientId);
        const kr = extractKeycloakRolesFromToken(decodedToken);
        keycloakRealmRoles = kr.realmRoles;
        keycloakClientRoles = kr.clientRoles;
        logger.info('Extracted IAM roles from Keycloak access token', {
          userId: keycloakId,
          realm: realmName,
          iamRoles,
          keycloakRealmRoles
        });
      }
    }

    if ((!iamRoles.length || !collectTbiamRolesFromUser({ iam_roles: iamRoles, keycloak_realm_roles: keycloakRealmRoles, keycloak_client_roles: keycloakClientRoles }).length) && keycloakId) {
      try {
        const adminToken = await getKeycloakAdminToken();
        const realmRoleNames = await fetchKeycloakRealmRolesForUser(adminToken, keycloakId, realmName);
        if (realmRoleNames.length) {
          keycloakRealmRoles = realmRoleNames;
          logger.info('Enriched SSO roles from Keycloak admin API', {
            userId: keycloakId,
            realm: realmName,
            keycloakRealmRoles
          });
        }
      } catch (e) {
        logger.warn('Keycloak admin role fetch skipped', { error: e.message, keycloakId });
      }
    }

    const existingUser = await query(
      `SELECT su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm,
              COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
       FROM sso_users su
       LEFT JOIN sso_user_roles sur ON su.sso_user_id = sur.sso_user_id
       LEFT JOIN roles r ON sur.role_id = r.role_id
       WHERE su.realm = $1 AND su.keycloak_id = $2 AND su.is_deleted = false
       GROUP BY su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm`,
      [realmName, keycloakId]
    );

    let user;
    if (existingUser.rows.length > 0) {
      const row = existingUser.rows[0];
      const resolvedEmail = resolveSsoUserEmail({
        email,
        username: safeUsername,
        realm: realmName,
        keycloakId,
        fallbackEmail: row.user_email
      });
      await query(
        `UPDATE sso_users
         SET user_name = $1, first_name = $2, last_name = $3, user_email = $4, updated_at = CURRENT_TIMESTAMP
         WHERE sso_user_id = $5`,
        [safeUsername, firstName, lastName, resolvedEmail, row.sso_user_id],
        { isWrite: true }
      );
      user = mapSsoUserRow({
        ...row,
        user_name: safeUsername,
        user_email: resolvedEmail,
        first_name: firstName,
        last_name: lastName
      });
      user.groups = [];
    } else {
      const resolvedEmail = resolveSsoUserEmail({
        email,
        username: safeUsername,
        realm: realmName,
        keycloakId
      });
      if (!String(email || '').trim()) {
        logger.info('SSO user has no Keycloak email; using placeholder', {
          keycloakId,
          realm: realmName,
          userEmail: resolvedEmail
        });
      }

      await query('BEGIN', [], { isWrite: true });

      const userResult = await query(
        `INSERT INTO sso_users (user_name, user_email, first_name, last_name, user_active_status, keycloak_id, realm)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING sso_user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, realm, is_deleted, created_at, updated_at`,
        [safeUsername, resolvedEmail, firstName, lastName, true, keycloakId, realmName],
        { isWrite: true }
      );

      user = mapSsoUserRow(userResult.rows[0]);

      const roleResult = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        ['user'],
        { isWrite: true }
      );

      await query(
        `INSERT INTO sso_user_roles (sso_user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [user.sso_user_id, roleResult.rows[0].role_id],
        { isWrite: true }
      );

      user.roles = [roleResult.rows[0].role_name];
      user.groups = [];

      await query('COMMIT', [], { isWrite: true });
    }

    user.iam_roles = iamRoles;
    user.keycloak_realm_roles = keycloakRealmRoles;
    user.keycloak_client_roles = keycloakClientRoles;
    user.keycloak_realm = realmName;
    user.keycloak_id = keycloakId;

    return user;
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to create/update SSO user from Keycloak', { error: error.message });
    throw error;
  }
};

/**
 * Issue gateway JWT after Keycloak SSO (same shape as local login / finalizeUserLogin).
 */
const finalizeSsoLogin = async (user, tokens, reqMeta = {}, kcOpts = {}) => {
  const kcConfig = getKeycloakConfig(kcOpts);
  const realm = user.realm || kcConfig.realm;
  const existingUserRoles = Array.isArray(user.roles) ? [...user.roles] : [];
  const tbiamRoles = collectTbiamRolesFromUser(user);
  const storedTbiamRoles = (user.roles || []).filter(isTbiamCatalogRoleName);
  const rolesChanged = !tbiamRoleListsEqual(storedTbiamRoles, tbiamRoles);
  const shouldSyncRoles =
    rolesChanged || tbiamRoles.length > 0 || storedTbiamRoles.length > 0;

  if (shouldSyncRoles) {
    if (rolesChanged) {
      logger.info('SSO TB IAM roles changed since last login — updating gateway and RBAC', {
        ssoUserId: user.sso_user_id,
        username: user.user_name,
        previousRoles: normalizeTbiamRoleNameList(storedTbiamRoles),
        currentRoles: tbiamRoles
      });
    }
    try {
      const assigned = await syncKeycloakRolesToSsoUser(
        user.sso_user_id,
        tbiamRoles,
        user.user_name
      );
      user.roles = buildSsoIamRoles(
        existingUserRoles,
        tbiamRoles,
        assigned?.length ? assigned : tbiamRoles
      );
    } catch (e) {
      logger.warn('TB IAM role sync to SSO DB failed', { error: e.message, ssoUserId: user.sso_user_id });
    }
    try {
      await syncSsoRolesToRbacCatalog({
        ssoUserId: user.sso_user_id,
        realm,
        keycloakId: user.keycloak_id,
        username: user.user_name,
        roleNames: tbiamRoles
      });
    } catch (e) {
      logger.warn('TB IAM role sync to RBAC SSO catalog failed', {
        error: e.message,
        ssoUserId: user.sso_user_id,
        realm
      });
    }
  }

  const sessionTimeout = await getRealmSessionLifetimeSeconds({ ...user, realm }, { forceRefresh: true });
  const { session } = await createUserSession(user, reqMeta, {
    sessionLifetimeSeconds: sessionTimeout.seconds
  });
  const sessionPayload = {
    ...user,
    session_id: session.session_id,
    jwt_id: session.jwt_id,
    account_type: 'sso',
    auth_provider: 'keycloak',
    realm,
    keycloak_realm: realm,
    keycloak_realm_roles: user.keycloak_realm_roles || [],
    keycloak_client_roles: user.keycloak_client_roles || {},
    iam_access_token: tokens.access_token,
    iam_refresh_token: tokens.refresh_token || null,
    session_lifetime_seconds: sessionTimeout.seconds
  };

  let rbacCatalogExternalUserProfile = null;
  try {
    const profileBody = await fetchRbacCatalogSsoUserProfile(user.sso_user_id, realm);
    if (profileBody?.success && profileBody.data) {
      rbacCatalogExternalUserProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC catalog profile fetch failed during SSO login', {
      error: e.message,
      username: user.user_name
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
  const mergedRoles = buildSsoIamRoles(user.roles, tbiamRoles);
  sessionPayload.rbac_role_names = tbiamRoles.length ? tbiamRoles : rbacClaims.roleNames;
  sessionPayload.rbac_permissions = rbacClaims.permissions;
  sessionPayload.roles = mergedRoles;
  sessionPayload.iam_roles = tbiamRoles;
  sessionPayload.user_profiles = await loadUserProfilesForAuth(user, 'sso');

  const token = generateToken(sessionPayload);
  const refreshToken = generateRefreshToken(sessionPayload);

  user.keycloak_realm = kcConfig.realm;

  const formattedUser = formatUser({
    ...user,
    roles: resolveDisplayRoleNames({
      userRoles: sessionPayload.roles,
      rbacClaims,
      rbacProfile: rbacCatalogExternalUserProfile
    }),
    iam_roles: sessionPayload.iam_roles,
    rbac_role_names: sessionPayload.rbac_role_names,
    rbac_permissions: sessionPayload.rbac_permissions
  });

  return {
    success: true,
    message: 'SSO login successful',
    account_type: 'sso',
    realm,
    token,
    refreshToken,
    sessionTimeout,
    idToken: tokens.id_token || null,
    keycloakAccessToken: tokens.access_token,
    keycloakRefreshToken: tokens.refresh_token,
    iamAccessToken: tokens.access_token,
    iamRefreshToken: tokens.refresh_token,
    permissions: sessionPayload.rbac_permissions,
    role_name: sessionPayload.rbac_role_names,
    rbacCatalogExternalUserProfile,
    user: formattedUser,
    data: formattedUser,
    user_profiles: sessionPayload.user_profiles,
  };
};

const storePendingSsoResult = (result) => {
  const id = crypto.randomBytes(16).toString('hex');
  pendingSsoSessions.set(id, { result, expiresAt: Date.now() + PENDING_SSO_TTL_MS });
  return id;
};

const consumePendingSsoResult = (pendingId) => {
  const id = String(pendingId || '').trim();
  if (!id) {
    const err = new Error('pending id is required');
    err.status = 400;
    throw err;
  }
  const entry = pendingSsoSessions.get(id);
  if (!entry || entry.expiresAt <= Date.now()) {
    const err = new Error('Invalid or expired SSO pending id');
    err.status = 400;
    throw err;
  }
  pendingSsoSessions.delete(id);
  return entry.result;
};

/**
 * Keycloak SSO login (authorization code)
 */
const keycloakLogin = async (code, reqMeta = {}, options = {}) => {
  try {
    await iamRealmSettingsService.ensureIamRealmCacheFresh();
    const kcOpts = { ...options };
    if (options.state) {
      const decoded = decodeSsoState(options.state);
      if (decoded?.realm) kcOpts.realm = decoded.realm;
      if (decoded?.redirectUri) kcOpts.redirectUri = decoded.redirectUri;
    }
    const kcConfig = getKeycloakConfig(kcOpts);
    const tokens = await exchangeCodeForTokens(code, kcOpts);
    const keycloakUser = await getKeycloakUserInfo(tokens.access_token, kcOpts);
    const user = await createOrUpdateUserFromKeycloak(
      keycloakUser,
      tokens.access_token,
      kcConfig.clientId,
      kcConfig.realm
    );
    const result = await finalizeSsoLogin(user, tokens, reqMeta, kcOpts);

    logger.info('Keycloak SSO login successful', {
      userId: user.user_id,
      email: user.user_email,
      username: user.user_name
    });

    return result;
  } catch (error) {
    logger.error('Failed to process Keycloak SSO login', { error: error.message });
    throw error;
  }
};

/**
 * Refresh Keycloak token
 */
const refreshKeycloakToken = async (refreshToken) => {
  try {
    await iamRealmSettingsService.ensureIamRealmCacheFresh();
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    const response = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak token refreshed successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to refresh Keycloak token', { error: error.message });
    throw error;
  }
};

const getRealmFromIdTokenHint = (idTokenHint) => {
  if (!idTokenHint || String(idTokenHint).trim() === '') return null;
  try {
    const decoded = jwt.decode(String(idTokenHint).trim());
    if (!decoded?.iss) return null;
    return decoded.iss.match(/\/realms\/([^/]+)\/?$/i)?.[1] || null;
  } catch {
    return null;
  }
};

const mergeKeycloakConfigFromIdTokenHint = (config, idTokenHint) => {
  if (!idTokenHint) return config;
  try {
    const decoded = jwt.decode(String(idTokenHint).trim());
    if (!decoded?.iss) return config;
    const issUrl = new URL(decoded.iss);
    const issRealm = decoded.iss.match(/\/realms\/([^/]+)\/?$/i)?.[1];
    return {
      ...config,
      baseUrl: `${issUrl.protocol}//${issUrl.host}`,
      realm: issRealm || config.realm
    };
  } catch {
    return config;
  }
};

const resolveKeycloakLogoutOptions = (options = {}) => {
  const realm =
    options.realm ||
    getRealmFromIdTokenHint(options.idTokenHint) ||
    getDefaultIamRealm();
  let config = getKeycloakConfig({ realm });
  if (options.idTokenHint) {
    config = mergeKeycloakConfigFromIdTokenHint(config, options.idTokenHint);
  }
  return config;
};

/**
 * Browser OIDC logout URL (RP-initiated logout).
 */
const getKeycloakLogoutRedirectUrl = async (options = {}) => {
  await iamRealmSettingsService.ensureIamRealmCacheFresh();
  const postLogoutRedirectUri =
    options.postLogoutRedirectUri ||
    options.post_logout_redirect_uri ||
    process.env.IAM_POST_LOGIN_REDIRECT ||
    process.env.FRONTEND_URL ||
    null;
  const idTokenHint = options.idTokenHint || options.id_token_hint || null;
  const config = resolveKeycloakLogoutOptions({ ...options, idTokenHint });

  const params = new URLSearchParams({
    client_id: config.clientId
  });
  if (postLogoutRedirectUri) {
    params.set('post_logout_redirect_uri', postLogoutRedirectUri);
  }
  if (idTokenHint) {
    params.set('id_token_hint', idTokenHint);
  }

  const logoutUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/logout?${params.toString()}`;
  return {
    logoutUrl,
    url: logoutUrl,
    realm: config.realm,
    clientId: config.clientId
  };
};

/**
 * Revoke Keycloak refresh token (back-channel) for the correct realm/client.
 */
const keycloakLogout = async (refreshToken, options = {}) => {
  if (!refreshToken || String(refreshToken).trim() === '') {
    return { message: 'No Keycloak refresh token provided', skipped: true };
  }

  try {
    await iamRealmSettingsService.ensureIamRealmCacheFresh();
    const config = resolveKeycloakLogoutOptions(options);
    const logoutUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/logout`;

    await axios.post(
      logoutUrl,
      new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret || '',
        refresh_token: refreshToken
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
        httpsAgent,
        validateStatus: (status) => status < 500
      }
    );

    logger.info('Keycloak logout successful', { realm: config.realm });
    return { message: 'Logout successful', realm: config.realm };
  } catch (error) {
    logger.warn('Keycloak back-channel logout failed (non-fatal)', {
      error: error.message,
      status: error.response?.status
    });
    return { message: 'Keycloak logout attempted', ok: false, error: error.message };
  }
};

/**
 * Revoke gateway JWT session from Authorization header (best-effort).
 */
const revokeGatewaySessionFromAuthHeader = async (authHeader) => {
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) return false;
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
    if (decoded.user_id && decoded.session_id) {
      const accountType =
        decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak' ? 'sso' : 'local';
      const userId =
        accountType === 'sso' ? decoded.sso_user_id || decoded.user_id : decoded.user_id;
      await revokeUserSession(userId, decoded.session_id, accountType);
      return true;
    }
  } catch (e) {
    logger.warn('Gateway session revoke on SSO logout skipped', { error: e.message });
  }
  return false;
};

/**
 * Keycloak ROPC (Resource Owner Password Credentials) login
 */
const keycloakRopcLogin = async (username, password, reqMeta = {}) => {
  try {
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    // Request access token using ROPC flow
    const tokenResponse = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'password',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      username: username,
      password: password,
      scope: 'openid profile email'
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 30000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    const tokens = tokenResponse.data;
    logger.info('Keycloak ROPC tokens obtained successfully');

    const keycloakUser = await getKeycloakUserInfo(tokens.access_token, { realm: config.realm });
    const user = await createOrUpdateUserFromKeycloak(
      keycloakUser,
      tokens.access_token,
      config.clientId,
      config.realm
    );
    const result = await finalizeSsoLogin(user, tokens, reqMeta, { realm: config.realm });

    logger.info('Keycloak ROPC login successful', {
      userId: user.user_id,
      email: user.user_email,
      username: user.user_name,
      rbacCatalogProfileAvailable: !!result.rbacCatalogExternalUserProfile
    });

    return {
      ...result,
      message: 'ROPC login successful',
      tbpamToken: null
    };
  } catch (error) {
    logger.error('Failed to process Keycloak ROPC login', {
      error: error.message,
      username: username
    });

    // Handle specific Keycloak errors
    if (error.response?.status === 401) {
      const err = new Error('Invalid username or password');
      err.status = 401;
      throw err;
    } else if (error.response?.status === 400) {
      const err = new Error('Invalid request or user credentials');
      err.status = 400;
      throw err;
    }

    throw error;
  }
};

/**
 * Get all roles
 */
const getAllRoles = async () => {
  try {
    const sql = `
      SELECT role_id, role_name
      FROM roles
      ORDER BY role_id ASC
    `;
    const result = await query(sql);
    console.log("result.rows in getAllRoles>>>>>>>", result.rows);
    logger.debug('All roles retrieved from database', {
      roleCount: result.rows?.length || 0
    });
    return { roles: result.rows };
  } catch (error) {
    logger.error('Failed to get all roles from database', { error: error.message });
    throw error;
  }
};

/**
 * User registration
 */


// ==============================
// PLATFORM LICENSE CHECK (LOCKED)
// ==============================
const buildLicenseLimitError = (isAdmin) => {
  const err = new Error(isAdmin ? 'Admin license limit exceeded' : 'User license limit exceeded');
  err.status = 403;
  err.code = isAdmin ? 'ADMIN_LICENSE_LIMIT_EXCEEDED' : 'USER_LICENSE_LIMIT_EXCEEDED';
  return err;
};

const assertPlatformLicenseForRegistration = async (client, isAdmin) => {
  const usersCountResult = await client.query(
    `SELECT COUNT(*)::INT AS total_users FROM users`
  );

  if ((usersCountResult.rows?.[0]?.total_users || 0) === 0) {
    return { skipLicenseUpdate: true };
  }

  const licenseResult = await client.query(
    `SELECT max_admins, current_admins, max_users, current_users
     FROM platform_license
     WHERE status IN ('active','validated')
     LIMIT 1
     FOR UPDATE`
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    throw err;
  }

  const {
    max_admins,
    current_admins,
    max_users,
    current_users
  } = licenseResult.rows[0];

  if (isAdmin) {
    if (max_admins !== null && current_admins >= max_admins) {
      throw buildLicenseLimitError(true);
    }
  } else if (max_users !== null && current_users >= max_users) {
    throw buildLicenseLimitError(false);
  }

  return { skipLicenseUpdate: false };
};

const incrementPlatformLicenseUsage = async (client, isAdmin) => {
  const column = isAdmin ? 'current_admins' : 'current_users';
  await client.query(
    `UPDATE platform_license
     SET ${column} = ${column} + 1,
         updated_at = CURRENT_TIMESTAMP
     WHERE status IN ('active','validated')`
  );

  logger.info('Platform license usage incremented', {
    licenseBucket: isAdmin ? 'admin' : 'user',
    column
  });
};

const decrementPlatformLicenseUsage = async (isAdmin, licenseId = null) => {
  const column = isAdmin ? 'current_admins' : 'current_users';
  const sql = licenseId
    ? `UPDATE platform_license
       SET ${column} = GREATEST(${column} - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`
    : `UPDATE platform_license
       SET ${column} = GREATEST(${column} - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE status IN ('active','validated')`;

  await query(sql, licenseId ? [licenseId] : [], { isWrite: true });
};

/**
 * Enforce license limits when a user receives their first role (e.g. LDAP user after update).
 */
const assertPlatformLicenseSlotAvailable = async (isAdmin) => {
  const licenseResult = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [],
    { isWrite: true }
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  const lic = licenseResult.rows[0];

  if (isAdmin) {
    if (lic.max_admins != null && lic.current_admins >= lic.max_admins) {
      throw buildLicenseLimitError(true);
    }
  } else if (lic.max_users != null && lic.current_users >= lic.max_users) {
    throw buildLicenseLimitError(false);
  }

  return lic;
};

const fetchUserRoleNames = async (userId) => {
  const { rows } = await query(
    `SELECT r.role_name
     FROM user_roles ur
     INNER JOIN roles r ON r.role_id = ur.role_id
     WHERE ur.user_id = $1`,
    [userId]
  );
  return rows.map((row) => row.role_name);
};

const resolveIsAdminFromRoles = async (roles = []) => {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  const { isAdmin } = await getUserTypeFromRoles(roles);
  return isAdmin;
};

/**
 * When admin ↔ non-admin role changes, enforce platform_license limits (same rules as create user)
 * and return the locked license row for follow-up counter updates.
 */
const assertPlatformLicenseForRoleChange = async (wasAdmin, willBeAdmin) => {
  if (wasAdmin === willBeAdmin) return null;

  const result = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [],
    { isWrite: true }
  );

  if (result.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  const lic = result.rows[0];

  if (!wasAdmin && willBeAdmin) {
    if (lic.max_admins != null && lic.current_admins >= lic.max_admins) {
      const err = new Error('Admin limit reached');
      err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      err.code = 'PLATFORM_ADMIN_LIMIT_REACHED';
      err.details = { current_admins: lic.current_admins, max_admins: lic.max_admins };
      throw err;
    }
  } else if (wasAdmin && !willBeAdmin) {
    if (lic.max_users != null && lic.current_users >= lic.max_users) {
      const err = new Error('User limit reached');
      err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      err.code = 'PLATFORM_USER_LIMIT_REACHED';
      err.details = { current_users: lic.current_users, max_users: lic.max_users };
      throw err;
    }
  }

  return lic;
};

const adjustPlatformLicenseAfterRoleChange = async (licenseRow, wasAdmin, willBeAdmin) => {
  if (!licenseRow || wasAdmin === willBeAdmin) return;

  if (!wasAdmin && willBeAdmin) {
    await query(
      `UPDATE platform_license
       SET current_admins = current_admins + 1,
           current_users = GREATEST(current_users - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [licenseRow.id],
      { isWrite: true }
    );
  } else if (wasAdmin && !willBeAdmin) {
    await query(
      `UPDATE platform_license
       SET current_admins = GREATEST(current_admins - 1, 0),
           current_users = current_users + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [licenseRow.id],
      { isWrite: true }
    );
  }
};


// ==============================
// REGISTER USER (FINAL)
// ==============================
const registerUser = async (userData) => {
  try {
    let {
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id
    } = userData;

    const skipTbpamSync = Boolean(userData?.skipTbpamSync);

    // ==============================
    // DEFAULTS
    // ==============================
    if (!groups || groups.length === 0) groups = [];
    if (!roles || roles.length === 0) roles = ['user'];

    // ==============================
    // DUPLICATE CHECKS
    // ==============================
    const dupUser = await query(
      `SELECT 1 FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
      [username]
    );
    if (dupUser.rowCount > 0) {
      const err = new Error('Username already exists');
      err.status = 409;
      throw err;
    }

    const dupEmail = await query(
      `SELECT 1 FROM users WHERE user_email = $1 AND is_deleted = false LIMIT 1`,
      [email]
    );
    if (dupEmail.rowCount > 0) {
      const err = new Error('Email already exists');
      err.status = 409;
      throw err;
    }

    // ==============================
    // PASSWORD VALIDATION
    // ==============================
    const policyError = await validatePassword(password, username, email, []);
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }

    // Hash once and only persist the hash in the DB transaction below.
    const hashedPassword = await hashPassword(password);
    const { isAdmin } = await getUserTypeFromRoles(roles);

    const primaryPool = await getPrimaryDatabase();
    const client = await primaryPool.connect();

    try {
      // User creation + role assignment + license usage update must be atomic.
      await client.query('BEGIN');

      const licenseState = await assertPlatformLicenseForRegistration(client, isAdmin);

      const existingDeleted = await client.query(
        `SELECT user_id FROM users WHERE user_email = $1 AND is_deleted = true LIMIT 1`,
        [email]
      );

      let user;
      let userId;

      // Restore soft-deleted user if same email exists; otherwise create new row.
      if (existingDeleted.rowCount > 0) {
        const updateUserQuery = `
          UPDATE users 
          SET user_name = $1,
              password = $2,
              user_contact = $3,
              first_name = $4,
              last_name = $5,
              user_active_status = $6,
              is_deleted = false,
              updated_at = CURRENT_TIMESTAMP,
              admin_id = $8
          WHERE user_email = $7 AND is_deleted = true
          RETURNING *;
        `;

        const userResult = await client.query(updateUserQuery, [
          username,
          hashedPassword,
          user_contact,
          first_name,
          last_name,
          user_active_status,
          email,
          admin_id
        ]);

        user = userResult.rows[0];
        userId = user.user_id;

        // Rebuild role/group mappings from the incoming payload.
        await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId]);
      } else {
        const insertUserQuery = `
          INSERT INTO users 
          (user_name, user_email, password, user_contact, first_name, last_name, user_active_status, admin_id, realm)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'local')
          RETURNING *;
        `;

        const userResult = await client.query(insertUserQuery, [
          username,
          email,
          hashedPassword,
          user_contact,
          first_name,
          last_name,
          user_active_status,
          admin_id
        ]);

        user = userResult.rows[0];
        userId = user.user_id;
      }

      const userGroups = [];
      const userRoles = [];

      // Ensure roles exist, then map role IDs to this user.
      for (const roleName of roles) {
        const roleResult = await client.query(
          `INSERT INTO roles (role_name)
           VALUES ($1)
           ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
           RETURNING role_id, role_name`,
          [roleName]
        );

        const roleId = roleResult.rows[0].role_id;

        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [userId, roleId]
        );

        userRoles.push(roleName);
      }

      // Increment license counters only when policy requires it.
      if (!licenseState.skipLicenseUpdate) {
        await incrementPlatformLicenseUsage(client, isAdmin);
      }

      await client.query('COMMIT');

      if (!skipTbpamSync) {
        await createTbpamUserSafe({
          username,
          email,
          password,
          disabled: user_active_status === false
        });
      }

      user.roles = userRoles;
      user.groups = userGroups;

      // Create immediate authenticated session for the newly registered user.
      const sessionTimeout = await getRealmSessionLifetimeSeconds(user, { forceRefresh: true });
      const { session } = await createUserSession(
        user,
        {
          deviceInfo: userData.deviceInfo || null,
          ipAddress: userData.ipAddress || null
        },
        { sessionLifetimeSeconds: sessionTimeout.seconds }
      );
      const sessionPayload = {
        ...user,
        session_id: session.session_id,
        jwt_id: session.jwt_id,
        session_lifetime_seconds: sessionTimeout.seconds
      };

      const token = generateToken(sessionPayload);
      const refreshToken = generateRefreshToken(sessionPayload);

      return {
        message: 'User created successfully',
        token,
        refreshToken,
        sessionTimeout,
        user: formatUser(user)
      };
    } catch (error) {
      // Best-effort rollback to avoid masking the original failure.
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      // Always release DB client back to pool.
      client.release();
    }

  } catch (error) {
    logger.error('Failed to register user', {
      error: error.message,
      email: userData?.email,
      username: userData?.username
    });

    throw error;
  }
};

// const platformLicenseMiddleware = async (roles = []) => {
//   const result = await query(
//     `SELECT max_admins, current_admins, max_users, current_users
//      FROM platform_license
//      WHERE status IN ('active','validated')
//      LIMIT 1`
//   );

//   if (result.rowCount === 0) {
//     const err = new Error('No active platform license found');
//     err.status = 403;
//     throw err;
//   }

//   const {
//     max_admins,
//     current_admins,
//     max_users,
//     current_users
//   } = result.rows[0];

//   const isAdmin = roles && roles.includes('admin');

//   if (isAdmin) {
//     if (max_admins !== null && current_admins >= max_admins) {
//       const err = new Error('Admin limit exceeded');
//       err.status = 403;
//       throw err;
//     }
//   } else {
//     if (max_users !== null && current_users >= max_users) {
//       const err = new Error('User limit exceeded');
//       err.status = 403;
//       throw err;
//     }
//   }
// };
// const registerUser = async (userData) => {
//   try {
//     let {
//       username,
//       email,
//       password,
//       user_contact,
//       first_name,
//       last_name,
//       user_active_status,
//       groups,
//       roles,
//       admin_id
//     } = userData;
//     platformLicenseMiddleware(roles);
//     console.log('userData', userData);
//     if (!groups || groups.length === 0) groups = [];
//     if (!roles || roles.length === 0) roles = ['user'];

//     const dupUser = await query(`SELECT 1 FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`, [username]);
//     if (dupUser.rowCount > 0) {
//       const err = new Error('Username already exists');
//       err.status = 409;
//       throw err;
//     }

//     const dupEmail = await query(`SELECT 1 FROM users WHERE user_email = $1 AND is_deleted = false LIMIT 1`, [email]);
//     if (dupEmail.rowCount > 0) {
//       const err = new Error('Email already exists');
//       err.status = 409;
//       throw err;
//     }

//     const policyError = await validatePassword(password, username, email, []);
//     if (policyError) {
//       const err = new Error(policyError);
//       err.status = 400;
//       throw err;
//     }

//     const hashedPassword = await hashPassword(password);

//     await query('BEGIN', [], { isWrite: true });

//     const existingDeleted = await query(
//       `SELECT user_id FROM users WHERE user_email = $1 AND is_deleted = true LIMIT 1`,
//       [email]
//     );

//     let user;
//     let userId;
//     if (existingDeleted.rowCount > 0) {
//       const updateUserQuery = `
//         UPDATE users 
//         SET user_name = $1, password = $2, user_contact = $3, first_name = $4, 
//             last_name = $5, user_active_status = $6, is_deleted = false, 
//             updated_at = CURRENT_TIMESTAMP, admin_id = $8 

//         WHERE user_email = $7 AND is_deleted = true
//         RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
//       `;
//       const userResult = await query(updateUserQuery, [
//         username,
//         hashedPassword,
//         user_contact,
//         first_name,
//         last_name,
//         user_active_status,
//         email,
//         admin_id
//       ], { isWrite: true });
//       user = userResult.rows[0];
//       userId = user.user_id;
//       await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });
//       await query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId], { isWrite: true });
//     } else {
//       const insertUserQuery = `
//         INSERT INTO users (user_name, user_email, password, user_contact, first_name, last_name, user_active_status, admin_id)
//         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
//         RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
//       `;
//       const userResult = await query(insertUserQuery, [
//         username,
//         email,
//         hashedPassword,
//         user_contact,
//         first_name,
//         last_name,
//         user_active_status,
//         admin_id
//       ], { isWrite: true });
//       user = userResult.rows[0];
//       userId = user.user_id;
//     }

//     const userGroups = [];
//     const userRoles = [];

//     if (groups.length > 0) {
//       for (const groupName of groups) {
//         const groupInsert = `
//           INSERT INTO role_groups (group_name)
//           VALUES ($1)
//           ON CONFLICT (group_name) DO UPDATE SET group_name = EXCLUDED.group_name
//           RETURNING group_id, group_name;
//         `;
//         const groupResult = await query(groupInsert, [groupName], { isWrite: true });
//         const groupId = groupResult.rows[0].group_id;
//         userGroups.push(groupResult.rows[0].group_name);
//         await query(`INSERT INTO user_role_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, groupId], { isWrite: true });
//         for (const roleName of roles) {
//           const roleResult = await query(
//             `INSERT INTO roles (role_name)
//              VALUES ($1)
//              ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
//              RETURNING role_id, role_name;`,
//             [roleName],
//             { isWrite: true }
//           );
//           const roleId = roleResult.rows[0].role_id;
//           await query(`INSERT INTO role_group_mappings (group_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [groupId, roleId], { isWrite: true });
//           await query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, roleId], { isWrite: true });
//           if (!userRoles.includes(roleResult.rows[0].role_name)) userRoles.push(roleResult.rows[0].role_name);
//         }
//       }
//     } else {
//       for (const roleName of roles) {
//         const roleResult = await query(
//           `INSERT INTO roles (role_name)
//            VALUES ($1)
//            ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
//            RETURNING role_id, role_name;`,
//           [roleName],
//           { isWrite: true }
//         );
//         const roleId = roleResult.rows[0].role_id;
//         await query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, roleId], { isWrite: true });
//         if (!userRoles.includes(roleResult.rows[0].role_name)) userRoles.push(roleResult.rows[0].role_name);
//       }
//     }

//     // Keep platform license usage in sync for every successful active user creation/restoration.
//     await query(
//       `UPDATE platform_license
//        SET current_users = current_users + 1,
//            updated_at = CURRENT_TIMESTAMP`,
//       [],
//       { isWrite: true }
//     );

//     await query('COMMIT', [], { isWrite: true });

//     user.groups = userGroups;
//     user.roles = userRoles;

//     const token = generateToken(user);
//     const refreshToken = generateRefreshToken(user);

//     logger.info('User registered successfully', {
//       userId: user.user_id,
//       email: user.user_email,
//       username: user.user_name
//     });

//     return {
//       message: 'User created successfully',
//       token,
//       refreshToken,
//       user: formatUser(user)
//     };
//   } catch (error) {
//     await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
//     logger.error('Failed to register user', {
//       error: error.message,
//       email: userData?.email,
//       username: userData?.username
//     });
//     throw error;
//   }
// };

/**
 * User login
 */

const createUserSession = async (user, reqMeta = {}, sessionOptions = {}) => {
  const jwtId = crypto.randomUUID();
  const sessionLifetimeSeconds =
    sessionOptions.sessionLifetimeSeconds ?? getSessionLifetimeSeconds();
  const sso = isSsoAccount(user);

  await query('BEGIN', [], { isWrite: true });
  try {
    if (sso) {
      await trimActiveSessionsForNewLogin(user.sso_user_id, 'sso');

      const sessionResult = await query(
        `INSERT INTO sso_user_sessions (
           sso_user_id, jwt_id, device_info, ip_address, is_active, revoked, expires_at
         )
         VALUES ($1, $2, $3, $4, true, false, CURRENT_TIMESTAMP + make_interval(secs => $5::double precision))
         RETURNING *`,
        [
          user.sso_user_id,
          jwtId,
          reqMeta.deviceInfo || null,
          reqMeta.ipAddress || null,
          sessionLifetimeSeconds
        ],
        { isWrite: true }
      );

      await query('COMMIT', [], { isWrite: true });
      return { session: sessionResult.rows[0], jwtId };
    }

    await trimActiveSessionsForNewLogin(user.user_id, 'local');

    const sessionResult = await query(
      `INSERT INTO user_sessions (
         user_id, jwt_id, device_info, ip_address, is_active, revoked, expires_at
       )
       VALUES ($1, $2, $3, $4, true, false, CURRENT_TIMESTAMP + make_interval(secs => $5::double precision))
       RETURNING *`,
      [
        user.user_id,
        jwtId,
        reqMeta.deviceInfo || null,
        reqMeta.ipAddress || null,
        sessionLifetimeSeconds
      ],
      { isWrite: true }
    );

    await query('COMMIT', [], { isWrite: true });
    return { session: sessionResult.rows[0], jwtId };
  } catch (err) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => {});
    throw err;
  }
};

const revokeUserSession = async (userId, sessionId, accountType = 'local') => {
  const table = accountType === 'sso' ? 'sso_user_sessions' : 'user_sessions';
  const userCol = accountType === 'sso' ? 'sso_user_id' : 'user_id';
  await query(
    `UPDATE ${table}
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE ${userCol} = $1::uuid
       AND session_id = $2::uuid`,
    [userId, sessionId],
    { isWrite: true }
  );
};

/**
 * Revoke all active CyberSIO gateway sessions for a user (local or SSO).
 * SSO users also trigger TBIAM logout-all when keycloak_id is available.
 */
const revokeAllUserSessions = async (userId) => {
  const normalizedUserId = String(userId || '').trim();
  if (!normalizedUserId) {
    const err = new Error('User ID is required');
    err.status = 400;
    throw err;
  }

  const localUser = await query(
    `SELECT user_id
     FROM users
     WHERE user_id = $1::uuid
       AND is_deleted = false
     LIMIT 1`,
    [normalizedUserId]
  );

  if (localUser.rowCount > 0) {
    const revokeResult = await query(
      `UPDATE user_sessions
       SET is_active = false,
           revoked = true,
           last_seen = CURRENT_TIMESTAMP
       WHERE user_id = $1::uuid
         AND is_active = true
         AND revoked = false`,
      [normalizedUserId],
      { isWrite: true }
    );

    logger.info('Revoked all local user sessions', {
      userId: normalizedUserId,
      revokedSessions: revokeResult.rowCount
    });

    return {
      message: 'All sessions revoked successfully',
      userId: normalizedUserId,
      accountType: 'local',
      revokedSessions: revokeResult.rowCount
    };
  }

  const ssoUser = await query(
    `SELECT sso_user_id, keycloak_id, realm
     FROM sso_users
     WHERE sso_user_id = $1::uuid
       AND is_deleted = false
     LIMIT 1`,
    [normalizedUserId]
  );

  if (ssoUser.rowCount === 0) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const { keycloak_id: keycloakId, realm } = ssoUser.rows[0];

  const revokeResult = await query(
    `UPDATE sso_user_sessions
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE sso_user_id = $1::uuid
       AND is_active = true
       AND revoked = false`,
    [normalizedUserId],
    { isWrite: true }
  );

  let keycloakLogout = null;
  if (keycloakId) {
    try {
      keycloakLogout = await tbiamIntegration.logoutAllSessions(
        keycloakId,
        {},
        realm ? { realm } : {}
      );
    } catch (error) {
      logger.warn('TBIAM logout all sessions failed (gateway sessions still revoked)', {
        userId: normalizedUserId,
        keycloakId,
        realm,
        error: error.message
      });
      keycloakLogout = { ok: false, error: error.message };
    }
  }

  logger.info('Revoked all SSO user sessions', {
    userId: normalizedUserId,
    revokedSessions: revokeResult.rowCount,
    keycloakId: keycloakId || null
  });

  return {
    message: 'All sessions revoked successfully',
    userId: normalizedUserId,
    accountType: 'sso',
    revokedSessions: revokeResult.rowCount,
    keycloakLogout
  };
};

/**
 * After password validation, gate CyberSIO MFA (local/LDAP only).
 */
const gateMfaIfRequired = async (user, credentials, loginOptions = {}) => {
  const mfaUser = await mfaService.getUserForMfaGate(user.user_id);
  if (!mfaUser) {
    return null;
  }

  const decision = await mfaService.evaluatePostPasswordAuth({
    user: mfaUser,
    authProvider: loginOptions.useLdap ? 'ldap' : 'local',
    credentials,
    loginOptions,
  });

  if (!decision.required) {
    return null;
  }

  if (decision.enrollmentRequired) {
    return {
      message: 'MFA enrollment required',
      mfaEnrollmentRequired: true,
      mfaRequired: false,
      mfaPurpose: decision.mfaPurpose,
      mfaToken: decision.mfaToken,
    };
  }

  return {
    message: 'MFA verification required',
    mfaRequired: true,
    mfaEnrollmentRequired: false,
    mfaPurpose: decision.mfaPurpose,
    mfaToken: decision.mfaToken,
  };
};

/**
 * Issue JWT session tokens after successful authentication (local, LDAP, or SSO-provisioned).
 */
const finalizeUserLogin = async (user, credentials, options = {}) => {
  const { useLdap = false, tbpamToken = null, tbpamresponse = null } = options;

  const sessionMeta = {
    deviceInfo: credentials.deviceInfo || null,
    ipAddress: credentials.ipAddress || null
  };
  const sessionTimeout = await getRealmSessionLifetimeSeconds(
    {
      ...user,
      realm: user.realm || credentials.realm || user.keycloak_realm
    },
    { forceRefresh: true }
  );
  const { session } = await createUserSession(user, sessionMeta, {
    sessionLifetimeSeconds: sessionTimeout.seconds
  });
  const sessionPayload = {
    ...user,
    session_id: session.session_id,
    jwt_id: session.jwt_id,
    session_lifetime_seconds: sessionTimeout.seconds
  };

  let rbacCatalogExternalUserProfile = null;
  try {
    const externalUserId = credentials.username || user.user_name;
    const profileBody = await fetchRbacCatalogExternalUserProfile(externalUserId);
    if (profileBody?.success && profileBody.data) {
      rbacCatalogExternalUserProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC catalog external user profile fetch failed during login', {
      error: e.message,
      username: user.user_name
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
  const mergedRoles = expandEquivalentRoles(mergeRoleNames(user.roles, rbacClaims.roleNames));
  sessionPayload.rbac_role_names = rbacClaims.roleNames;
  sessionPayload.rbac_permissions = rbacClaims.permissions;
  sessionPayload.roles = mergedRoles;
  sessionPayload.iam_roles = expandEquivalentRoles(mergeRoleNames(user.iam_roles, mergedRoles));
  sessionPayload.user_profiles = await loadUserProfilesForAuth(user, 'local');

  const token = generateToken(sessionPayload);
  const refreshToken = generateRefreshToken(sessionPayload);

  logger.info('User logged in successfully', {
    userId: user.user_id,
    adminId: user.admin_id,
    email: user.user_email,
    username: user.user_name,
    useLdap,
    sessionTimeout,
    tbpamTokenAvailable: !!tbpamToken,
    rbacCatalogProfileAvailable: !!rbacCatalogExternalUserProfile
  });

  const responseUser = formatUser({
    ...user,
    roles: resolveDisplayRoleNames({
      userRoles: mergedRoles,
      rbacClaims,
      rbacProfile: rbacCatalogExternalUserProfile
    }),
    iam_roles: sessionPayload.iam_roles
  });

  return {
    message: 'Login successful',
    token,
    refreshToken,
    sessionTimeout,
    tbpamToken,
    rbacCatalogExternalUserProfile,
    user: responseUser,
    tbpamresponse,
    user_profiles: sessionPayload.user_profiles,
  };
};

/**
 * Normalize TBPAM getAuthToken body so finalizeUserLogin always has
 * tbpamresponse.authToken for the CyberSIO UI localStorage path.
 */
const resolveTbpamLoginBundle = (tbpamresponse) => {
  const authToken = extractTbpamAuthToken(tbpamresponse);
  if (!authToken) {
    return { tbpamToken: null, tbpamresponse: tbpamresponse || null };
  }
  const normalized =
    tbpamresponse && typeof tbpamresponse === 'object'
      ? { ...tbpamresponse, authToken }
      : { authToken, status: 200 };
  return { tbpamToken: normalized, tbpamresponse: normalized };
};

const fetchTbpamLoginBundle = async (credentials) => {
  const username = credentials.username || credentials.email;
  const tbpamresponse = await getTbpamToken(username, credentials.password, {
    guacTotp: credentials.guacTotp,
    forwardedFor: credentials.tbpamForwardedFor,
    nonFatal: true
  });
  return resolveTbpamLoginBundle(tbpamresponse);
};

/**
 * LDAP-only login entry point (also used when useLdap=true on /api/auth/login).
 */
const loginLdapUser = async (credentials) => {
  if (!isLdapAuthConfigured()) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  const loginUsername = credentials.username || credentials.email;
  const user = await ldapAuthService.authenticateLdapUser({
    username: loginUsername,
    password: credentials.password,
    ldapProviderId: credentials.ldapProviderId,
    email: credentials.email
  });

  const { tbpamToken, tbpamresponse } = await fetchTbpamLoginBundle(credentials);

  const mfaBlock = await gateMfaIfRequired(user, credentials, {
    useLdap: true,
    tbpamToken,
    tbpamresponse,
  });
  if (mfaBlock) {
    return mfaBlock;
  }

  return finalizeUserLogin(user, credentials, { useLdap: true, tbpamToken, tbpamresponse });
};

const loginUser = async (credentials) => {
  try {
    const { username, password, useLdap } = credentials;
    let user;
    let tbpamToken = null;
    let tbpamresponse = null;

    if (useLdap) {
      return loginLdapUser(credentials);
    }

    {
      ({ tbpamToken, tbpamresponse } = await fetchTbpamLoginBundle(credentials));

      const userResult = await query(
        `SELECT 
            u.user_id, 
            u.user_name, 
            u.user_email, 
            u.password,
            u.user_active_status,
            u.admin_id,
            u.realm,
            COALESCE(
              array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
              '{}'::text[]
            ) AS groups,
            COALESCE(
              array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
              '{}'::text[]
            ) AS roles
         FROM users u
         LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
         LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
         LEFT JOIN user_roles ur ON u.user_id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.role_id
         WHERE u.user_name = $1 AND u.is_deleted = false
         GROUP BY u.user_id, u.user_name, u.user_email, u.password, u.user_active_status, u.admin_id, u.realm`,
        [username]
      );

      user = userResult.rows[0];
      if (!user) {
        const err = new Error('Invalid username or password');
        err.status = 404;
        throw err;
      }

      const passwordOk = await verifyStoredPassword(password, user.password);
      if (!passwordOk) {
        const err = new Error('Invalid username or password');
        err.status = 400;
        throw err;
      }

      if (!user.user_active_status) {
        const err = new Error('User account is inactive');
        err.status = 403;
        throw err;
      }

      if (!isBcryptHash(user.password)) {
        try {
          const upgraded = await hashPassword(password);
          await query(
            `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
            [upgraded, user.user_id],
            { isWrite: true }
          );
        } catch (e) {
          logger.warn('Failed to upgrade legacy password hash on login', {
            userId: user.user_id,
            error: e.message
          });
        }
      }
    }

    const mfaBlock = await gateMfaIfRequired(user, credentials, {
      useLdap: false,
      tbpamToken,
      tbpamresponse,
    });
    if (mfaBlock) {
      return mfaBlock;
    }

    return finalizeUserLogin(user, credentials, { useLdap: false, tbpamToken, tbpamresponse });
  } catch (error) {
    logger.error('Failed to login user', {
      error: error.message,
      email: credentials.email,
      useLdap: credentials.useLdap || false
    });
    throw error;
  }
};

/**
 * User logout
 */
const logoutUser = async (token) => {
  try {
    const authUrl = await getAuthServiceUrl();

    const response = await axios.post(`${authUrl}/api/auth/logout`, {}, {
      headers: {
        'Authorization': `Bearer ${token}`
      },
      timeout: 5000
    });

    logger.info('User logged out successfully');

    return response.data;
  } catch (error) {
    logger.error('Failed to logout user', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Refresh authentication token
 */
const refreshToken = async (refreshTokenStr, authToken) => {
  try {
    if (!refreshTokenStr) {
      const err = new Error('Refresh token required');
      err.status = 401;
      throw err;
    }

    const decoded = jwt.verify(refreshTokenStr, process.env.JWT_REFRESH_SECRET || 'refreshsecretkey');

    const sessionId = decoded.session_id;
    const jwtId = decoded.jwt_id;
    const accountType = resolveAccountTypeFromToken(decoded);
    const userId = resolveUserIdFromToken(decoded, accountType);
    if (!userId || !sessionId || !jwtId) {
      const err = new Error('Invalid refresh token');
      err.status = 401;
      throw err;
    }

    const sessionStillValid = await isRefreshTokenSessionValid(
      userId,
      sessionId,
      jwtId,
      accountType
    );
    if (!sessionStillValid) {
      const err = new Error('Session is no longer active');
      err.status = 401;
      throw err;
    }

    const user = await loadUserAccountById(userId, accountType);
    if (!user) {
      const err = new Error('User not found');
      err.status = 401;
      throw err;
    }

    if (!user.user_active_status) {
      const err = new Error('User account is inactive');
      err.status = 403;
      throw err;
    }

    await touchUserSession(userId, sessionId, accountType);

    const remainingSessionSeconds = await getSessionRemainingSeconds(
      userId,
      sessionId,
      accountType
    );
    if (remainingSessionSeconds < 1) {
      const err = new Error('Session has expired');
      err.status = 401;
      throw err;
    }

    let accessDecoded = {};
    if (authToken) {
      try {
        accessDecoded = jwt.verify(authToken, process.env.JWT_SECRET || 'supersecretkey');
      } catch (_) {
        accessDecoded = {};
      }
    }

    let rbacCatalogExternalUserProfile = null;
    try {
      if (accountType === 'sso') {
        const profileBody = await fetchRbacCatalogSsoUserProfile(
          user.sso_user_id || user.user_id,
          user.realm || accessDecoded.realm || accessDecoded.keycloak_realm
        );
        if (profileBody?.success && profileBody.data) {
          rbacCatalogExternalUserProfile = profileBody.data;
        }
      } else {
        const profileBody = await fetchRbacCatalogExternalUserProfile(user.user_name);
        if (profileBody?.success && profileBody.data) {
          rbacCatalogExternalUserProfile = profileBody.data;
        }
      }
    } catch (e) {
      logger.warn('RBAC catalog profile fetch failed during token refresh', {
        error: e.message,
        userId: user.user_id,
        accountType
      });
    }

    const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
    const mergedRoles = expandEquivalentRoles(
      mergeRoleNames(
        mergeRoleNames(user.roles, accessDecoded.roles),
        rbacClaims.roleNames
      )
    );
    const iamRoles = expandEquivalentRoles(
      mergeRoleNames(
        mergeRoleNames(user.iam_roles, accessDecoded.iam_roles),
        mergedRoles
      )
    );
    const rbacRoleNames = rbacClaims.roleNames.length
      ? rbacClaims.roleNames
      : (accessDecoded.role_name || accessDecoded.rbac_role_names || []);
    const rbacPermissions = rbacClaims.permissions.length
      ? rbacClaims.permissions
      : (accessDecoded.permissions || accessDecoded.rbac_permissions || []);

    const sessionPayload = {
      ...user,
      session_id: sessionId,
      jwt_id: jwtId,
      account_type: accountType,
      auth_provider: accountType === 'sso' ? 'keycloak' : null,
      realm: user.realm || accessDecoded.realm || accessDecoded.keycloak_realm || null,
      roles: mergedRoles,
      iam_roles: iamRoles,
      rbac_role_names: rbacRoleNames,
      rbac_permissions: rbacPermissions,
      keycloak_realm_roles:
        accessDecoded.keycloak_realm_roles || user.keycloak_realm_roles || [],
      keycloak_client_roles:
        accessDecoded.keycloak_client_roles || user.keycloak_client_roles || {},
      session_lifetime_seconds: remainingSessionSeconds
    };

    if (accountType === 'sso') {
      sessionPayload.user_profiles = Array.isArray(accessDecoded.user_profiles)
        ? accessDecoded.user_profiles
        : [];
    } else {
      sessionPayload.user_profiles = await loadUserProfilesForAuth(user, accountType);
    }

    const newToken = generateToken(sessionPayload);
    const newRefreshToken = generateRefreshToken(sessionPayload);

    logger.info('Token refreshed successfully', { userId: user.user_id });

    const responseUser = formatUser({
      ...user,
      roles: resolveDisplayRoleNames({
        userRoles: mergedRoles,
        rbacClaims,
        rbacProfile: rbacCatalogExternalUserProfile
      }),
      iam_roles: iamRoles
    });

    return {
      message: 'Token refreshed successfully',
      token: newToken,
      refreshToken: newRefreshToken,
      user: responseUser,
      user_profiles: sessionPayload.user_profiles,
    };
  } catch (error) {
    console.log("errror in refreshToken:::::", error);
    
    logger.error('Failed to refresh token', { error: error.message });
    if (error.status) {
      throw error;
    }
    const err = new Error('Invalid refresh token');
    err.status = 403;
    throw err;
  }
};

/**
 * Change password
 */
const changePassword = async (token, oldPassword, newPassword) => {
  try {
    const authHeader = (token || '').replace('Bearer ', '');
    const decoded = jwt.verify(authHeader, process.env.JWT_SECRET || 'supersecretkey');
    const userId = decoded.user_id;

    if (!decoded.session_id || !decoded.jwt_id || !userId) {
      const err = new Error('Invalid token');
      err.status = 401;
      throw err;
    }
    const sessionOk = await isAccessTokenSessionValid(
      userId,
      decoded.session_id,
      decoded.jwt_id
    );
    if (!sessionOk) {
      const err = new Error('Session is no longer active');
      err.status = 401;
      throw err;
    }

    const userResult = await query(`SELECT * FROM users WHERE user_id = $1`, [userId]);
    const user = userResult.rows[0];
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    const oldOk = await verifyStoredPassword(oldPassword, user.password);
    if (!oldOk) {
      const err = new Error('Old password is incorrect');
      err.status = 400;
      throw err;
    }
    if (oldPassword === newPassword) {
      const err = new Error('New password cannot be the same as the old password');
      err.status = 400;
      throw err;
    }

    const historyResult = await query(
      `SELECT password_hash FROM user_password_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 3`,
      [userId]
    );
    const lastPasswords = historyResult.rows.map((row) => row.password_hash);

    const policyError = await validatePassword(newPassword, user.user_name, user.user_email, lastPasswords);
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(newPassword);

    await query(
      `INSERT INTO user_password_history (user_id, password_hash) VALUES ($1, $2)`,
      [userId, user.password],
      { isWrite: true }
    );

    await query(
      `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
      [hashedPassword, userId],
      { isWrite: true }
    );

    await query(
      `DELETE FROM user_password_history 
       WHERE user_id = $1 
         AND id NOT IN (
           SELECT id FROM user_password_history 
           WHERE user_id = $1 
           ORDER BY created_at DESC 
           LIMIT 3
         )`,
      [userId],
      { isWrite: true }
    );

    logger.info('Password changed successfully', { userId });

    await updateTbpamUserPasswordSafe({
      username: user.user_name,
      password: newPassword,
      email: user.user_email,
    });

    return { message: 'Password changed successfully', user: { user_id: userId } };
  } catch (error) {
    logger.error('Failed to change password', { error: error.message });
    throw error;
  }
};

/**
 * Get basic (non-sensitive) user info by username.
 */
const getUserBasicInfoByUsername = async (username) => {
  const normalized = String(username || '').trim();
  if (!normalized) {
    throw new ApiError(400, 'Username is required');
  }

  let userResult;
  try {
    userResult = await query(
      `SELECT user_id, user_name, user_email, created_at
       FROM users
       WHERE user_name = $1 AND is_deleted = false
       LIMIT 1`,
      [normalized]
    );
  } catch (error) {
    logger.error('Failed to get user basic info by username', {
      error: error.message,
      username: normalized
    });
    throw error;
  }

  const user = userResult.rows[0];
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  logger.info('User basic info retrieved', { username: normalized, userId: user.user_id });

  return {
    message: 'User basic info retrieved',
    user: formatUserBasic(user)
  };
};


/**
 * Update user by username (no auth token required) (it is used for tbpam user update).
 */
const updateUserByUsername = async (username, userData = {}) => {
  const normalized = String(username || '').trim();
  if (!normalized) {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }

  try {
    const userResult = await query(
      `SELECT user_id, user_name, user_email, user_active_status
       FROM users
       WHERE user_name = $1 AND is_deleted = false
       LIMIT 1`,
      [normalized]
    );

    const existing = userResult.rows[0];
    if (!existing) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    const mergedData = {
      username: userData.username !== undefined ? userData.username : existing.user_name,
      email: userData.email !== undefined ? userData.email : existing.user_email,
      user_active_status:
        userData.user_active_status !== undefined
          ? userData.user_active_status
          : existing.user_active_status
    };

    if (userData.password !== undefined) mergedData.password = userData.password;
    if (userData.roles !== undefined) mergedData.roles = userData.roles;

    return updateUser(existing.user_id, mergedData, null, {
      skipTbpamSync: Boolean(userData.skipTbpamSync),
    });
  } catch (error) {
    if (error.status) throw error;
    logger.error('Failed to update user by username', {
      error: error.message,
      username: normalized
    });
    throw error;
  }
};

/**
 * User Management UI expects roles as RBAC catalog role ids (e.g. "124").
 * Merge catalog mappings when gateway user_roles is empty or holds legacy role names.
 */
const enrichUsersWithRbacCatalogRoleIds = async (users) => {
  if (!Array.isArray(users) || users.length === 0) return users;

  try {
    const rbacUrl = await getRbacServiceBaseUrl();
    const response = await axios.get(
      `${rbacUrl}/api/v1/rbac/catalog/external-user-role-mappings`,
      {
        params: { limit: 500 },
        timeout: 15000,
        headers: { Accept: 'application/json' },
        httpsAgent
      }
    );

    const mappings = response.data?.data?.mappings ?? response.data?.mappings ?? [];
    const rolesByUsername = new Map();

    for (const mapping of mappings) {
      const username = String(mapping?.external_user_id || '').trim();
      const roleId = mapping?.role_id;
      if (!username || roleId == null || Number.isNaN(Number(roleId))) continue;
      if (!rolesByUsername.has(username)) rolesByUsername.set(username, []);
      rolesByUsername.get(username).push(String(roleId));
    }

    return users.map((user) => {
      const gatewayRoles = Array.isArray(user.roles) ? user.roles.filter(Boolean) : [];
      const hasCatalogRoleIds = gatewayRoles.some(
        (role) => !Number.isNaN(Number(role)) && Number(role) > 0
      );
      if (hasCatalogRoleIds) return user;

      const catalogRoles = rolesByUsername.get(user.user_name);
      if (!catalogRoles?.length) return user;

      return { ...user, roles: catalogRoles };
    });
  } catch (error) {
    logger.warn('Failed to enrich users with RBAC catalog role ids', {
      error: error.message
    });
    return users;
  }
};

/**
 * Get all users
 */
const getAllUsers = async () => {
  try {
    const sql = `
      SELECT u.user_id,
             u.user_name,
             u.user_email,
             u.admin_id,
             COALESCE(
               array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
               '{}'::text[]
             ) AS groups,
             COALESCE(
               array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
               '{}'::text[]
             ) AS roles,
             u.user_contact,
             u.first_name,
             u.last_name,
             u.user_active_status,
             u.is_deleted,
             u.created_at,
             u.updated_at,
             u.totp_enabled,
             u.totp_verified_at
      FROM users u
      LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
      LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
      LEFT JOIN user_roles ur ON u.user_id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.role_id
      WHERE u.is_deleted = false
        AND NOT EXISTS (
          SELECT 1
          FROM user_roles ur2
          INNER JOIN roles r2 ON ur2.role_id = r2.role_id
          WHERE ur2.user_id = u.user_id
            AND LOWER(r2.role_name) = 'super_admin'
        )
      GROUP BY u.user_id, u.user_name, u.user_email,
               u.user_contact, u.first_name, u.last_name,
               u.user_active_status, u.is_deleted,
               u.created_at, u.updated_at, u.admin_id,
               u.totp_enabled, u.totp_verified_at
      ORDER BY u.created_at DESC;
    `;
    const result = await query(sql);
    const userIds = (result.rows || []).map((row) => row.user_id);
    const profilesByUserId = await profileService.getProfilesSummaryByUserIds(userIds);
    let users = (result.rows || []).map((row) => ({
      ...mfaService.mapUserMfaStatusField(row),
      user_profiles: profilesByUserId.get(row.user_id) || [],
    }));

    users = await enrichUsersWithRbacCatalogRoleIds(users);

    logger.info('All users retrieved successfully', {
      userCount: users.length
    });
    return { users };
  } catch (error) {
    logger.error('Failed to get all users', { error: error.message });
    throw error;
  }
};

/**
 * RBAC catalog: external user profile (replaces TBPAM token enrichment during login for now).
 * GET /api/v1/rbac/catalog/external-users/:externalUserId/profile
 */
const fetchRbacCatalogExternalUserProfile = async (externalUserId) => {
  const base = await getRbacServiceBaseUrl();
  const id = encodeURIComponent(String(externalUserId || '').trim());
  if (!id) {
    throw new Error('external_user_id is required');
  }
  const url = `${base}/api/v1/rbac/catalog/external-users/${id}/profile`;
  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent
  });
  return response.data;
};

const fetchRbacCatalogSsoUserProfile = async (ssoUserId, realm) => {
  const base = await getRbacServiceBaseUrl();
  const id = encodeURIComponent(String(ssoUserId || '').trim());
  const realmEnc = encodeURIComponent(String(realm || '').trim());
  if (!id || !realmEnc) {
    throw new Error('sso_user_id and realm are required');
  }
  const url = `${base}/api/v1/rbac/catalog/sso-users/${id}/profile?realm=${realmEnc}`;
  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent
  });
  return response.data;
};

const resolveTbpamServiceBaseUrlForAuth = () =>
  resolveTbpamServiceBaseUrl('https://192.168.0.19:4002');

/** First client IP from X-Forwarded-For; strips ::ffff: IPv4-mapped prefix. */
const normalizeForwardedFor = (forwardedFor) => {
  if (forwardedFor == null || String(forwardedFor).trim() === '') return null;
  const first = String(forwardedFor).split(',')[0].trim();
  return first.replace(/^::ffff:/i, '') || null;
};

const resolveGatewayBaseUrl = () => {
  const explicit = (process.env.TBPAM_GATEWAY_BASE_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const port = Number(process.env.PORT) || 9007;
  const protocol = (process.env.HTTPS_KEY && process.env.HTTPS_CERT) ? 'https' : 'http';
  return `${protocol}://127.0.0.1:${port}`;
};

const extractTbpamAuthToken = (response) => {
  if (!response) return null;
  if (typeof response === 'string') return response;
  if (typeof response.authToken === 'string') return response.authToken;
  if (response.data?.authToken) return response.data.authToken;
  if (typeof response.data === 'string') return response.data;
  return null;
};

const resolveTbpamAdminToken = async () => {
  const staticToken = (process.env.TBPAM_ADMIN_TOKEN || '').trim();
  if (staticToken) return staticToken;

  const coreUsername = (process.env.TBPAM_CORE_USERNAME || '').trim();
  const corePassword = process.env.TBPAM_CORE_PASSWORD;
  if (!coreUsername || corePassword == null || corePassword === '') {
    logger.warn('TBPAM user sync skipped: no TBPAM_ADMIN_TOKEN or TBPAM_CORE credentials configured');
    return null;
  }

  const tokenResponse = await getTbpamToken(coreUsername, corePassword, {
    forwardedFor: '127.0.0.1',
    nonFatal: true
  });
  return extractTbpamAuthToken(tokenResponse);
};

const getTbpamAuthHeaders = async () => {
  const apiKey = (process.env.TBPAM_API_KEY || '').trim();
  if (apiKey) {
    return { 'X-API-Key': apiKey };
  }

  const token = await resolveTbpamAdminToken();
  if (token) {
    return { tbpam_token: token };
  }

  return {};
};

/**
 * Best-effort TBPAM user provisioning via HMAC POST /internal/users/upsert.
 * Never throws — registration must succeed even when TBPAM is unavailable.
 */
const createTbpamUserSafe = async ({ username, password, email, disabled = false }) => {
  if ((process.env.TBPAM_SYNC_ON_REGISTER || 'true').toLowerCase() === 'false') {
    return { synced: false, reason: 'disabled' };
  }
  if (!isTbpamPeerConfigured()) {
    return { synced: false, reason: 'peer_not_configured' };
  }

  const payload = { username, password, email, disabled };
  try {
    const response = await tbpamInternalRequest({
      method: 'POST',
      path: '/internal/users/upsert',
      body: payload,
    });
    if (response.status >= 200 && response.status < 300) {
      logger.info('TBPAM user created during registration', {
        username,
        status: response.status
      });
      return { synced: true, status: response.status, data: response.data };
    }

    logger.warn('TBPAM user creation returned non-success status', {
      username,
      status: response.status,
      message: response.data?.message || response.statusText
    });
    await enqueueTbpamSyncJob('tbpam_create_user', payload);
    return {
      synced: false,
      reason: 'api_error',
      status: response.status,
      data: response.data
    };
  } catch (error) {
    logger.error('TBPAM user creation failed during registration (non-fatal)', {
      username,
      error: error.message
    });
    await enqueueTbpamSyncJob('tbpam_create_user', payload);
    return { synced: false, reason: 'exception', error: error.message };
  }
};

const updateTbpamUserPasswordSafe = async ({ username, password, email }) => {
  if ((process.env.TBPAM_SYNC_ON_UPDATE || 'true').toLowerCase() === 'false') {
    return { synced: false, reason: 'disabled' };
  }
  if (!isTbpamPeerConfigured()) {
    return { synced: false, reason: 'peer_not_configured' };
  }

  const tbpamUsername = String(username || '').trim();
  if (!tbpamUsername) {
    return { synced: false, reason: 'missing_fields' };
  }

  const queuePayload = {
    username: tbpamUsername,
    email,
    password
  };

  try {
    const response = await tbpamInternalRequest({
      method: 'POST',
      path: '/internal/users/upsert',
      body: queuePayload,
    });
    if (response.status >= 200 && response.status < 300) {
      logger.info('TBPAM user password updated', {
        username: tbpamUsername,
        status: response.status
      });
      return { synced: true, status: response.status, data: response.data };
    }

    logger.warn('TBPAM password update returned non-success status', {
      username: tbpamUsername,
      status: response.status,
      message: response.data?.message || response.statusText
    });
    await enqueueTbpamSyncJob('tbpam_update_user_password', queuePayload);
    return {
      synced: false,
      reason: 'api_error',
      status: response.status,
      data: response.data
    };
  } catch (error) {
    logger.error('TBPAM password update failed (non-fatal)', {
      username: tbpamUsername,
      error: error.message
    });
    await enqueueTbpamSyncJob('tbpam_update_user_password', queuePayload);
    return { synced: false, reason: 'exception', error: error.message };
  }
};

const deleteTbpamUserSafe = async ({ username }) => {
  if ((process.env.TBPAM_SYNC_ON_DELETE || 'true').toLowerCase() === 'false') {
    return { synced: false, reason: 'disabled' };
  }
  if (!isTbpamPeerConfigured()) {
    return { synced: false, reason: 'peer_not_configured' };
  }

  const tbpamUsername = String(username || '').trim();
  if (!tbpamUsername) {
    return { synced: false, reason: 'missing_username' };
  }

  const queuePayload = { username: tbpamUsername };

  try {
    const response = await tbpamInternalRequest({
      method: 'DELETE',
      path: '/internal/users/by-username',
      body: queuePayload,
    });

    if (response.status >= 200 && response.status < 300) {
      logger.info('TBPAM user deleted', {
        username: tbpamUsername,
        status: response.status
      });
      return { synced: true, status: response.status, data: response.data };
    }

    logger.warn('TBPAM user deletion returned non-success status', {
      username: tbpamUsername,
      status: response.status,
      message: response.data?.message || response.statusText
    });
    await enqueueTbpamSyncJob('tbpam_delete_user', queuePayload);
    return {
      synced: false,
      reason: 'api_error',
      status: response.status,
      data: response.data
    };
  } catch (error) {
    logger.error('TBPAM user deletion failed (non-fatal)', {
      username: tbpamUsername,
      error: error.message
    });
    await enqueueTbpamSyncJob('tbpam_delete_user', queuePayload);
    return { synced: false, reason: 'exception', error: error.message };
  }
};

/**
 * GET /v1/tbpam/getAuthToken — Guacamole auth (public; X-Forwarded-For required).
 */
const getTbpamToken = async (username, password, options = {}) => {
  const { guacTotp, forwardedFor, nonFatal = false } = options;

  console.log('options in getTbpamToken>>>>>>>', options);

  const clientIp = normalizeForwardedFor(forwardedFor);
  if (!clientIp) {
    if (nonFatal) {
      logger.warn('TBPAM getAuthToken skipped: X-Forwarded-For is required', { username });
      return null;
    }
    const err = new Error('X-Forwarded-For is required');
    err.status = 403;
    throw err;
  }

  const baseUrl = resolveTbpamServiceBaseUrlForAuth();
  const tbpamUrl = `${baseUrl}/v1/tbpam/getAuthToken`;

  const params = {
    username: username ?? '',
    password: password ?? ''
  };
  const totp = guacTotp != null ? String(guacTotp).trim() : '';
  if (totp) {
    params['guac-totp'] = totp;
  }

  const headers = {
    Accept: 'application/json',
    'X-Forwarded-For': clientIp
  };

  const requestOptions = {
    params,
    headers,
    timeout: 20000,
    validateStatus: () => true
  };

  if (tbpamUrl.startsWith('https://')) {
    requestOptions.httpsAgent = new (require('https').Agent)({
      rejectUnauthorized: false
    });
  }

  try {
    const response = await axios.get(tbpamUrl, requestOptions);
    const body = response.data;
    const httpStatus = body?.status ?? response.status;

    if (httpStatus >= 400) {
      logger.warn('TBPAM getAuthToken returned error status', {
        username,
        httpStatus,
        success: body?.success,
        message: body?.message
      });
    } else {
      logger.info('TBPAM auth token retrieved successfully', {
        username,
        hasAuthToken: Boolean(body?.authToken),
        hasCybersioToken: Boolean(body?.cybersioToken)
      });
    }

    return body;
  } catch (error) {
    logger.error('Failed to get TBPAM auth token', {
      error: error.message,
      username,
      url: tbpamUrl
    });
    if (nonFatal) {
      return null;
    }
    throw error;
  }
};

/**
 * Update user status
 */
const updateUserStatus = async (userId, status, token) => {
  try {
    const result = await query(
      `UPDATE users
       SET user_active_status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2
       RETURNING user_id, user_name, user_email, user_active_status`,
      [status, userId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    logger.info('User status updated successfully', {
      userId,
      status,
      updatedBy: 'system'
    });

    return {
      message: 'User status updated successfully',
      user: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to update user status', {
      error: error.message,
      userId,
      status
    });
    throw error;
  }
};

/**
 * Update user
 */
const DUPLICATE_EMAIL_MESSAGE = 'A user with this email address already exists';

const assertEmailAvailableForUpdate = async (userId, email) => {
  const normalizedEmail = String(email || '').trim();
  if (!normalizedEmail) return;

  const dupEmail = await query(
    `SELECT 1 FROM users
     WHERE LOWER(TRIM(user_email)) = LOWER(TRIM($1))
       AND user_id != $2
       AND is_deleted = false
     LIMIT 1`,
    [normalizedEmail, userId],
    { isWrite: true }
  );

  if (dupEmail.rowCount > 0) {
    const err = new Error(DUPLICATE_EMAIL_MESSAGE);
    err.status = 409;
    err.code = 'EMAIL_ALREADY_EXISTS';
    throw err;
  }
};

const updateUser = async (userId, userData, token, options = {}) => {
  const { username, email, password, user_active_status } = userData || {};
  try {
    await query('BEGIN', [], { isWrite: true });

    await assertEmailAvailableForUpdate(userId, email);

    const existingRoleNames = await fetchUserRoleNames(userId);
    const rolesToAssign = userData?.roles !== undefined
      ? (Array.isArray(userData.roles) ? userData.roles : [])
      : existingRoleNames;

    const hadRoles = existingRoleNames.length > 0;
    const hasRoles = rolesToAssign.length > 0;

    const wasAdmin = hadRoles ? await resolveIsAdminFromRoles(existingRoleNames) : false;
    const willBeAdmin = hasRoles ? await resolveIsAdminFromRoles(rolesToAssign) : false;

    let licenseRow = null;

    if (!hadRoles && hasRoles) {
      licenseRow = await assertPlatformLicenseSlotAvailable(willBeAdmin);
    } else if (hadRoles && !hasRoles) {
      licenseRow = await query(
        `SELECT id FROM platform_license
         WHERE status IN ('active', 'validated')
         ORDER BY updated_at DESC
         LIMIT 1
         FOR UPDATE`,
        [],
        { isWrite: true }
      ).then((r) => r.rows[0] || null);
    } else if (hadRoles && hasRoles && wasAdmin !== willBeAdmin) {
      licenseRow = await assertPlatformLicenseForRoleChange(wasAdmin, willBeAdmin);
    }

    let hashedPassword = null;      
    if (password) {
      hashedPassword = await hashPassword(password);
    }

    // Build dynamic UPDATE depending on whether password is provided
    let idx = 1;
    const sets = ['user_name = $' + idx++, 'user_email = $' + idx++, 'user_active_status = $' + idx++];
    const values = [username, email, user_active_status];

    if (password) {
      sets.push('password = $' + idx++);
      values.push(hashedPassword);
    }

    const whereIdx = idx;
    values.push(userId);

    const updateUserQuery = `
      UPDATE users
      SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $${whereIdx}
      RETURNING user_id, user_name, user_email, user_active_status, created_at, updated_at
    `;

    const userResult = await query(updateUserQuery, values, { isWrite: true });
    if (userResult.rowCount === 0) {
      await query('ROLLBACK', [], { isWrite: true });
      const err = new Error('User not found');
      err.status = 404;    
      throw err;
    }

    // Clear old roles
    await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });

    // Reassign new roles (RBAC catalog role ids as strings, resolved via getUserTypeFromRoles)
    const assignedRoles = [];
    for (const roleName of rolesToAssign) {
      const roleInsert = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        [roleName],
        { isWrite: true }
      );

      const roleId = roleInsert.rows[0].role_id;
      assignedRoles.push(roleInsert.rows[0].role_name);

      await query(
        `INSERT INTO user_roles (user_id, role_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, roleId],
        { isWrite: true }
      );
    }

    if (!hadRoles && hasRoles) {
      if (willBeAdmin) {
        await query(
          `UPDATE platform_license
           SET current_admins = current_admins + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [licenseRow.id],
          { isWrite: true }
        );
      } else {
        await query(
          `UPDATE platform_license
           SET current_users = current_users + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [licenseRow.id],
          { isWrite: true }
        );
      }
    } else if (hadRoles && !hasRoles) {
      await decrementPlatformLicenseUsage(wasAdmin, licenseRow?.id);
    } else {
      await adjustPlatformLicenseAfterRoleChange(licenseRow, wasAdmin, willBeAdmin);
    }

    await query('COMMIT', [], { isWrite: true });

   
    if (!options.skipTbpamSync && (password || email)) {
      await updateTbpamUserPasswordSafe({
        username: userResult.rows[0].user_name,
        password,
        email: email
      });
    }
    logger.info('User updated successfully', {
      userId,
      username,
      email,
      updatedBy: 'system'
    });

    return {
      message: 'User updated successfully',
      user: {
        ...userResult.rows[0],
        roles: assignedRoles
      }
    };
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    if (error.code === '23505' && /users_user_email_key/i.test(String(error.constraint || error.message || ''))) {
      const err = new Error(DUPLICATE_EMAIL_MESSAGE);
      err.status = 409;
      err.code = 'EMAIL_ALREADY_EXISTS';
      throw err;
    }
    logger.error('Failed to update user', {
      error: error.message,
      userId,
      username: userData?.username,
      email: userData?.email
    });
    throw error;
  }
};
/**
 * Delete user
 */
const deleteUser = async (userId, roles, token, options = {}) => {
  try {
    await query('BEGIN', [], { isWrite: true });

    const existingRoleNames = await fetchUserRoleNames(userId);
    const isAdmin = await resolveIsAdminFromRoles(existingRoleNames);

    const result = await query(
      `UPDATE users
       SET is_deleted = true, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 
       RETURNING user_id, user_name, user_email`,
      [userId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    await query(
      `UPDATE platform_license
       SET ${isAdmin ? 'current_admins' : 'current_users'} = GREATEST(${isAdmin ? 'current_admins' : 'current_users'} - 1, 0),
           updated_at = CURRENT_TIMESTAMP`,
      [],
      { isWrite: true }
    );

    await query('COMMIT', [], { isWrite: true });

    if (!options.skipTbpamSync) {
      await deleteTbpamUserSafe({
        username: result.rows[0].user_name,
      });
    }

    logger.info('User deleted successfully', {
      userId,
      deletedBy: 'system'
    });

    return {
      message: 'User deleted successfully',
      user: result.rows[0]
    };
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to delete user', {
      error: error.message,
      userId
    });
    throw error;
  }
};

const deleteUserByUsername = async (username, options = {}) => {
  const normalized = String(username || '').trim();
  if (!normalized) {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }
  const userResult = await query(
    `SELECT user_id FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
    [normalized]
  );
  if (!userResult.rows[0]) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  return deleteUser(userResult.rows[0].user_id, [], null, options);
};


const getMfaDetails = async (username) => {
  try {
    let result = null
    if (!username) {
    result = await query(
      `SELECT count(totp_enabled) FROM users WHERE totp_enabled = true`,
     []
    );
    }

    result = await query(
      `SELECT count(totp_enabled) FROM users WHERE totp_enabled = true`,
      [username]
    );

    return {
      message: 'mfa details fetched successfully',
      user: result.rows[0]
    };
  } catch (error) {
    console.log(error);
    return {
      message: 'mfa details not found',
    };


  }
};

const getCurrentUser = async (authHeader) => {
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
    const accountType = resolveAccountTypeFromToken(decoded);
    const userId = resolveUserIdFromToken(decoded, accountType);

    const user = await loadUserAccountById(userId, accountType);
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    if (!user.user_active_status) {
      const err = new Error('User inactive');
      err.status = 403;
      throw err;
    }

    if (accountType === 'sso' && user.keycloak_id) {
      try {
        const adminToken = await getKeycloakAdminToken();
        const roleMappings = await fetchKeycloakAllRoleMappingsForUser(
          adminToken,
          user.keycloak_id,
          user.realm || decoded.realm || decoded.keycloak_realm
        );

        user.keycloak_realm_roles = roleMappings.realmRoles;
        user.keycloak_client_roles = roleMappings.clientRoles;
        user.liveKeycloakRolesFetched = true;

        const liveTbiamRoles = collectTbiamRolesFromUser({
          keycloak_realm_roles: roleMappings.realmRoles,
          keycloak_client_roles: roleMappings.clientRoles
        });
        const storedTbiamRoles = (user.roles || []).filter(isTbiamCatalogRoleName);
        const realm = user.realm || decoded.realm || decoded.keycloak_realm;

        if (!tbiamRoleListsEqual(storedTbiamRoles, liveTbiamRoles)) {
          logger.info('SSO TB IAM roles changed on current-user — updating gateway and RBAC', {
            ssoUserId: user.sso_user_id,
            username: user.user_name,
            previousRoles: normalizeTbiamRoleNameList(storedTbiamRoles),
            currentRoles: liveTbiamRoles
          });
          try {
            await syncKeycloakRolesToSsoUser(user.sso_user_id, liveTbiamRoles, user.user_name);
          } catch (e) {
            logger.warn('TB IAM role sync to SSO DB failed (current user)', {
              error: e.message,
              ssoUserId: user.sso_user_id
            });
          }
          try {
            await syncSsoRolesToRbacCatalog({
              ssoUserId: user.sso_user_id,
              realm,
              keycloakId: user.keycloak_id,
              username: user.user_name,
              roleNames: liveTbiamRoles
            });
          } catch (e) {
            logger.warn('TB IAM role sync to RBAC SSO catalog failed (current user)', {
              error: e.message,
              ssoUserId: user.sso_user_id,
              realm
            });
          }
        }

        user.roles = buildSsoIamRoles(user.roles, liveTbiamRoles);
        if (liveTbiamRoles.length) {
          user.iam_roles = liveTbiamRoles;
        }
      } catch (e) {
        logger.warn('Live Keycloak role fetch failed for current user', {
          error: e.message,
          keycloakId: user.keycloak_id,
          realm: user.realm || decoded.realm || decoded.keycloak_realm || null
        });
      }
    }

    return buildCurrentUserResponse(user, decoded, accountType);
  } catch (error) {
    logger.error('Failed to get current user', { error: error.message });
    if (!error.status) error.status = 401;
    throw error;
  }
};

module.exports = {
  getAuthServiceUrl,
  getAllRoles,
  registerUser,
  getUserTypeFromRoles,
  loginUser,
  loginLdapUser,
  logoutUser,
  refreshToken,
  changePassword,
  revokeUserSession,
  revokeAllUserSessions,
  getAllUsers,
  getUserBasicInfoByUsername,
  updateUserByUsername,
  getTbpamToken,
  updateUserStatus,
  updateUser,
  deleteUser,
  deleteUserByUsername,
  getCurrentUser,
  // Keycloak SSO functions
  getKeycloakAuthUrl,
  getKeycloakSsoLoginRedirect,
  listKeycloakRealmsForSelection,
  decodeSsoState,
  encodeSsoState,
  getKeycloakConfig,
  keycloakLogin,
  storePendingSsoResult,
  consumePendingSsoResult,
  refreshKeycloakToken,
  getKeycloakLogoutRedirectUrl,
  revokeGatewaySessionFromAuthHeader,
  keycloakLogout,
  keycloakRopcLogin,
  finalizeUserLogin,
  getMfaDetails,
};
