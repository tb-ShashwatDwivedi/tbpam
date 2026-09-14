const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const {
  getMfaChallengeSecret,
  getMfaChallengeExpiry,
} = require('./mfa.config');
const { MFA_PURPOSE } = require('./mfa.constants');

const signMfaChallenge = ({ userId, username, authProvider, purpose }) => {
  const jti = crypto.randomUUID();
  const payload = {
    typ: 'mfa_challenge',
    sub: userId,
    user_id: userId,
    username,
    auth_provider: authProvider,
    purpose,
    jti,
  };
  const token = jwt.sign(payload, getMfaChallengeSecret(), {
    expiresIn: getMfaChallengeExpiry(),
  });
  return { token, jti, purpose };
};

const verifyMfaChallenge = (token, expectedPurpose = null) => {
  const decoded = jwt.verify(token, getMfaChallengeSecret());
  if (decoded.typ !== 'mfa_challenge') {
    const err = new Error('Invalid MFA challenge token');
    err.status = 401;
    err.code = 'INVALID_MFA_CHALLENGE';
    throw err;
  }
  if (expectedPurpose && decoded.purpose !== expectedPurpose) {
    const err = new Error('Invalid MFA challenge purpose');
    err.status = 401;
    err.code = 'INVALID_MFA_CHALLENGE_PURPOSE';
    throw err;
  }
  if (
    decoded.purpose !== MFA_PURPOSE.LOGIN &&
    decoded.purpose !== MFA_PURPOSE.ENROLL
  ) {
    const err = new Error('Invalid MFA challenge purpose');
    err.status = 401;
    err.code = 'INVALID_MFA_CHALLENGE_PURPOSE';
    throw err;
  }
  return decoded;
};

module.exports = {
  signMfaChallenge,
  verifyMfaChallenge,
};
