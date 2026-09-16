const { query } = require('../../database/db');
const { MFA_STATUS } = require('./mfa.constants');

const resolveMfaStatus = (row) => {
  if (!row?.totp_enabled) return MFA_STATUS.OFF;
  if (!row.totp_verified_at) return MFA_STATUS.PENDING_ENROLLMENT;
  return MFA_STATUS.ENROLLED;
};

const loadUserMfaById = async (userId) => {
  const result = await query(
    `SELECT user_id, user_name, user_email, user_active_status, admin_id, realm,
            ldap_provider_id,
            totp_enabled, totp_secret_encrypted, totp_verified_at,
            totp_last_used_at, totp_last_used_step, totp_enrolled_by
     FROM users
     WHERE user_id = $1 AND is_deleted = false
     LIMIT 1`,
    [userId]
  );
  return result.rows[0] || null;
};

const loadUserMfaWithRoles = async (userId) => {
  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id, u.realm,
            u.ldap_provider_id,
            u.totp_enabled, u.totp_secret_encrypted, u.totp_verified_at,
            u.totp_last_used_at, u.totp_last_used_step, u.totp_enrolled_by,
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
     WHERE u.user_id = $1 AND u.is_deleted = false
     GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id, u.realm,
              u.ldap_provider_id, u.totp_enabled, u.totp_secret_encrypted, u.totp_verified_at,
              u.totp_last_used_at, u.totp_last_used_step, u.totp_enrolled_by`,
    [userId]
  );
  return result.rows[0] || null;
};

const saveEncryptedSecret = async (userId, encryptedSecret) => {
  await query(
    `UPDATE users
     SET totp_secret_encrypted = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_deleted = false`,
    [userId, encryptedSecret],
    { isWrite: true }
  );
};

const markEnrollmentVerified = async (userId, usedStep) => {
  await query(
    `UPDATE users
     SET totp_verified_at = COALESCE(totp_verified_at, CURRENT_TIMESTAMP),
         totp_last_used_at = CURRENT_TIMESTAMP,
         totp_last_used_step = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1`,
    [userId, usedStep],
    { isWrite: true }
  );
};

const updateLastUsedStep = async (userId, usedStep) => {
  await query(
    `UPDATE users
     SET totp_last_used_at = CURRENT_TIMESTAMP,
         totp_last_used_step = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1`,
    [userId, usedStep],
    { isWrite: true }
  );
};

const adminEnableMfa = async (targetUserId, adminUserId) => {
  await query(
    `UPDATE users
     SET totp_enabled = true,
         totp_secret_encrypted = NULL,
         totp_verified_at = NULL,
         totp_last_used_at = NULL,
         totp_last_used_step = NULL,
         totp_enrolled_by = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_deleted = false`,
    [targetUserId, adminUserId],
    { isWrite: true }
  );
};

const adminDisableMfa = async (targetUserId) => {
  await query(
    `UPDATE users
     SET totp_enabled = false,
         totp_secret_encrypted = NULL,
         totp_verified_at = NULL,
         totp_last_used_at = NULL,
         totp_last_used_step = NULL,
         totp_enrolled_by = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_deleted = false`,
    [targetUserId],
    { isWrite: true }
  );
};

const adminResetMfa = async (targetUserId, adminUserId) => {
  await query(
    `UPDATE users
     SET totp_enabled = true,
         totp_secret_encrypted = NULL,
         totp_verified_at = NULL,
         totp_last_used_at = NULL,
         totp_last_used_step = NULL,
         totp_enrolled_by = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_deleted = false`,
    [targetUserId, adminUserId],
    { isWrite: true }
  );
};

module.exports = {
  resolveMfaStatus,
  loadUserMfaById,
  loadUserMfaWithRoles,
  saveEncryptedSecret,
  markEnrollmentVerified,
  updateLastUsedStep,
  adminEnableMfa,
  adminDisableMfa,
  adminResetMfa,
};
