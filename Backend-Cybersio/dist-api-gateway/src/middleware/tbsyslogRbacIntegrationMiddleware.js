const logger = require('../utils/logger');
const rbacIntegration = require('../services/rbacIntegration_temp');
const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * RBAC Integration Middleware for TBSYSLOG Services
 */

// Helper functions to check for admin/user roles (including tbsyslog variants)
const isAdminRole = (role) => role === 'admin' || role === 'super_admin' || role === 'tbsyslogadmin' || role === 'Tbsyslogadmin';
const isUserRole = (role) => role === 'user' || role === 'tbsysloguser' || role === 'super_user' || role === 'Tbsysloguser';
const hasAdminRole = (roles) => roles.some(role => isAdminRole(role));
const hasUserRole = (roles) => roles.some(role => isUserRole(role));

const checkRbacPermission = async (req, res, next) => {
  try {
    const { userId, roles } = req.user;
    const { method, path } = req;
    const normalizedPath = path.startsWith('/syslog') ? path : `/syslog${path}`;

    // Check if user has admin or user role (or inherits from them)
    const hasAdmin = hasAdminRole(roles);
    const hasUser = hasUserRole(roles);
    const hasValidRole = hasAdmin || hasUser || roles.length > 0;
    
    if (!hasValidRole) {
      logger.warn('User attempted SYSLOG access without valid role', { userId, roles });
      return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_ROLE', message: 'User does not have required role for SYSLOG access' });
    }

    // IMPORTANT: User roles can only use GET method - restrict all other methods
    if (hasUser && !hasAdmin && method !== 'GET') {
      logger.warn('User role attempted non-GET operation (SYSLOG)', { userId, roles, method, path });
      return res.status(403).json({ 
        error: 'Method not allowed', 
        code: 'METHOD_NOT_ALLOWED', 
        message: `User role is only authorized to perform GET operations. ${method} is not allowed.`, 
        allowedMethods: ['GET'] 
      });
    }

    // Check if path contains "input" - only admin can access input endpoints
    const isInputEndpoint = path.includes('input') || path.includes('sys_input');
    if (isInputEndpoint && !hasAdmin) {
      // Check if any role inherits from admin
      let hasAdminInheritance = false;
      for (const role of roles) {
        if (isAdminRole(role)) {
          hasAdminInheritance = true;
          break;
        }
        // Check via RBAC if role inherits from admin
        try {
          const adminCheck = await rbacIntegration.checkUserPermission(role, '/syslog/*', 'POST');
          if (adminCheck.authorized) {
            hasAdminInheritance = true;
            break;
          }
        } catch (error) {
          // Continue checking other roles
        }
      }
      
      if (!hasAdminInheritance) {
        logger.warn('User attempted to access syslog input endpoint without admin role', { userId, roles, path });
        return res.status(403).json({ 
          error: 'Access denied', 
          code: 'ADMIN_REQUIRED', 
          message: 'Only admin can access syslog input endpoints. User can only access data endpoints.' 
        });
      }
    }

    // Admin roles can do everything - skip RBAC check for admin
    if (hasAdmin) {
      logger.debug('Admin role detected - allowing all operations (SYSLOG)', { userId, roles, path: normalizedPath, method });
      return next();
    }

    // For user roles, check RBAC permissions (should only allow GET)
    let hasPermission = false;
    const permissionChecks = [];
    for (const role of roles) {
      try {
        const permissionCheck = await rbacIntegration.checkUserPermission(role, normalizedPath, method);
        permissionChecks.push({ role, path: normalizedPath, method, authorized: permissionCheck.authorized, error: null });
        if (permissionCheck.authorized) { hasPermission = true; break; }
      } catch (error) {
        logger.warn('Permission check failed for role (SYSLOG)', { role, path: normalizedPath, method, error: error.message });
        permissionChecks.push({ role, path: normalizedPath, method, authorized: false, error: error.message });
        if (error.message.includes('self-signed certificate') || error.message.includes('certificate') || error.code === 'CERT_UNTRUSTED') {
          const fallbackResult = fallbackPermissionCheckForRole(role, method, path);
          if (fallbackResult) { hasPermission = true; break; }
        }
      }
    }

    if (!hasPermission) {
      const allChecksFailed = permissionChecks.length === 0 || permissionChecks.every(check => !check.authorized && check.error);
      if (allChecksFailed) {
        logger.warn('RBAC service appears to be unavailable for SYSLOG, using fallback', { userId, roles, method });
        const hasFallbackPermission = roles.some(role => fallbackPermissionCheckForRole(role, method, path));
        if (hasFallbackPermission) return next();
      }
      logger.warn('Access denied - insufficient permissions (SYSLOG)', { userId, roles, path: normalizedPath, method, permissionChecks });
      return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_PERMISSION', message: 'User does not have required permissions for this resource syslog', details: { resource: normalizedPath, method, userRoles: roles, permissionChecks } });
    }

    logger.debug('Permission check passed (SYSLOG)', { userId, roles, path: normalizedPath, method });
    next();
  } catch (error) {
    logger.error('RBAC permission check failed (SYSLOG)', { error: error.message, userId: req.user?.userId, path: req.path, method: req.method });
    return res.status(500).json({ error: 'Authorization check failed', code: 'AUTH_CHECK_FAILED', message: 'Internal error during authorization check' });
  }
};

