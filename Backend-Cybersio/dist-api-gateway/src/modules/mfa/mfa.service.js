const { generateSecret, generateURI, verifySync } = require('otplib');
const QRCode = require('qrcode');
const { query } = require('../../database/db');
const encryptData = require('../../utils/encryptData');
const { ApiError } = require('../../middleware/errorHandler');
const {
  MFA_STATUS,
  MFA_PURPOSE,
} = require('./mfa.constants');
const { getTotpIssuer, getTotpWindow } = require('./mfa.config');
const { signMfaChallenge } = require('./mfa.challengeToken');
const {
  resolveMfaStatus,
  loadUserMfaById,
  loadUserMfaWithRoles,
  saveEncryptedSecret,
  markEnrollmentVerified,
  updateLastUsedStep,
  adminEnableMfa,
  adminDisableMfa,
  adminResetMfa,
} = require('./mfa.repository');
const { writeMfaAudit, MFA_AUDIT } = require('./mfa.audit');

const pendingLoginContext = new Map();
const CONTEXT_TTL_MS = 5 * 60 * 1000;

const verifyTotpWithReplayProtection = ({ secret, token, lastUsedStep }) => {
  const result = verifySync({
    secret,
    token: String(token || '').trim(),
    epochTolerance: getTotpWindow(),
    afterTimeStep: lastUsedStep != null ? Number(lastUsedStep) : undefined,
  });

  if (!result?.valid) {
    return { valid: false, usedStep: null };
  }

  return { valid: true, usedStep: result.timeStep };
};

const storePendingContext = (jti, payload) => {
  pendingLoginContext.set(jti, {
    ...payload,
    expiresAt: Date.now() + CONTEXT_TTL_MS,
  });
};

const peekPendingContext = (jti) => {
  const entry = pendingLoginContext.get(jti);
  if (!entry) {
    return null;
  }
  if (Date.now() > entry.expiresAt) {
    pendingLoginContext.delete(jti);
    return null;
  }
  return entry;
};

/** Remove pending login context only after successful MFA verification. */
const releasePendingContext = (jti) => {
  pendingLoginContext.delete(jti);
};

const assertMfaLicensed = async () => {
  const result = await query(
    `SELECT metadata
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1`
  );
  const lic = result.rows[0];
  const enabled =
    lic?.metadata?.mfa_capability === true ||
    lic?.metadata?.mfa_capability === 'true';
  if (!enabled) {
    const err = new Error('MFA is not enabled in the platform license');
    err.status = 403;
    err.code = 'MFA_NOT_LICENSED';
    throw err;
  }
};

const decryptUserSecret = (encrypted) => {
  if (!encrypted) return null;
  const plain = encryptData.decrypt(encrypted);
  return plain || null;
};

const evaluatePostPasswordAuth = async ({
  user,
  authProvider,
  credentials = {},
  loginOptions = {},
}) => {
  if (!user?.totp_enabled) {
    return { required: false };
  }

  const status = resolveMfaStatus(user);
  const purpose =
    status === MFA_STATUS.ENROLLED ? MFA_PURPOSE.LOGIN : MFA_PURPOSE.ENROLL;

  const challenge = signMfaChallenge({
    userId: user.user_id,
    username: user.user_name,
    authProvider,
    purpose,
  });

  storePendingContext(challenge.jti, {
    credentials,
    loginOptions,
    authProvider,
    userId: user.user_id,
  });

  if (purpose === MFA_PURPOSE.ENROLL) {
    return {
      required: true,
      enrollmentRequired: true,
      mfaRequired: false,
      mfaPurpose: MFA_PURPOSE.ENROLL,
      mfaToken: challenge.token,
    };
  }

  return {
    required: true,
    enrollmentRequired: false,
    mfaRequired: true,
    mfaPurpose: MFA_PURPOSE.LOGIN,
    mfaToken: challenge.token,
  };
};

const buildOtpAuthUri = (user) => {
  const secret = generateSecret();
  const issuer = getTotpIssuer();
  const uri = generateURI({
    issuer,
    label: user.user_name,
    secret,
  });
  return { secret, uri };
};

/**
 * Resolve stored TOTP secret or create once during pending enrollment.
 * Same secret is reused for all subsequent QR displays and verifications.
 */
