const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { MFA_PURPOSE } = require('./mfa.constants');
const { verifyMfaChallenge } = require('./mfa.challengeToken');

const extractMfaToken = (req) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return req.body?.mfaToken || req.body?.mfa_token || null;
};

const requireMfaChallenge = (expectedPurpose) => (req, res, next) => {
  try {
    const token = extractMfaToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'MFA_TOKEN_REQUIRED',
        message: 'MFA challenge token is required',
      });
    }
    req.mfaChallenge = verifyMfaChallenge(token, expectedPurpose);
    req.mfaToken = token;
    return next();
  } catch (error) {
    const status = error.status || 401;
    return res.status(status).json({
      success: false,
      code: error.code || 'INVALID_MFA_CHALLENGE',
      message: error.message || 'Invalid or expired MFA challenge token',
    });
  }
};

const mfaVerifyRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: Number.parseInt(process.env.MFA_VERIFY_RATE_LIMIT_MAX, 10) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = req.ip || 'unknown';
    const userId = req.mfaChallenge?.user_id || req.mfaChallenge?.sub || 'anon';
    return `mfa-verify:${ip}:${userId}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'MFA_RATE_LIMITED',
      message: 'Too many MFA attempts. Please try again later.',
    });
  },
});

const requireMfaAdmin = (req, res, next) => {
  const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
  const normalized = roles.map((r) => String(r).toLowerCase());
  const allowed = ['super_admin', 'admin', 'cybersio-admin', 'tbiam-admin'];
  const isAdmin = normalized.some((r) => allowed.includes(r));
  if (!isAdmin) {
    return res.status(403).json({
      success: false,
      code: 'MFA_ADMIN_REQUIRED',
      message: 'Administrator privileges are required',
    });
  }
  return next();
};

module.exports = {
  extractMfaToken,
  requireMfaChallenge,
  requireMfaChallengeLogin: requireMfaChallenge(MFA_PURPOSE.LOGIN),
  requireMfaChallengeEnroll: requireMfaChallenge(MFA_PURPOSE.ENROLL),
  requireMfaChallengeAny: requireMfaChallenge(null),
  mfaVerifyRateLimit,
  requireMfaAdmin,
};
