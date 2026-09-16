const { query } = require('../database/db');
const logger = require('../utils/logger');

/**
 * Persist license configuration audit events (create, update, activate, deactivate, etc.)
 */
async function logLicenseAudit({
  licenseId = null,
  productId = null,
  action,
  performedBy = null,
  username = null,
  details = {},
  ipAddress = null,
}) {
  try {
    await query(
      `INSERT INTO license_audit_log
        (license_id, product_id, action, performed_by, username, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [
        licenseId,
        productId,
        action,
        performedBy,
        username,
        JSON.stringify(details || {}),
        ipAddress,
      ],
      { isWrite: true }
    );
  } catch (error) {
    logger.error('Failed to write license audit log', {
      action,
      licenseId,
      error: error.message,
    });
  }
}

function auditFromRequest(req, base = {}) {
  return {
    performedBy: req.user?.userId || req.user?.admin_id || null,
    username: req.user?.user_name || req.user?.username || null,
    ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
    ...base,
  };
}

async function getLicenseAuditLogs({ limit = 100, offset = 0, licenseId = null } = {}) {
  const params = [];
  let where = '';

  if (licenseId != null) {
    params.push(Number(licenseId));
    where = `WHERE lal.license_id = $${params.length}`;
  }

  params.push(Math.min(Math.max(Number(limit) || 100, 1), 500));
  const limitIdx = params.length;
  params.push(Math.max(Number(offset) || 0, 0));
  const offsetIdx = params.length;

  const { rows } = await query(
    `SELECT
       lal.audit_id,
       lal.license_id,
       lal.product_id,
       p.name AS product_name,
       lal.action,
       lal.performed_by,
       lal.username,
       lal.details,
       lal.ip_address,
       lal.created_at
     FROM license_audit_log lal
     LEFT JOIN products p ON p.product_id = lal.product_id
     ${where}
     ORDER BY lal.created_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  return { audits: rows, count: rows.length };
}

module.exports = {
  logLicenseAudit,
  auditFromRequest,
  getLicenseAuditLogs,
};
