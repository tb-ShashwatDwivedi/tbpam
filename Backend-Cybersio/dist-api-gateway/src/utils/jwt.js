const jwt = require('jsonwebtoken');
const {
  getAccessTokenExpiresIn,
  getRefreshTokenExpiresIn
} = require('./sessionTimeout');

/**
 * Access token expiry: JWT_EXPIRY (required by LDAP module spec), then JWT_EXPIRES_IN, then SESSION_TIME_OUT.
 */
const getJwtAccessExpiresIn = () => {
  if (process.env.JWT_EXPIRY && String(process.env.JWT_EXPIRY).trim()) {
    return String(process.env.JWT_EXPIRY).trim();
  }
  return (
    getAccessTokenExpiresIn() ||
    process.env.JWT_EXPIRES_IN ||
    '15m'
  );
};

const getJwtRefreshExpiresIn = () => {
  return (
    getRefreshTokenExpiresIn() ||
    process.env.JWT_REFRESH_EXPIRES_IN ||
    '7d'
  );
};

const signAccessToken = (payload) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const err = new Error('JWT_SECRET is not configured');
    err.status = 503;
    throw err;
  }
  return jwt.sign(payload, secret, { expiresIn: getJwtAccessExpiresIn() });
};

const signRefreshToken = (payload) => {
  const secret =
    process.env.JWT_REFRESH_SECRET ||
    process.env.JWT_SECRET;
  if (!secret) {
    const err = new Error('JWT_SECRET is not configured');
    err.status = 503;
    throw err;
  }
  return jwt.sign(payload, secret, { expiresIn: getJwtRefreshExpiresIn() });
};

const verifyAccessToken = (token) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const err = new Error('JWT_SECRET is not configured');
    err.status = 503;
    throw err;
  }
  return jwt.verify(token, secret);
};

module.exports = {
  getJwtAccessExpiresIn,
  getJwtRefreshExpiresIn,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken
};