const fallbackPermissionCheckForRole = (role, method, path) => {
  // Check if path contains "input" - only admin can access
  const isInputEndpoint = path.includes('input') || path.includes('sys_input');
  
  // Admin roles can do everything
  if (isAdminRole(role)) {
    return true;
  }
  
  // User roles can only GET, and cannot access input endpoints
  if (isUserRole(role)) {
    if (isInputEndpoint) {
      return false;
    }
    return method === 'GET';
  }
  
  // For other roles, deny by default (inheritance will be checked by RBAC service)
  return false;
};

const fallbackPermissionCheck = (req, res, next) => {
  try {
    const { roles } = req.user;
    const { method, path } = req;
    const hasAdmin = hasAdminRole(roles);
    const hasUser = hasUserRole(roles);
    
    // Check if path contains "input" - only admin can access
    const isInputEndpoint = path.includes('input') || path.includes('sys_input');
    
    if (!hasAdmin && !hasUser) {
      return res.status(403).json({ 
        error: 'Access denied', 
        code: 'INSUFFICIENT_ROLE', 
        message: 'User does not have required role (admin or user) for SYSLOG access' 
      });
    }
    
    // Admin can do everything
    if (hasAdmin) {
      return next();
    }
    
    // User can only GET, and cannot access input endpoints
    if (hasUser) {
      if (isInputEndpoint) {
        return res.status(403).json({ 
          error: 'Access denied', 
          code: 'ADMIN_REQUIRED', 
          message: 'Only admin can access syslog input endpoints. User can only access data endpoints.' 
        });
      }
      if (method === 'GET') {
        return next();
      }
      return res.status(403).json({ 
        error: 'Method not allowed', 
        code: 'METHOD_NOT_ALLOWED', 
        message: `User role is only authorized to perform GET operations. ${method} is not allowed.`, 
        allowedMethods: ['GET'] 
      });
    }
    
    next();
  } catch (error) {
    logger.error('Fallback permission check failed (SYSLOG)', { error: error.message, userId: req.user?.userId, method: req.method });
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
    logger.info('SYSLOG access attempt', accessInfo);
    req.accessInfo = accessInfo;
    next();
  } catch (error) {
    logger.error('Failed to log access attempt (SYSLOG Integration)', { error: error.message, userId: req.user?.userId });
    next();
  }
};

const tbsyslogRbacIntegrationMiddleware = [verifyToken, checkRbacPermission, logAccessAttempt];
const tbsyslogRbacFallbackMiddleware = [verifyToken, fallbackPermissionCheck, logAccessAttempt];
const tbsyslogAdminOnlyIntegrationMiddleware = [verifyToken, async (req, res, next) => { 
  const { roles } = req.user; 
  if (!hasAdminRole(roles)) { 
    logger.warn('Non-admin user attempted admin-only endpoint (SYSLOG)', { userId: req.user.userId, userRoles: roles, path: req.path }); 
    return res.status(403).json({ error: 'Access denied', code: 'ADMIN_REQUIRED', message: 'This endpoint requires admin privileges' }); 
  } 
  next(); 
}, checkRbacPermission, logAccessAttempt];

module.exports = {
  verifyToken,
  checkRbacPermission,
  fallbackPermissionCheck,
  logAccessAttempt,
  tbsyslogRbacIntegrationMiddleware,
  tbsyslogRbacFallbackMiddleware,
  tbsyslogAdminOnlyIntegrationMiddleware
};