const ensureUserTotpSecretPlain = async (user) => {
  let secretPlain = decryptUserSecret(user.totp_secret_encrypted);
  if (secretPlain) {
    return secretPlain;
  }

  if (user.totp_verified_at) {
    throw new ApiError(500, 'MFA is misconfigured', true, '', 'MFA_SECRET_MISSING');
  }

  const generated = buildOtpAuthUri(user);
  secretPlain = generated.secret;
  const encrypted = encryptData.encrypt(secretPlain);
  await saveEncryptedSecret(user.user_id, encrypted);
  return secretPlain;
};

const buildQrPayloadFromUser = async (user) => {
  const secretPlain = await ensureUserTotpSecretPlain(user);
  const issuer = getTotpIssuer();
  const otpauthUrl = generateURI({
    issuer,
    label: user.user_name,
    secret: secretPlain,
  });
  const qrCode = await QRCode.toDataURL(otpauthUrl);

  return {
    issuer,
    accountName: user.user_name,
    qrCode,
    digits: 6,
    period: 30,
    enrolled: Boolean(user.totp_verified_at),
    mfaStatus: resolveMfaStatus(user),
  };
};

/**
 * QR payload for pending enrollment only (no QR after user is enrolled).
 */
const getQrCodePayload = async (decodedChallenge) => {
  const userId = decodedChallenge.user_id || decodedChallenge.sub;
  const user = await loadUserMfaById(userId);
  if (!user || !user.user_active_status) {
    throw new ApiError(404, 'User not found or inactive', true, '', 'USER_NOT_FOUND');
  }
  if (!user.totp_enabled) {
    throw new ApiError(400, 'MFA is not enabled for this user', true, '', 'MFA_NOT_ENABLED');
  }
  if (user.totp_verified_at) {
    throw new ApiError(400, 'MFA is already enrolled', true, '', 'MFA_ALREADY_ENROLLED');
  }

  const qr = await buildQrPayloadFromUser(user);
  return {
    ...qr,
    enrollmentRequired: true,
  };
};

/** First-time enrollment: returns QR while pending enrollment only. */
const getEnrollmentPayload = async (decodedChallenge) => {
  return getQrCodePayload(decodedChallenge);
};

const verifyEnrollmentOtp = async ({
  decodedChallenge,
  otp,
  finalizeLogin,
  auditMeta = {},
}) => {
  const ctx = peekPendingContext(decodedChallenge.jti);
  if (!ctx) {
    throw new ApiError(401, 'MFA challenge expired', true, '', 'MFA_CHALLENGE_EXPIRED');
  }

  const user = await loadUserMfaWithRoles(decodedChallenge.user_id);
  if (!user || !user.user_active_status) {
    throw new ApiError(404, 'User not found or inactive', true, '', 'USER_NOT_FOUND');
  }

  const secretPlain = decryptUserSecret(user.totp_secret_encrypted);
  if (!secretPlain) {
    throw new ApiError(400, 'Enrollment not initialized', true, '', 'MFA_ENROLLMENT_NOT_STARTED');
  }

  const check = verifyTotpWithReplayProtection({
    secret: secretPlain,
    token: otp,
    lastUsedStep: user.totp_last_used_step,
  });

  if (!check.valid) {
    await writeMfaAudit({
      action: MFA_AUDIT.LOGIN_FAILED,
      targetUserId: user.user_id,
      targetUsername: user.user_name,
      statusCode: 401,
      ...auditMeta,
      metadata: { phase: 'enrollment_verify' },
    });
    throw new ApiError(401, 'Invalid authentication code', true, '', 'MFA_INVALID_OTP');
  }

  releasePendingContext(decodedChallenge.jti);

  await markEnrollmentVerified(user.user_id, check.usedStep);

  await writeMfaAudit({
    action: MFA_AUDIT.ENROLLMENT_COMPLETE,
    targetUserId: user.user_id,
    targetUsername: user.user_name,
    statusCode: 200,
    ...auditMeta,
  });

  return finalizeLogin(user, ctx.credentials || {}, ctx.loginOptions || {});
};

