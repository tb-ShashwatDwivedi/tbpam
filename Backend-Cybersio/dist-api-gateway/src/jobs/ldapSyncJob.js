const cron = require('node-cron');
const { getLdapProviderIds, isLdapServiceConfigured } = require('../ldap/config');
const { syncUsers, syncGroups } = require('../services/ldap/ldapSyncService');
const logger = require('../utils/logger');

let scheduledTask = null;

/**
 * Optional scheduled LDAP sync when LDAP_SYNC_CRON is set (standard cron expression).
 */
const startLdapSyncJob = () => {
  const cronExpr = process.env.LDAP_SYNC_CRON;
  if (!cronExpr || !String(cronExpr).trim()) {
    return null;
  }

  const providerIds = getLdapProviderIds().filter((id) => isLdapServiceConfigured(id));
  if (!providerIds.length) {
    logger.warn(
      'LDAP_SYNC_CRON is set but no LDAP provider has a service account configured; sync job not started'
    );
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule(cronExpr, async () => {
    try {
      logger.info('Scheduled LDAP sync started', { providers: providerIds });
      for (const providerId of providerIds) {
        await syncGroups('cron', providerId);
        await syncUsers('cron', providerId);
      }
      logger.info('Scheduled LDAP sync completed', { providers: providerIds });
    } catch (error) {
      logger.error('Scheduled LDAP sync failed', { error: error.message });
    }
  });

  logger.info('LDAP sync cron job registered', { cron: cronExpr, providers: providerIds });
  return scheduledTask;
};

const stopLdapSyncJob = () => {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
};

module.exports = {
  startLdapSyncJob,
  stopLdapSyncJob
};
