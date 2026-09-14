/**
 * RBAC HTTP client used by gateway middleware and legacy route handlers.
 * (Re-exports rbacIntegration_temp — avoids circular require on this path.)
 */
module.exports = require('./rbacIntegration_temp');
