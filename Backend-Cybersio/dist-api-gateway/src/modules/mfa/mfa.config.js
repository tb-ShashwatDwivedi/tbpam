const getMfaChallengeSecret = () => {
  const secret =
    process.env.MFA_CHALLENGE_JWT_SECRET ||
    process.env.JWT_SECRET;
  if (!secret) {
    const err = new Error('MFA challenge secret is not configured');
    err.status = 503;
    throw err;
  }
  return secret;
};

const getMfaChallengeExpiry = () =>
  process.env.MFA_CHALLENGE_EXPIRY || '5m';

const getTotpIssuer = () =>
  process.env.MFA_TOTP_ISSUER || 'CyberSIO';

const getTotpWindow = () => {
  const parsed = Number.parseInt(process.env.MFA_TOTP_WINDOW, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
};

module.exports = {
  getMfaChallengeSecret,
  getMfaChallengeExpiry,
  getTotpIssuer,
  getTotpWindow,
};
