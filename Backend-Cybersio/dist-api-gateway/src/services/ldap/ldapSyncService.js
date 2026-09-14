const { query } = require('../../database/db');
const logger = require('../../utils/logger');
const {
  withLdapClient,
  bindServiceAccount,
  searchEntries
} = require('../../ldap/connectionManager');
const {
  assertLdapConfigured,
  getLdapConfig,
  getLdapProviderIds,
  resolveLdapProviderId
} = require('../../ldap/config');
const { mapLdapEntryToUser } = require('../../ldap/attributeMapper');
const { groupCnFromDn } = require('../../ldap/roleMapper');
const {
  startSyncAudit,
  completeSyncAudit,
  failSyncAudit,
  logLdapEvent
} = require('./ldapAuditService');
const {
  provisionUserFromLdap,
  deactivateUser,
  findUserByLdapDn,
  beginLdapRbacSyncContext,
  endLdapRbacSyncContext,
  assertActivePlatformLicense
} = require('./ldapProvisioningService');

const USER_SYNC_ATTRS = [
  'dn',
  'sAMAccountName',
  'userPrincipalName',
  'cn',
  'mail',
  'proxyAddresses',
  'memberOf',
  'department',
  'title',
  'userAccountControl'
];

const GROUP_SYNC_ATTRS = ['dn', 'cn', 'description'];

const formatLicenseSkipLogMessage = ({
  username,
  email,
  ldapProviderId,
  code,
  error,
  licenseDetails
}) => {
  const parts = [
    `username=${username || 'unknown'}`,
    email ? `email=${email}` : null,
    ldapProviderId ? `provider=${ldapProviderId}` : null,
    code ? `code=${code}` : null,
    error ? `reason=${error}` : null
  ].filter(Boolean);

  if (licenseDetails) {
    if (licenseDetails.current_users != null && licenseDetails.max_users != null) {
      parts.push(`users=${licenseDetails.current_users}/${licenseDetails.max_users}`);
    }
    if (licenseDetails.current_admins != null && licenseDetails.max_admins != null) {
      parts.push(`admins=${licenseDetails.current_admins}/${licenseDetails.max_admins}`);
    }
  }

  return `LDAP user skipped due to platform license (${parts.join(', ')})`;
};

const resolveSyncProviderId = (ldapProviderId) => {
  const providerId = resolveLdapProviderId({ providerId: ldapProviderId });
  if (!providerId) {
    const err = new Error('ldapProviderId is required when multiple LDAP providers are configured');
    err.status = 400;
    err.code = 'LDAP_PROVIDER_REQUIRED';
    throw err;
  }
  return providerId;
};

const deprovisionMissingLdapUsers = async (seenDns, summary, ldapProviderId) => {
  const result = await query(
    `SELECT user_id, ldap_dn FROM users
     WHERE ldap_provider_id = $1 AND ldap_dn IS NOT NULL
       AND is_deleted = false AND user_active_status = true`,
    [ldapProviderId]
  );

  for (const row of result.rows) {
    if (!seenDns.has(row.ldap_dn)) {
      await deactivateUser(row.user_id, 'ldap_user_removed');
      summary.recordsDeactivated += 1;
    }
  }
};

const syncUsersForProvider = async (ldapProviderId, triggeredBy = 'api') => {
  const config = assertLdapConfigured(ldapProviderId);
  const { auditId } = await startSyncAudit('users', triggeredBy, ldapProviderId);

  const summary = {
    ldapProviderId,
    status: 'success',
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsDeactivated: 0,
    recordsSkippedLicense: 0
  };

  const seenDns = new Set();
  const licenseSkippedUsers = [];

  try {
    await assertActivePlatformLicense();

    const entries = await withLdapClient(async (client) => {
      await bindServiceAccount(client, config);
      return searchEntries(
        client,
        config.userSearchBase,
        config.userSyncFilter,
        USER_SYNC_ATTRS
      );
    }, ldapProviderId);

    const { emailDomain } = getLdapConfig(ldapProviderId);

    await beginLdapRbacSyncContext();

    try {
      for (const entry of entries) {
        summary.recordsProcessed += 1;
        const ldapUser = mapLdapEntryToUser(entry, { emailDomain });
        if (!ldapUser.username || !ldapUser.email) continue;

        seenDns.add(ldapUser.ldap_dn);

        if (ldapUser.disabled) {
          const existing = ldapUser.ldap_dn
            ? await findUserByLdapDn(ldapUser.ldap_dn, ldapProviderId)
            : null;
          if (existing) {
            await deactivateUser(existing.user_id, 'ldap_account_disabled');
            summary.recordsDeactivated += 1;
          }
          continue;
        }

        const before = ldapUser.ldap_dn
          ? await findUserByLdapDn(ldapUser.ldap_dn, ldapProviderId)
          : null;

        try {
          await provisionUserFromLdap(ldapUser, ldapProviderId);
        } catch (provisionError) {
          const licenseCodes = new Set([
            'ADMIN_LICENSE_LIMIT_EXCEEDED',
            'USER_LICENSE_LIMIT_EXCEEDED',
            'PLATFORM_LICENSE_NOT_ACTIVE'
          ]);
          if (licenseCodes.has(provisionError.code) || provisionError.status === 403) {
            summary.recordsSkippedLicense += 1;
            const skipMeta = {
              username: ldapUser.username,
              email: ldapUser.email,
              ldapProviderId,
              ldapDn: ldapUser.ldap_dn,
              code: provisionError.code,
              error: provisionError.message,
              licenseDetails: provisionError.details || null
            };
            licenseSkippedUsers.push(skipMeta);
            const skipMessage = formatLicenseSkipLogMessage(skipMeta);
            logger.warn(skipMessage, skipMeta);
            logLdapEvent('warn', skipMessage, skipMeta);
            continue;
          }
          throw provisionError;
        }

        if (!before) summary.recordsCreated += 1;
        else summary.recordsUpdated += 1;
      }
    } finally {
      endLdapRbacSyncContext();
    }

    await deprovisionMissingLdapUsers(seenDns, summary, ldapProviderId);

    if (summary.recordsSkippedLicense > 0) {
      const skippedUsernames = licenseSkippedUsers.map((u) => u.username).join(', ');
      logger.warn(
        `LDAP sync completed with ${summary.recordsSkippedLicense} user(s) skipped due to platform license: ${skippedUsernames}`,
        {
          ldapProviderId,
          recordsSkippedLicense: summary.recordsSkippedLicense,
          skippedUsers: licenseSkippedUsers.map((u) => u.username)
        }
      );
    }

    await completeSyncAudit(auditId, summary);
    logLdapEvent('info', 'LDAP user sync finished', summary);

    return { success: true, message: 'LDAP users synchronized', summary };
  } catch (error) {
    await failSyncAudit(auditId, error.message);
    const err = new Error(`LDAP user sync failed: ${error.message}`);
    err.status = error.status || 500;
    throw err;
  }
};

