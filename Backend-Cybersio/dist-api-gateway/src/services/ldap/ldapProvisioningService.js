const axios = require('axios');
const https = require('https');
const { query } = require('../../database/db');
const logger = require('../../utils/logger');
const { resolveRolesFromMemberOf } = require('../../ldap/roleMapper');
const { getHealthyServiceTarget } = require('../../utils/healthyServiceTarget');
const { parseServiceBaseUrl } = require('../../utils/serviceEnvUrl');
const { getServiceUrl, isServiceHealthy } = require('../ServiceDiscovery');
const { getUserTypeFromRoles } = require('../platformLicenseRoleValidation');
const { logLdapEvent } = require('./ldapAuditService');

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const RBAC_ROLES_CACHE_TTL_MS =
  parseInt(process.env.LDAP_RBAC_ROLES_CACHE_TTL_MS, 10) || 60000;

const RBAC_POST_DELAY_MS =
  parseInt(process.env.LDAP_RBAC_POST_DELAY_MS, 10) || 150;

const RBAC_REQUEST_MAX_RETRIES =
  parseInt(process.env.LDAP_RBAC_REQUEST_MAX_RETRIES, 10) || 4;

let rbacRolesCache = { expiresAt: 0, roles: [] };
let ldapRbacSyncContext = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const axiosWithRbacRetry = async (requestFn, { label = 'RBAC request' } = {}) => {
  let lastError;
  for (let attempt = 0; attempt <= RBAC_REQUEST_MAX_RETRIES; attempt += 1) {
    try {
      return await requestFn();
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status !== 429 || attempt >= RBAC_REQUEST_MAX_RETRIES) {
        throw err;
      }
      const retryAfterHeader = err.response?.headers?.['retry-after'];
      const retryAfterSec = parseInt(retryAfterHeader, 10);
      const delayMs = Number.isFinite(retryAfterSec)
        ? retryAfterSec * 1000
        : Math.min(1000 * 2 ** attempt, 10000);
      logger.warn('RBAC rate limited; retrying', {
        label,
        attempt: attempt + 1,
        delayMs,
        status
      });
      await sleep(delayMs);
    }
  }
  throw lastError;
};

const getRbacServiceBaseUrl = async () => {
  const target = await getHealthyServiceTarget({
    serviceName: 'RBAC',
    envVarName: 'RBAC_SERVICE_URL',
    fallbackTarget: 'https://localhost:5003',
    healthPath: '/health',
    targetSuffixToStrip: '/api/v1/rbac'
  });

  if (target) return target;

  try {
    if (await isServiceHealthy('rbac')) return getServiceUrl('rbac');
  } catch (e) {
    logger.warn('RBAC service discovery failed, using env URL', { error: e.message });
  }

  return parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://localhost:5003');
};

const USER_ATTRS = [
  'user_id',
  'user_name',
  'user_email',
  'user_active_status',
  'admin_id',
  'ldap_provider_id',
  'ldap_dn',
  'department',
  'designation',
  'first_name',
  'last_name'
];

const fetchUserWithRoles = async (userId) => {
  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id,
            u.ldap_provider_id, u.ldap_dn, u.department, u.designation, u.first_name, u.last_name,
            COALESCE(array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL), '{}'::text[]) AS groups,
            COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
     FROM users u
     LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
     LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
     LEFT JOIN user_roles ur ON u.user_id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.role_id
     WHERE u.user_id = $1 AND u.is_deleted = false
     GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id,
              u.ldap_provider_id, u.ldap_dn, u.department, u.designation, u.first_name, u.last_name`,
    [userId]
  );
  return result.rows[0] || null;
};

const findUserByLdapDn = async (ldapDn, ldapProviderId) => {
  if (ldapProviderId) {
    const result = await query(
      `SELECT ${USER_ATTRS.join(', ')} FROM users
       WHERE ldap_provider_id = $1 AND ldap_dn = $2 AND is_deleted = false LIMIT 1`,
      [ldapProviderId, ldapDn]
    );
    return result.rows[0] || null;
  }

  const result = await query(
    `SELECT ${USER_ATTRS.join(', ')} FROM users WHERE ldap_dn = $1 AND is_deleted = false LIMIT 1`,
    [ldapDn]
  );
  return result.rows[0] || null;
};

const findUserByUsername = async (username, ldapProviderId) => {
  if (ldapProviderId) {
    const result = await query(
      `SELECT ${USER_ATTRS.join(', ')} FROM users
       WHERE user_name = $1 AND ldap_provider_id = $2 AND is_deleted = false LIMIT 1`,
      [username, ldapProviderId]
    );
    return result.rows[0] || null;
  }

  const result = await query(
    `SELECT ${USER_ATTRS.join(', ')} FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
    [username]
  );
  return result.rows[0] || null;
};