const verifyLoginOtp = async ({
  decodedChallenge,
  otp,
  finalizeLogin,
  auditMeta = {},
}) => {
  const ctx = peekPendingContext(decodedChallenge.jti);
  if (!ctx) {
    throw new ApiError(401, 'MFA challenge expired', true, '', 'MFA_CHALLENGE_EXPIRED');
  }

  const user = await loadUserMfaWithRoles(decodedChallenge.user_id);
  if (!user || !user.user_active_status) {
    throw new ApiError(404, 'User not found or inactive', true, '', 'USER_NOT_FOUND');
  }
  if (!user.totp_enabled || !user.totp_verified_at) {
    throw new ApiError(403, 'MFA enrollment required', true, '', 'MFA_ENROLLMENT_REQUIRED');
  }

  const secretPlain = decryptUserSecret(user.totp_secret_encrypted);
  if (!secretPlain) {
    throw new ApiError(500, 'MFA is misconfigured', true, '', 'MFA_SECRET_MISSING');
  }

  const check = verifyTotpWithReplayProtection({
    secret: secretPlain,
    token: otp,
    lastUsedStep: user.totp_last_used_step,
  });

  if (!check.valid) {
    await writeMfaAudit({
      action: MFA_AUDIT.LOGIN_FAILED,
      targetUserId: user.user_id,
      targetUsername: user.user_name,
      statusCode: 401,
      ...auditMeta,
      metadata: { phase: 'login_verify' },
    });
    throw new ApiError(401, 'Invalid authentication code', true, '', 'MFA_INVALID_OTP');
  }

  releasePendingContext(decodedChallenge.jti);

  await updateLastUsedStep(user.user_id, check.usedStep);

  return finalizeLogin(user, ctx.credentials || {}, ctx.loginOptions || {});
};

const getMfaStatusForUser = async (targetUserId) => {
  const user = await loadUserMfaById(targetUserId);
  if (!user) {
    throw new ApiError(404, 'User not found', true, '', 'USER_NOT_FOUND');
  }
  return {
    userId: user.user_id,
    username: user.user_name,
    mfaStatus: resolveMfaStatus(user),
    totpEnabled: Boolean(user.totp_enabled),
    enrolledAt: user.totp_verified_at,
  };
};

const getUserForMfaGate = (userId) => loadUserMfaWithRoles(userId);

const enableMfaForUser = async ({ adminUserId, targetUserId, auditMeta = {} }) => {
  await assertMfaLicensed();
  const target = await loadUserMfaById(targetUserId);
  if (!target) {
    throw new ApiError(404, 'User not found', true, '', 'USER_NOT_FOUND');
  }
  await adminEnableMfa(targetUserId, adminUserId);
  await writeMfaAudit({
    action: MFA_AUDIT.ENABLED,
    actorUserId: adminUserId,
    targetUserId,
    targetUsername: target.user_name,
    statusCode: 200,
    ...auditMeta,
  });
  return getMfaStatusForUser(targetUserId);
};

const disableMfaForUser = async ({ adminUserId, targetUserId, auditMeta = {} }) => {
  const target = await loadUserMfaById(targetUserId);
  if (!target) {
    throw new ApiError(404, 'User not found', true, '', 'USER_NOT_FOUND');
  }
  await adminDisableMfa(targetUserId);
  await writeMfaAudit({
    action: MFA_AUDIT.DISABLED,
    actorUserId: adminUserId,
    targetUserId,
    targetUsername: target.user_name,
    statusCode: 200,
    ...auditMeta,
  });
  return getMfaStatusForUser(targetUserId);
};

const resetMfaForUser = async ({ adminUserId, targetUserId, auditMeta = {} }) => {
  await assertMfaLicensed();
  const target = await loadUserMfaById(targetUserId);
  if (!target) {
    throw new ApiError(404, 'User not found', true, '', 'USER_NOT_FOUND');
  }
  await adminResetMfa(targetUserId, adminUserId);
  await writeMfaAudit({
    action: MFA_AUDIT.RESET,
    actorUserId: adminUserId,
    targetUserId,
    targetUsername: target.user_name,
    statusCode: 200,
    ...auditMeta,
  });
  return getMfaStatusForUser(targetUserId);
};

const mapUserMfaStatusField = (userRow) => ({
  ...userRow,
  mfa_status: resolveMfaStatus(userRow),
});

module.exports = {
  resolveMfaStatus,
  mapUserMfaStatusField,
  assertMfaLicensed,
  getUserForMfaGate,
  evaluatePostPasswordAuth,
  getQrCodePayload,
  getEnrollmentPayload,
  verifyEnrollmentOtp,
  verifyLoginOtp,
  getMfaStatusForUser,
  enableMfaForUser,
  disableMfaForUser,
  resetMfaForUser,
};
