const logger = require('../utils/logger');
const rbacIntegration = require('../services/rbacIntegration_temp');
const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * RBAC Integration Middleware for TBUEBA Services
 * Uses external RBAC service and falls back to simple checks on failure
 */

const checkRbacPermission = async (req, res, next) => {
  try {
    const { userId, roles } = req.user;
    const { method, path } = req;
    const normalizedPath = path.startsWith('/tbueba') ? path : `/tbueba${path}`;

    // Check if user has admin or user role (or inherits from them)
    const hasAdminRole = roles.includes('admin');
    const hasUserRole = roles.includes('user');
    const hasValidRole = hasAdminRole || hasUserRole || roles.length > 0;
    
    if (!hasValidRole) {
      logger.warn('User attempted TBUEBA access without valid role', { userId, roles });
      return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_ROLE', message: 'User does not have required role for TBUEBA access' });
    }

    let hasPermission = false;
    const permissionChecks = [];

    for (const role of roles) {
      try {
        const permissionCheck = await rbacIntegration.checkUserPermission(role, normalizedPath, method);
        permissionChecks.push({ role, path: normalizedPath, method, authorized: permissionCheck.authorized, error: null });
        if (permissionCheck.authorized) { hasPermission = true; break; }
      } catch (error) {
        logger.warn('Permission check failed for role (TBUEBA)', { role, path: normalizedPath, method, error: error.message });
        permissionChecks.push({ role, path: normalizedPath, method, authorized: false, error: error.message });
        if (error.message.includes('self-signed certificate') || error.message.includes('certificate') || error.code === 'CERT_UNTRUSTED') {
          // fallback for this role
          const fallbackResult = fallbackPermissionCheckForRole(role, method);
          if (fallbackResult) { hasPermission = true; break; }
        }
      }
    }

    if (!hasPermission) {
      const allChecksFailed = permissionChecks.length === 0 || permissionChecks.every(check => !check.authorized && check.error);
      if (allChecksFailed) {
        logger.warn('RBAC service appears to be unavailable for TBUEBA, using fallback', { userId, roles, method });
        const hasFallbackPermission = roles.some(role => fallbackPermissionCheckForRole(role, method));
        if (hasFallbackPermission) return next();
      }
      logger.warn('Access denied - insufficient permissions (TBUEBA)', { userId, roles, path: normalizedPath, method, permissionChecks });
      return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_PERMISSION', message: 'User does not have required permissions for this resource', details: { resource: normalizedPath, method, userRoles: roles, permissionChecks } });
    }

    logger.debug('Permission check passed (TBUEBA)', { userId, roles, path: normalizedPath, method });
    next();
  } catch (error) {
    logger.error('RBAC permission check failed (TBUEBA)', { error: error.message, userId: req.user?.userId, path: req.path, method: req.method });
    return res.status(500).json({ error: 'Authorization check failed', code: 'AUTH_CHECK_FAILED', message: 'Internal error during authorization check' });
  }
};

const fallbackPermissionCheckForRole = (role, method) => {
  if (role === 'admin') {
    return true; // Admin can do everything
  }
  if (role === 'user') {
    return method === 'GET'; // User can only GET
  }
  
  // For other roles, deny by default (inheritance will be checked by RBAC service)
  return false;
};

const fallbackPermissionCheck = (req, res, next) => {
  try {
    const { roles } = req.user;
    const { method } = req;
    const hasAdminRole = roles.includes('admin');
    const hasUser = roles.includes('user');
    
    if (!hasAdminRole && !hasUser) {
      return res.status(403).json({ 
        error: 'Access denied', 
        code: 'INSUFFICIENT_ROLE', 
        message: 'User does not have required role (admin or user) for TBUEBA access' 
      });
    }
    
    // Admin can do everything
    if (hasAdminRole) {
      return next();
    }
    
    // User can only do GET operations
    if (hasUser && method === 'GET') {
      return next();
    }
    
    // User trying to do non-GET operations
    if (hasUser && method !== 'GET') {
      return res.status(403).json({ 
        error: 'Method not allowed', 
        code: 'METHOD_NOT_ALLOWED', 
        message: `User with role 'user' is not authorized to perform ${method} operations`, 
        allowedMethods: ['GET'] 
      });
    }
    
    next();
  } catch (error) {
    logger.error('Fallback permission check failed (TBUEBA)', { error: error.message, userId: req.user?.userId, method: req.method });
    return res.status(500).json({ error: 'Permission check failed', code: 'PERMISSION_CHECK_FAILED', message: 'Internal error during permission check' });
  }
};

const logAccessAttempt = (req, res, next) => {
  try {
    const accessInfo = {
      userId: req.user.userId,
      userRoles: req.user.roles,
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
    logger.error('Failed to log access attempt (TBUEBA Integration)', { error: error.message, userId: req.user?.userId });
    next();
  }
};

const tbuebaRbacIntegrationMiddleware = [verifyToken, checkRbacPermission, logAccessAttempt];
const tbuebaRbacFallbackMiddleware = [verifyToken, fallbackPermissionCheck, logAccessAttempt];
const tbuebaAdminOnlyIntegrationMiddleware = [verifyToken, async (req, res, next) => {
  const { roles } = req.user;
  if (!roles.includes('admin')) {
    logger.warn('Non-admin user attempted admin-only endpoint (TBUEBA)', { userId: req.user.userId, userRoles: roles, path: req.path });
    return res.status(403).json({ error: 'Access denied', code: 'ADMIN_REQUIRED', message: 'This endpoint requires admin privileges' });
  }
  next();
}, checkRbacPermission, logAccessAttempt];

module.exports = {
  verifyToken,
  checkRbacPermission,
  fallbackPermissionCheck,
  logAccessAttempt,
  tbuebaRbacIntegrationMiddleware,
  tbuebaRbacFallbackMiddleware,
  tbuebaAdminOnlyIntegrationMiddleware
};