/** Match active or soft-deleted row (for re-provision after user history delete). */
const findExistingUserForProvision = async ({ ldapProviderId, ldapDn, username, email }) => {
  const select = `SELECT ${USER_ATTRS.join(', ')}, is_deleted FROM users`;

  if (ldapDn && ldapProviderId) {
    const byDn = await query(
      `${select} WHERE ldap_provider_id = $1 AND ldap_dn = $2 LIMIT 1`,
      [ldapProviderId, ldapDn]
    );
    if (byDn.rows[0]) return byDn.rows[0];
  } else if (ldapDn) {
    const byDn = await query(`${select} WHERE ldap_dn = $1 LIMIT 1`, [ldapDn]);
    if (byDn.rows[0]) return byDn.rows[0];
  }

  if (username && ldapProviderId) {
    const byName = await query(
      `${select} WHERE user_name = $1 AND ldap_provider_id = $2 LIMIT 1`,
      [username, ldapProviderId]
    );
    if (byName.rows[0]) return byName.rows[0];
  } else if (username) {
    const byName = await query(`${select} WHERE user_name = $1 LIMIT 1`, [username]);
    if (byName.rows[0]) return byName.rows[0];
  }

  if (email) {
    const byEmail = await query(`${select} WHERE user_email = $1 LIMIT 1`, [email]);
    if (byEmail.rows[0]) return byEmail.rows[0];
  }
  return null;
};

const fetchRbacCatalogRoles = async () => {
  const now = Date.now();
  if (rbacRolesCache.expiresAt > now && rbacRolesCache.roles.length) {
    return rbacRolesCache.roles;
  }

  const rbacUrl = await getRbacServiceBaseUrl();
  const response = await axiosWithRbacRetry(
    () =>
      axios.get(`${rbacUrl}/api/v1/rbac/roles`, {
        timeout: 15000,
        headers: { Accept: 'application/json' },
        httpsAgent
      }),
    { label: 'fetch RBAC catalog roles' }
  );

  const roles = response.data?.data?.roles ?? response.data?.roles ?? [];
  const normalized = Array.isArray(roles) ? roles : [];
  rbacRolesCache = {
    expiresAt: now + RBAC_ROLES_CACHE_TTL_MS,
    roles: normalized
  };
  return normalized;
};

const resolveRbacCatalogRoleId = async (roleName) => {
  const target = String(roleName || '').trim().toLowerCase();
  if (!target) return null;

  const roles = await fetchRbacCatalogRoles();
  const match = roles.find((role) => {
    const id = role?.id;
    const name = String(role?.name || '').trim().toLowerCase();
    return name === target && id != null && !Number.isNaN(Number(id));
  });

  return match ? Number(match.id) : null;
};

const userHasGatewayRoles = async (userId) => {
  const result = await query(
    `SELECT 1 FROM user_roles WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  return result.rowCount > 0;
};

const fetchGatewayRoleNames = async (userId) => {
  const result = await query(
    `SELECT r.role_name
     FROM user_roles ur
     INNER JOIN roles r ON r.role_id = ur.role_id
     WHERE ur.user_id = $1`,
    [userId]
  );
  return result.rows.map((row) => row.role_name).filter(Boolean);
};

const buildLicenseLimitError = (isAdmin, lic = {}) => {
  const err = new Error(isAdmin ? 'Admin license limit exceeded' : 'User license limit exceeded');
  err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
  err.code = isAdmin ? 'ADMIN_LICENSE_LIMIT_EXCEEDED' : 'USER_LICENSE_LIMIT_EXCEEDED';
  err.details = isAdmin
    ? { current_admins: lic.current_admins, max_admins: lic.max_admins }
    : { current_users: lic.current_users, max_users: lic.max_users };
  return err;
};

/**
 * Fail fast when LDAP sync/login has no active platform license.
 */
const assertActivePlatformLicense = async () => {
  const licenseResult = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1`
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  return licenseResult.rows[0];
};

/**
 * Lock active license row and ensure an admin/user slot is available for the given roles.
 * Must run inside an open write transaction.
 */
const assertPlatformLicenseSlotAvailable = async (roleKeys = []) => {
  const roles = Array.isArray(roleKeys) ? roleKeys.filter(Boolean).map(String) : [];
  const { isAdmin } = await getUserTypeFromRoles(roles);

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
      throw buildLicenseLimitError(true, lic);
    }
  } else if (lic.max_users != null && lic.current_users >= lic.max_users) {
    throw buildLicenseLimitError(false, lic);
  }

  return { license: lic, isAdmin };
};

