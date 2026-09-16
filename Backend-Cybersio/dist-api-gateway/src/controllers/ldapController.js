const { testLdapConnection } = require('../ldap/connectionManager');
const { syncUsers, syncGroups } = require('../services/ldap/ldapSyncService');
const { logLdapEvent } = require('../services/ldap/ldapAuditService');

const ldapController = {};

ldapController.testConnection = async (req, res) => {
  const providerId = req.ldapProviderId || req.body?.ldapProviderId || req.query?.ldapProviderId;
  const result = await testLdapConnection(providerId);
  logLdapEvent('info', 'LDAP connection test succeeded', {
    ldapProviderId: result.details?.ldapProviderId,
    triggeredBy: req.user?.username || 'anonymous'
  });
  res.json(result);
};

ldapController.syncUsers = async (req, res) => {
  const triggeredBy =
    req.body?.triggeredBy || req.user?.username || req.user?.user_id || 'api';
  const providerId = req.ldapProviderId || req.body?.ldapProviderId;
  const result = await syncUsers(triggeredBy, providerId);
  res.json(result);
};

ldapController.syncGroups = async (req, res) => {
  const triggeredBy =
    req.body?.triggeredBy || req.user?.username || req.user?.user_id || 'api';
  const providerId = req.ldapProviderId || req.body?.ldapProviderId;
  const result = await syncGroups(triggeredBy, providerId);
  res.json(result);
};

module.exports = ldapController;