const syncUsers = async (triggeredBy = 'api', ldapProviderId) => {
  if (ldapProviderId) {
    return syncUsersForProvider(resolveSyncProviderId(ldapProviderId), triggeredBy);
  }

  const providerIds = getLdapProviderIds();
  if (!providerIds.length) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  if (providerIds.length === 1) {
    return syncUsersForProvider(providerIds[0], triggeredBy);
  }

  const results = [];
  for (const id of providerIds) {
    results.push(await syncUsersForProvider(id, triggeredBy));
  }

  return {
    success: true,
    message: 'LDAP users synchronized for all providers',
    providers: results
  };
};

const syncGroupsForProvider = async (ldapProviderId, triggeredBy = 'api') => {
  const config = assertLdapConfigured(ldapProviderId);
  const { roleMapping } = getLdapConfig(ldapProviderId);
  const { auditId } = await startSyncAudit('groups', triggeredBy, ldapProviderId);

  const summary = {
    ldapProviderId,
    status: 'success',
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsDeactivated: 0
  };

  try {
    const entries = await withLdapClient(async (client) => {
      await bindServiceAccount(client, config);
      return searchEntries(
        client,
        config.groupSearchBase,
        config.groupSyncFilter,
        GROUP_SYNC_ATTRS
      );
    }, ldapProviderId);

    for (const entry of entries) {
      summary.recordsProcessed += 1;
      const groupName = entry.cn || groupCnFromDn(entry.dn);
      if (!groupName) continue;

      const groupResult = await query(
        `INSERT INTO role_groups (group_name, ldap_dn, ldap_provider_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL
         DO UPDATE SET ldap_dn = EXCLUDED.ldap_dn
         RETURNING group_id, group_name`,
        [groupName, entry.dn || null, ldapProviderId],
        { isWrite: true }
      );

      const platformRole = roleMapping[groupName];
      if (platformRole) {
        const roleResult = await query(
          `INSERT INTO roles (role_name)
           VALUES ($1)
           ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
           RETURNING role_id`,
          [platformRole],
          { isWrite: true }
        );

        await query(
          `INSERT INTO role_group_mappings (group_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [groupResult.rows[0].group_id, roleResult.rows[0].role_id],
          { isWrite: true }
        );
      }

      summary.recordsUpdated += 1;
    }

    await completeSyncAudit(auditId, summary);
    logLdapEvent('info', 'LDAP group sync finished', summary);

    return { success: true, message: 'LDAP groups synchronized', summary };
  } catch (error) {
    await failSyncAudit(auditId, error.message);
    const err = new Error(`LDAP group sync failed: ${error.message}`);
    err.status = error.status || 500;
    throw err;
  }
};

const syncGroups = async (triggeredBy = 'api', ldapProviderId) => {
  if (ldapProviderId) {
    return syncGroupsForProvider(resolveSyncProviderId(ldapProviderId), triggeredBy);
  }

  const providerIds = getLdapProviderIds();
  if (!providerIds.length) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  if (providerIds.length === 1) {
    return syncGroupsForProvider(providerIds[0], triggeredBy);
  }

  const results = [];
  for (const id of providerIds) {
    results.push(await syncGroupsForProvider(id, triggeredBy));
  }

  return {
    success: true,
    message: 'LDAP groups synchronized for all providers',
    providers: results
  };
};

module.exports = {
  syncUsers,
  syncGroups,
  syncUsersForProvider,
  syncGroupsForProvider
};