const incrementPlatformLicenseUsage = async (isAdmin) => {
  const column = isAdmin ? 'current_admins' : 'current_users';
  await query(
    `UPDATE platform_license
     SET ${column} = ${column} + 1,
         updated_at = CURRENT_TIMESTAMP
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()`,
    [],
    { isWrite: true }
  );

  logger.info('Platform license usage incremented for LDAP user', {
    licenseBucket: isAdmin ? 'admin' : 'user',
    column
  });
};

const resolveLicenseRoleKeysForProvision = async ({
  username,
  groups,
  ldapProviderId,
  existingUserId = null,
  wasDeleted = false
}) => {
  if (existingUserId && wasDeleted) {
    const existingRoles = await fetchGatewayRoleNames(existingUserId);
    if (existingRoles.length) return existingRoles;
  }

  const rbacMappings = await getRbacMappingsForUser(username);
  const rbacRoleIds = [
    ...new Set(
      rbacMappings
        .map((m) => m?.role_id)
        .filter((id) => id != null && !Number.isNaN(Number(id)))
        .map((id) => String(id))
    )
  ];
  if (rbacRoleIds.length) return rbacRoleIds;

  const { platformRole } = resolveRolesFromMemberOf(groups, ldapProviderId);
  const rbacRoleId = await resolveRbacCatalogRoleId(platformRole);
  return [rbacRoleId != null ? String(rbacRoleId) : platformRole].filter(Boolean);
};

const loadAllRbacCatalogMappings = async (mappingsByUsername) => {
  const rbacUrl = await getRbacServiceBaseUrl();
  const limit = 500;
  let offset = 0;

  while (true) {
    const response = await axiosWithRbacRetry(
      () =>
        axios.get(`${rbacUrl}/api/v1/rbac/catalog/external-user-role-mappings`, {
          params: { limit, offset },
          timeout: 20000,
          headers: { Accept: 'application/json' },
          httpsAgent
        }),
      { label: 'fetch RBAC catalog mappings batch' }
    );

    const mappings =
      response.data?.data?.mappings ?? response.data?.mappings ?? [];
    if (!Array.isArray(mappings) || mappings.length === 0) break;

    for (const mapping of mappings) {
      const username = String(mapping?.external_user_id || '').trim();
      if (!username) continue;
      if (!mappingsByUsername.has(username)) mappingsByUsername.set(username, []);
      mappingsByUsername.get(username).push(mapping);
    }

    if (mappings.length < limit) break;
    offset += limit;
  }
};

/**
 * Preload RBAC catalog data once per LDAP sync to avoid per-user API calls (429).
 */
const beginLdapRbacSyncContext = async () => {
  const mappingsByUsername = new Map();
  await fetchRbacCatalogRoles();
  await loadAllRbacCatalogMappings(mappingsByUsername);
  ldapRbacSyncContext = { mappingsByUsername };
  logLdapEvent('info', 'LDAP RBAC sync context loaded', {
    mappedUsers: mappingsByUsername.size
  });
  return ldapRbacSyncContext;
};

const endLdapRbacSyncContext = () => {
  ldapRbacSyncContext = null;
};

const getRbacMappingsForUser = async (username) => {
  if (ldapRbacSyncContext?.mappingsByUsername) {
    return ldapRbacSyncContext.mappingsByUsername.get(username) || [];
  }
  return fetchRbacCatalogMappingsForUser(username);
};

