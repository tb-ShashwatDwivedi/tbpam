const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * Same as gateway verifyToken (JWT + server session; limited when MAX_CONCURRENT_SESSIONS > 0).
 * Used by licensing and other routes that previously used authMiddleware.
 */
const authMiddleware = verifyToken;

module.exports = { authMiddleware };
