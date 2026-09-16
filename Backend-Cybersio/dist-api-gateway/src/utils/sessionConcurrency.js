/**
 * Max concurrent active gateway sessions per user.
 *
 * MAX_CONCURRENT_SESSIONS=0  → unlimited (limit disabled)
 * MAX_CONCURRENT_SESSIONS=3  → up to 3 devices/logins at once
 *
 * When unset, defaults to 1 (single active session / previous behavior).
 */

const DEFAULT_MAX_CONCURRENT_SESSIONS = 1;

const parseMaxConcurrentSessions = (raw) => {
  const value = String(raw).trim();
  if (!value) {
    throw new Error('MAX_CONCURRENT_SESSIONS is empty');
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid MAX_CONCURRENT_SESSIONS "${raw}". Set a non-negative integer (0 = unlimited, 1+ = limit).`
    );
  }
  return parseInt(value, 10);
};

let cachedMax;

const loadMaxConcurrentSessions = () => {
  const raw = process.env.MAX_CONCURRENT_SESSIONS;
  if (raw == null || String(raw).trim() === '') {
    return DEFAULT_MAX_CONCURRENT_SESSIONS;
  }
  return parseMaxConcurrentSessions(raw);
};

const getMaxConcurrentSessions = () => {
  if (cachedMax == null) {
    cachedMax = loadMaxConcurrentSessions();
  }
  return cachedMax;
};

/** False when MAX_CONCURRENT_SESSIONS=0 (unlimited concurrent logins). */
const isConcurrentSessionLimitEnabled = () => getMaxConcurrentSessions() > 0;

/** Reset cache (tests). */
const resetSessionConcurrencyCache = () => {
  cachedMax = undefined;
};

module.exports = {
  getMaxConcurrentSessions,
  isConcurrentSessionLimitEnabled,
  resetSessionConcurrencyCache,
  DEFAULT_MAX_CONCURRENT_SESSIONS
};