const userHasRbacCatalogRole = (username, roleId) => {
  const mappings = ldapRbacSyncContext?.mappingsByUsername?.get(username) || [];
  return mappings.some((m) => Number(m?.role_id) === Number(roleId));
};

const rememberRbacCatalogMapping = (username, roleId) => {
  if (!ldapRbacSyncContext?.mappingsByUsername) return;
  if (!ldapRbacSyncContext.mappingsByUsername.has(username)) {
    ldapRbacSyncContext.mappingsByUsername.set(username, []);
  }
  ldapRbacSyncContext.mappingsByUsername.get(username).push({
    external_user_id: username,
    role_id: roleId
  });
};

const fetchRbacCatalogMappingsForUser = async (username) => {
  try {
    const rbacUrl = await getRbacServiceBaseUrl();
    const response = await axiosWithRbacRetry(
      () =>
        axios.get(`${rbacUrl}/api/v1/rbac/catalog/external-user-role-mappings`, {
          params: { user_id: username, limit: 50 },
          timeout: 10000,
          headers: { Accept: 'application/json' },
          httpsAgent
        }),
      { label: `fetch RBAC mappings for ${username}` }
    );
    const mappings =
      response.data?.data?.mappings ?? response.data?.mappings ?? [];
    return Array.isArray(mappings) ? mappings : [];
  } catch (err) {
    logger.warn('Could not fetch RBAC catalog role mappings for user', {
      username,
      error: err.message,
      status: err.response?.status
    });
    return [];
  }
};

/**
 * Sync gateway user_roles + RBAC catalog for LDAP users.
 * User Management expects roles as RBAC catalog role ids (e.g. "124"), not role names.
 */
const syncDefaultRoleForUser = async (userId, username, groups, ldapProviderId) => {
  const hasGateway = await userHasGatewayRoles(userId);
  const rbacMappings = await getRbacMappingsForUser(username);
  const rbacRoleIds = [
    ...new Set(
      rbacMappings
        .map((m) => m?.role_id)
        .filter((id) => id != null && !Number.isNaN(Number(id)))
        .map((id) => Number(id))
    )
  ];

  if (hasGateway) {
    return { assigned: false, rbacRoleIds, backfill: false };
  }

  if (rbacRoleIds.length) {
    for (const roleId of rbacRoleIds) {
      await addUserRoleIfNone(userId, String(roleId));
    }
    logLdapEvent('info', 'LDAP gateway roles backfilled from RBAC catalog', {
      userId,
      username,
      ldapProviderId,
      rbacRoleIds
    });
    return { assigned: true, rbacRoleIds, backfill: true };
  }

  const { platformRole } = resolveRolesFromMemberOf(groups, ldapProviderId);
  const rbacRoleId = await resolveRbacCatalogRoleId(platformRole);

  if (!rbacRoleId) {
    logger.warn('RBAC catalog role not found for LDAP default role', {
      username,
      platformRole
    });
    const assignedRole = await addUserRoleIfNone(userId, platformRole);
    return {
      assigned: !!assignedRole,
      rbacRoleId: null,
      platformRole,
      rbacRoleIds: [],
      backfill: false
    };
  }

  const assignedRole = await addUserRoleIfNone(userId, String(rbacRoleId));
  return {
    assigned: !!assignedRole,
    rbacRoleId,
    platformRole,
    rbacRoleIds: assignedRole ? [rbacRoleId] : [],
    backfill: false
  };
};

const addUserRoleIfNone = async (userId, roleName) => {
  if (await userHasGatewayRoles(userId)) return null;

  const roleResult = await query(
    `INSERT INTO roles (role_name)
     VALUES ($1)
     ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
     RETURNING role_id, role_name`,
    [roleName],
    { isWrite: true }
  );

  await query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, roleResult.rows[0].role_id],
    { isWrite: true }
  );

  return roleResult.rows[0].role_name;
};

