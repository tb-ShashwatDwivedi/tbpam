/**
 * Session lifetime from SESSION_TIME_OUT (seconds only).
 *
 * Example: SESSION_TIME_OUT=3600  → 1 hour
 *
 * When unset, session DB expiry defaults to 7 days; JWT uses JWT_* env vars.
 */

const DEFAULT_SESSION_SECONDS = 7 * 24 * 3600;

const parseSessionTimeoutSeconds = (raw) => {
  const value = String(raw).trim();
  if (!value) {
    throw new Error('SESSION_TIME_OUT is empty');
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid SESSION_TIME_OUT "${raw}". Set an integer number of seconds (e.g. 3600).`
    );
  }
  const seconds = parseInt(value, 10);
  if (seconds < 1) {
    throw new Error('SESSION_TIME_OUT must be at least 1 second');
  }
  return seconds;
};

let cachedConfig;

const loadSessionTimeoutConfig = () => {
  const raw = process.env.SESSION_TIME_OUT;
  if (raw == null || String(raw).trim() === '') {
    return {
      configured: false,
      seconds: DEFAULT_SESSION_SECONDS,
      jwtExpiresIn: null
    };
  }

  const seconds = parseSessionTimeoutSeconds(raw);

  return {
    configured: true,
    seconds,
    jwtExpiresIn: seconds
  };
};

const getSessionTimeoutConfig = () => {
  if (!cachedConfig) {
    cachedConfig = loadSessionTimeoutConfig();
  }
  return cachedConfig;
};

/** Seconds for user_sessions.expires_at (always has a value). */
const getSessionLifetimeSeconds = () => getSessionTimeoutConfig().seconds;

/** True when SESSION_TIME_OUT was set in the environment. */
const isSessionTimeoutConfigured = () => getSessionTimeoutConfig().configured;

/**
 * Access token expiresIn for jwt.sign when SESSION_TIME_OUT is set;
 * otherwise null (caller uses JWT_EXPIRES_IN).
 */
const getAccessTokenExpiresIn = () => {
  const cfg = getSessionTimeoutConfig();
  return cfg.configured ? cfg.jwtExpiresIn : null;
};

/**
 * Refresh token expiresIn when SESSION_TIME_OUT is set;
 * otherwise null (caller uses JWT_REFRESH_EXPIRES_IN).
 */
const getRefreshTokenExpiresIn = () => getAccessTokenExpiresIn();

/** Reset cache (tests). */
const resetSessionTimeoutCache = () => {
  cachedConfig = undefined;
};

module.exports = {
  getSessionTimeoutConfig,
  getSessionLifetimeSeconds,
  isSessionTimeoutConfigured,
  getAccessTokenExpiresIn,
  getRefreshTokenExpiresIn,
  resetSessionTimeoutCache,
  DEFAULT_SESSION_SECONDS
};
