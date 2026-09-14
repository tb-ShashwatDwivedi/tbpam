const { query } = require('../database/db');
const {
  getMaxConcurrentSessions,
  isConcurrentSessionLimitEnabled
} = require('../utils/sessionConcurrency');

const sessionTableForAccount = (accountType) =>
  accountType === 'sso' ? 'sso_user_sessions' : 'user_sessions';

const userIdColumnForAccount = (accountType) =>
  accountType === 'sso' ? 'sso_user_id' : 'user_id';

const activeSessionConditions = (alias) =>
  `${alias}.is_active = true
   AND ${alias}.revoked = false
   AND (${alias}.expires_at IS NULL OR ${alias}.expires_at > CURRENT_TIMESTAMP)`;

/**
 * True when this session row exists, is active, and not expired.
 * When MAX_CONCURRENT_SESSIONS > 0, the session must also be among the N most recent.
 */
async function isAccessTokenSessionValid(userId, sessionId, jwtId, accountType = 'local') {
  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);

  if (!isConcurrentSessionLimitEnabled()) {
    const result = await query(
      `SELECT 1
       FROM ${table} s
       WHERE s.${userCol} = $1::uuid
         AND s.session_id = $2::uuid
         AND s.jwt_id = $3::uuid
         AND ${activeSessionConditions('s')}
       LIMIT 1`,
      [userId, sessionId, jwtId]
    );
    return result.rowCount > 0;
  }

  const maxSessions = getMaxConcurrentSessions();
  const result = await query(
    `SELECT 1
     FROM ${table} s
     WHERE s.${userCol} = $1::uuid
       AND s.session_id = $2::uuid
       AND s.jwt_id = $3::uuid
       AND ${activeSessionConditions('s')}
       AND s.session_id IN (
         SELECT s2.session_id
         FROM ${table} s2
         WHERE s2.${userCol} = $1::uuid
           AND ${activeSessionConditions('s2')}
         ORDER BY s2.created_at DESC, s2.session_id DESC
         LIMIT $4
       )
     LIMIT 1`,
    [userId, sessionId, jwtId, maxSessions]
  );
  return result.rowCount > 0;
}

async function isRefreshTokenSessionValid(userId, sessionId, jwtId, accountType = 'local') {
  return isAccessTokenSessionValid(userId, sessionId, jwtId, accountType);
}

/** Update last_seen after a successful authenticated request. */
async function touchUserSession(userId, sessionId, accountType = 'local') {
  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);

  await query(
    `UPDATE ${table}
     SET last_seen = CURRENT_TIMESTAMP
     WHERE ${userCol} = $1::uuid
       AND session_id = $2::uuid
       AND is_active = true
       AND revoked = false`,
    [userId, sessionId],
    { isWrite: true }
  );
}

/**
 * Before creating a new session, revoke oldest active sessions so the user
 * stays within MAX_CONCURRENT_SESSIONS after insert.
 */
async function trimActiveSessionsForNewLogin(userId, accountType = 'local') {
  if (!isConcurrentSessionLimitEnabled()) {
    return 0;
  }

  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);
  const maxSessions = getMaxConcurrentSessions();

  const countResult = await query(
    `SELECT COUNT(*)::int AS active_count
     FROM ${table}
     WHERE ${userCol} = $1::uuid
       AND ${activeSessionConditions(table)}`,
    [userId]
  );
  const activeCount = countResult.rows[0]?.active_count ?? 0;
  if (activeCount < maxSessions) {
    return 0;
  }

  const revokeCount = activeCount - maxSessions + 1;
  const revokeResult = await query(
    `UPDATE ${table}
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE session_id IN (
       SELECT session_id
       FROM ${table}
       WHERE ${userCol} = $1::uuid
         AND ${activeSessionConditions(table)}
       ORDER BY created_at ASC, session_id ASC
       LIMIT $2
     )`,
    [userId, revokeCount],
    { isWrite: true }
  );
  return revokeResult.rowCount;
}

/**
 * Revoke sessions past expires_at (housekeeping; optional cron).
 */
async function revokeExpiredSessions() {
  let total = 0;
  for (const table of ['user_sessions', 'sso_user_sessions']) {
    const result = await query(
      `UPDATE ${table}
       SET is_active = false,
           revoked = true,
           last_seen = CURRENT_TIMESTAMP
       WHERE is_active = true
         AND expires_at IS NOT NULL
         AND expires_at <= CURRENT_TIMESTAMP`,
      [],
      { isWrite: true }
    );
    total += result.rowCount;
  }
  return total;
}

/** Seconds until session expires_at; 0 when missing or already expired. */
async function getSessionRemainingSeconds(userId, sessionId, accountType = 'local') {
  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);

  const result = await query(
    `SELECT GREATEST(
       0,
       FLOOR(EXTRACT(EPOCH FROM (expires_at - CURRENT_TIMESTAMP)))
     )::int AS remaining_seconds
     FROM ${table}
     WHERE ${userCol} = $1::uuid
       AND session_id = $2::uuid
       AND is_active = true
       AND revoked = false
     LIMIT 1`,
    [userId, sessionId]
  );

  return result.rows[0]?.remaining_seconds ?? 0;
}

module.exports = {
  isAccessTokenSessionValid,
  isRefreshTokenSessionValid,
  touchUserSession,
  trimActiveSessionsForNewLogin,
  revokeExpiredSessions,
  getSessionRemainingSeconds
};