const ensureRbacCatalogRoleMapping = async (username, roleId) => {
  if (userHasRbacCatalogRole(username, roleId)) return;

  if (RBAC_POST_DELAY_MS > 0) {
    await sleep(RBAC_POST_DELAY_MS);
  }

  const rbacUrl = await getRbacServiceBaseUrl();
  await axiosWithRbacRetry(
    () =>
      axios.post(
        `${rbacUrl}/api/v1/rbac/catalog/external-user-role-mappings`,
        { user_id: username, role_id: roleId },
        {
          timeout: 15000,
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          httpsAgent
        }
      ),
    { label: `create RBAC mapping for ${username}` }
  );

  rememberRbacCatalogMapping(username, roleId);
};

const assignUserRole = async (userId, roleName) => {
  const roleResult = await query(
    `INSERT INTO roles (role_name)
     VALUES ($1)
     ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
     RETURNING role_id, role_name`,
    [roleName],
    { isWrite: true }
  );

  await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });

  await query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, roleResult.rows[0].role_id],
    { isWrite: true }
  );

  return roleResult.rows[0].role_name;
};

const syncUserRoleGroups = async (userId, ldapGroupNames = [], ldapProviderId = null) => {
  await query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId], { isWrite: true });

  const syncedGroups = [];
  for (const groupName of ldapGroupNames) {
    let groupResult;
    if (ldapProviderId) {
      groupResult = await query(
        `INSERT INTO role_groups (group_name, ldap_provider_id)
         VALUES ($1, $2)
         ON CONFLICT (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL
         DO UPDATE SET group_name = EXCLUDED.group_name
         RETURNING group_id, group_name`,
        [groupName, ldapProviderId],
        { isWrite: true }
      );
    } else {
      groupResult = await query(
        `INSERT INTO role_groups (group_name)
         VALUES ($1)
         ON CONFLICT (group_name) DO UPDATE SET group_name = EXCLUDED.group_name
         RETURNING group_id, group_name`,
        [groupName],
        { isWrite: true }
      );
    }

    await query(
      `INSERT INTO user_role_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, groupResult.rows[0].group_id],
      { isWrite: true }
    );
    syncedGroups.push(groupResult.rows[0].group_name);
  }
  return syncedGroups;
};

/**
 * Create or refresh gateway user from LDAP. Assigns a default platform role only when
 * the user has no roles in the gateway DB (and no RBAC mappings to backfill).
 * Consumes a platform license slot when creating, reactivating, or assigning first roles.
 */
const provisionUserFromLdap = async (ldapUser, ldapProviderId) => {
  const {
    username,
    email,
    first_name,
    last_name,
    department,
    designation,
    ldap_dn: ldapDn,
    groups
  } = ldapUser;

  if (!username || !email) {
    const missing = [];
    if (!username) missing.push('username (sAMAccountName or login id)');
    if (!email) missing.push('email (mail, userPrincipalName, or LDAP_EMAIL_DOMAIN)');
    const err = new Error(`LDAP user is missing required fields: ${missing.join(', ')}`);
    err.status = 422;
    throw err;
  }

  const existing = await findExistingUserForProvision({
    ldapProviderId,
    ldapDn,
    username,
    email
  });
  const wasDeleted = existing?.is_deleted === true;
  const hadGatewayRoles = existing
    ? await userHasGatewayRoles(existing.user_id)
    : false;

  // New user, soft-deleted reactivation, or first-time role assignment all consume a license slot.
  const needsLicenseSlot = !existing || wasDeleted || !hadGatewayRoles;

  await query('BEGIN', [], { isWrite: true });

  let pendingRbacRoleId = null;
  let pendingRbacRoleName = null;

  try {
    let userId;
    let licenseReservation = null;

    if (needsLicenseSlot) {
      const licenseRoleKeys = await resolveLicenseRoleKeysForProvision({
        username,
        groups,
        ldapProviderId,
        existingUserId: existing?.user_id || null,
        wasDeleted
      });
      licenseReservation = await assertPlatformLicenseSlotAvailable(licenseRoleKeys);
    }

    if (existing) {
      userId = existing.user_id;
      await query(
        `UPDATE users
         SET user_name = $1, user_email = $2, first_name = $3, last_name = $4,
             department = $5, designation = $6, ldap_dn = $7, ldap_provider_id = $8,
             user_active_status = true, is_deleted = false,
             updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $9`,
        [
          username,
          email,
          first_name,
          last_name,
          department,
          designation,
          ldapDn,
          ldapProviderId,
          userId
        ],
        { isWrite: true }
      );
      logLdapEvent('info', wasDeleted ? 'LDAP user reactivated' : 'LDAP user updated', {
        userId,
        username,
        ldapProviderId,
        reactivated: wasDeleted
      });
    } else {
      const insertResult = await query(
        `INSERT INTO users (
           user_name, user_email, first_name, last_name,
           department, designation, ldap_dn, ldap_provider_id, user_active_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
         RETURNING user_id`,
        [
          username,
          email,
          first_name,
          last_name,
          department,
          designation,
          ldapDn,
          ldapProviderId
        ],
        { isWrite: true }
      );
      userId = insertResult.rows[0].user_id;
      logLdapEvent('info', 'LDAP user provisioned', { userId, username, ldapProviderId });
    }

    let consumedLicenseSlot = false;

    if (wasDeleted && hadGatewayRoles) {
      // Soft-delete already decremented license; reactivate re-consumes the slot.
      await incrementPlatformLicenseUsage(licenseReservation.isAdmin);
      consumedLicenseSlot = true;
      logLdapEvent('info', 'LDAP license slot restored on user reactivation', {
        userId,
        username,
        ldapProviderId,
        licenseBucket: licenseReservation.isAdmin ? 'admin' : 'user'
      });
    } else if (!hadGatewayRoles || !existing) {
      const roleSync = await syncDefaultRoleForUser(userId, username, groups, ldapProviderId);
      if (roleSync.assigned && roleSync.rbacRoleId && !roleSync.backfill) {
        pendingRbacRoleId = roleSync.rbacRoleId;
        pendingRbacRoleName = roleSync.platformRole;
        logLdapEvent('info', 'LDAP default role assigned', {
          userId,
          username,
          ldapProviderId,
          platformRole: roleSync.platformRole,
          rbacRoleId: roleSync.rbacRoleId
        });
      }

      if (roleSync.assigned && licenseReservation) {
        await incrementPlatformLicenseUsage(licenseReservation.isAdmin);
        consumedLicenseSlot = true;
        logLdapEvent('info', 'LDAP license slot consumed', {
          userId,
          username,
          ldapProviderId,
          licenseBucket: licenseReservation.isAdmin ? 'admin' : 'user',
          backfill: !!roleSync.backfill
        });
      }
    }

    // Reserved a slot but nothing was assigned (should be rare) — do not increment.
    if (needsLicenseSlot && !consumedLicenseSlot && licenseReservation) {
      logLdapEvent('warn', 'LDAP license slot checked but not consumed', {
        userId,
        username,
        ldapProviderId
      });
    }

    await syncUserRoleGroups(userId, groups || [], ldapProviderId);

    await query('COMMIT', [], { isWrite: true });

    if (pendingRbacRoleId) {
      try {
        await ensureRbacCatalogRoleMapping(username, pendingRbacRoleId);
      } catch (rbacErr) {
        const status = rbacErr.response?.status;
        if (status !== 409) {
          logger.warn('RBAC catalog role mapping failed for LDAP user', {
            username,
            platformRole: pendingRbacRoleName,
            rbacRoleId: pendingRbacRoleId,
            error: rbacErr.message,
            status
          });
        }
      }
    }

    return fetchUserWithRoles(userId);
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => {});
    logger.error('LDAP user provisioning failed', { username, ldapProviderId, error: error.message });
    throw error;
  }
};

const deactivateUser = async (userId, reason = 'ldap_deprovision') => {
  await query(
    `UPDATE users SET user_active_status = false, updated_at = CURRENT_TIMESTAMP WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );

  await query(
    `UPDATE user_sessions SET is_active = false, revoked = true, last_seen = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_active = true`,
    [userId],
    { isWrite: true }
  );

  logLdapEvent('warn', 'LDAP user deactivated', { userId, reason });
};

module.exports = {
  fetchUserWithRoles,
  findUserByLdapDn,
  findUserByUsername,
  findExistingUserForProvision,
  provisionUserFromLdap,
  deactivateUser,
  assignUserRole,
  syncUserRoleGroups,
  beginLdapRbacSyncContext,
  endLdapRbacSyncContext,
  assertActivePlatformLicense
};
