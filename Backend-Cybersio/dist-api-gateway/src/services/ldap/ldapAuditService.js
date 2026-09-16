const { query } = require('../../database/db');
const logger = require('../../utils/logger');

const logLdapEvent = (level, message, meta = {}) => {
  const safeMeta = { ...meta };
  delete safeMeta.password;
  delete safeMeta.bindPassword;

  if (level === 'error') {
    logger.error(message, safeMeta);
  } else if (level === 'warn') {
    logger.warn(message, safeMeta);
  } else {
    logger.info(message, safeMeta);
  }
};

const startSyncAudit = async (syncType, triggeredBy = 'api', ldapProviderId = null) => {
  const result = await query(
    `INSERT INTO ldap_sync_audit (sync_type, triggered_by, ldap_provider_id, status)
     VALUES ($1, $2, $3, 'running')
     RETURNING audit_id`,
    [syncType, triggeredBy, ldapProviderId],
    { isWrite: true }
  );

  logLdapEvent('info', 'LDAP sync started', {
    syncType,
    triggeredBy,
    ldapProviderId,
    auditId: result.rows[0].audit_id
  });
  return { auditId: result.rows[0].audit_id };
};

const completeSyncAudit = async (auditId, summary = {}) => {
  await query(
    `UPDATE ldap_sync_audit
     SET status = $2,
         records_processed = $3,
         records_created = $4,
         records_updated = $5,
         records_deactivated = $6,
         completed_at = CURRENT_TIMESTAMP
     WHERE audit_id = $1`,
    [
      auditId,
      summary.status || 'success',
      summary.recordsProcessed || 0,
      summary.recordsCreated || 0,
      summary.recordsUpdated || 0,
      summary.recordsDeactivated || 0
    ],
    { isWrite: true }
  );
};

const failSyncAudit = async (auditId, errorMessage) => {
  await query(
    `UPDATE ldap_sync_audit
     SET status = 'failed',
         error_message = $2,
         completed_at = CURRENT_TIMESTAMP
     WHERE audit_id = $1`,
    [auditId, errorMessage],
    { isWrite: true }
  ).catch((err) => {
    logger.error('Failed to record LDAP sync audit failure', { auditId, error: err.message });
  });
};

module.exports = {
  logLdapEvent,
  startSyncAudit,
  completeSyncAudit,
  failSyncAudit
};
