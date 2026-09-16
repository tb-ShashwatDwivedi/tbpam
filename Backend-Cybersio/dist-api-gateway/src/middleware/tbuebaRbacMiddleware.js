const logger = require('../utils/logger');
const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * RBAC Middleware for TBUEBA Services
 * Mirrors the TB SIEM RBAC behavior but scoped for TBUEBA endpoints
 */

const checkTbuebaRole = (req, res, next) => {
  try {
    const userRoles = req.user.roles || [];
    const validRoles = ['admin', 'user', 'soc_analyst', 'read_only'];
    const hasValidRole = userRoles.some(role => validRoles.includes(role));
    if (!hasValidRole) {
      logger.warn('User attempted TBUEBA access without valid role', { userId: req.user.userId, userRoles });
      return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_ROLE', message: 'User does not have required role for TBUEBA access' });
    }

    if (userRoles.includes('admin')) req.user.tbuebaRole = 'admin';
    else if (userRoles.includes('soc_analyst')) req.user.tbuebaRole = 'soc_analyst';
    else if (userRoles.includes('read_only')) req.user.tbuebaRole = 'read_only';
    else req.user.tbuebaRole = 'user';

    logger.debug('TBUEBA role check passed', { userId: req.user.userId, tbuebaRole: req.user.tbuebaRole });
    next();
  } catch (error) {
    logger.error('TBUEBA role check failed', { error: error.message, userId: req.user?.userId });
    return res.status(500).json({ error: 'Authorization check failed', code: 'AUTH_CHECK_FAILED', message: 'Internal error during authorization check' });
  }
};

const checkMethodPermission = (req, res, next) => {
  try {
    const method = req.method;
    const userRole = req.user.tbuebaRole;
    const permissions = {
      'user': ['GET'],
      'read_only': ['GET'],
      'soc_analyst': ['GET', 'POST'],
      'admin': ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    };
    const allowedMethods = permissions[userRole] || [];
    if (!allowedMethods.includes(method)) {
      logger.warn('User attempted unauthorized HTTP method (TBUEBA)', { userId: req.user.userId, userRole, attemptedMethod: method, allowedMethods });
      return res.status(403).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED', message: `User with role '${userRole}' is not authorized to perform ${method} operations`, allowedMethods });
    }
    logger.debug('HTTP method permission check passed (TBUEBA)', { userId: req.user.userId, userRole, method });
    next();
  } catch (error) {
    logger.error('Method permission check failed (TBUEBA)', { error: error.message, userId: req.user?.userId, method: req.method });
    return res.status(500).json({ error: 'Permission check failed', code: 'PERMISSION_CHECK_FAILED', message: 'Internal error during permission check' });
  }
};

const logAccessAttempt = (req, res, next) => {
  try {
    const accessInfo = {
      userId: req.user.userId,
      userRole: req.user.tbuebaRole,
      method: req.method,
      path: req.path,
      query: req.query,
      timestamp: new Date().toISOString(),
      ip: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent')
    };
    logger.info('TBUEBA access attempt', accessInfo);
    req.accessInfo = accessInfo;
    next();
  } catch (error) {
    logger.error('Failed to log TBUEBA access attempt', { error: error.message, userId: req.user?.userId });
    next();
  }
};

const tbuebaRbacMiddleware = [verifyToken, checkTbuebaRole, checkMethodPermission, logAccessAttempt];

const tbuebaReadOnlyMiddleware = [verifyToken, checkTbuebaRole, (req, res, next) => {
  if (req.method !== 'GET') {
    return res.status(403).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED', message: 'This endpoint only supports GET operations', allowedMethods: ['GET'] });
  }
  next();
}, logAccessAttempt];

const tbuebaAdminOnlyMiddleware = [verifyToken, (req, res, next) => {
  const userRoles = req.user.roles || [];
  if (!userRoles.includes('admin')) {
    logger.warn('Non-admin user attempted admin-only TBUEBA endpoint', { userId: req.user.userId, userRoles, path: req.path });
    return res.status(403).json({ error: 'Access denied', code: 'ADMIN_REQUIRED', message: 'This endpoint requires admin privileges' });
  }
  req.user.tbuebaRole = 'admin';
  next();
}, checkMethodPermission, logAccessAttempt];

module.exports = {
  verifyToken,
  checkTbuebaRole,
  checkMethodPermission,
  logAccessAttempt,
  tbuebaRbacMiddleware,
  tbuebaReadOnlyMiddleware,
  tbuebaAdminOnlyMiddleware
};
