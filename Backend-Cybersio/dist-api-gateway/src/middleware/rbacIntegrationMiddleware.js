const logger = require('../utils/logger');
const rbacIntegration = require('../services/rbacIntegration_temp');
const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * Enhanced RBAC Middleware with RBAC Common Service Integration
 * 
 * This middleware integrates with the RBAC common service to provide
 * sophisticated permission checking based on policies stored in the database.
 */

/**
 * Fallback permission check helper function
 * Checks if role is admin/user or inherits from them
 */
const checkFallbackPermission = (role, method) => {
  // If role is directly admin or user
  if (role === 'admin' || role === 'super_admin' || role === 'tbsiemadmin' || role === 'tbiam-admin') {
    return true; // Admin can do everything
  }
  if (role === 'user' || role === 'tbsiemuser' || role === 'super_user' ) {
    return method === 'GET'; // User can only GET
  }
  
  // For other roles, we assume they inherit permissions through Casbin
  // The RBAC service will handle inheritance checks
  // In fallback mode, we can't check inheritance, so deny by default
  return false;
};

/**
 * Check permissions using RBAC common service
 */
const checkRbacPermission = async (req, res, next) => {
  try {
    const { userId, roles } = req.user;
    const { method, path } = req;
    
    // Normalize the path to match RBAC policies
    const normalizedPath = path.startsWith('/tbsiem') ? path : `/tbsiem${path}`;
    
    // Check permissions for each role
    let hasPermission = false;
    const permissionChecks = [];
    
    // Check if user has admin or user role (or inherits from them)
    // Only admin and user are valid parent roles
    const hasAdminRole = roles.includes('admin') || roles.includes('super_admin') || roles.includes('tbsiemadmin') || roles.includes('tbiam-admin');
    const hasUserRole = roles.includes('user') || roles.includes('tbsiemuser') || roles.includes('super_user');
    
    // Check if any role inherits from admin or user (this will be checked via RBAC service)
    // For now, we allow any role and let RBAC service check inheritance
    const hasValidRole = hasAdminRole || hasUserRole || roles.length > 0;
    
    if (!hasValidRole) {
      logger.warn('User attempted TBSIEM access without valid role', {
        userId,
        roles,
        path: normalizedPath,
        method
      });
      
      return res.status(403).json({
        error: 'Access denied',
        code: 'INSUFFICIENT_ROLE',
        message: 'User does not have required role for TBSIEM access',
        details: {
          resource: normalizedPath,
          method: method,
          userRoles: roles
        }
      });
    }
    
    for (const role of roles) {
      try {
        const permissionCheck = await rbacIntegration.checkUserPermission(
          role, // Use role as subject for RBAC check
          normalizedPath, // Resource path
          method // HTTP method
        );
        
        permissionChecks.push({
          role,
          path: normalizedPath,
          method,
          authorized: permissionCheck.authorized,
          error: null
        });
        
        if (permissionCheck.authorized) {
          hasPermission = true;
          break; // If any role has permission, allow access
        }
      } catch (error) {
        logger.warn('Permission check failed for role', {
          role,
          path: normalizedPath,
          method,
          error: error.message
        });
        
        // Add failed check to permission checks array
        permissionChecks.push({
          role,
          path: normalizedPath,
          method,
          authorized: false,
          error: error.message
        });
        
        // If it's an SSL/certificate error, use fallback logic
        if (error.message.includes('self-signed certificate') || 
            error.message.includes('certificate') ||
            error.code === 'CERT_UNTRUSTED') {
          logger.warn('SSL certificate error detected, using fallback permission check', {
            role,
            error: error.message
          });
          
          // Use fallback logic for this role
          const fallbackResult = checkFallbackPermission(role, method);
          if (fallbackResult) {
            hasPermission = true;
            break;
          }
        }
        // Continue checking other roles
      }
    }
    
    if (!hasPermission) {
      // Check if all permission checks failed due to service unavailability
      const allChecksFailed = permissionChecks.length === 0 || 
        permissionChecks.every(check => !check.authorized && check.error);
      
      if (allChecksFailed) {
        logger.warn('RBAC service appears to be unavailable, falling back to basic role check', {
          userId,
          roles,
          path: normalizedPath,
          method
        });
        
        // Use fallback permission check
        const hasFallbackPermission = roles.some(role => checkFallbackPermission(role, method));
        
        if (hasFallbackPermission) {
          logger.info('Fallback permission check passed', {
            userId,
            roles,
            method
          });
          return next();
        }
      }
      
      logger.warn('Access denied - insufficient permissions', {
        userId,
        roles,
        path: normalizedPath,
        method,
        permissionChecks
      });
      
      return res.status(403).json({
        error: 'Access denied',
        code: 'INSUFFICIENT_PERMISSION',
        message: 'User does not have required permissions for this resource',
        details: {
          resource: normalizedPath,
          method: method,
          userRoles: roles,
          permissionChecks: permissionChecks
        }
      });
    }
    
    logger.debug('Permission check passed', {
      userId,
      roles,
      path: normalizedPath,
      method,
      permissionChecks
    });
    
    next();
  } catch (error) {
    logger.error('RBAC permission check failed', {
      error: error.message,
      userId: req.user?.userId,
      path: req.path,
      method: req.method
    });

    return res.status(500).json({
      error: 'Authorization check failed',
      code: 'AUTH_CHECK_FAILED',
      message: 'Internal error during authorization check'
    });
  }
};

/**
 * Fallback permission check for when RBAC service is unavailable
 */
const fallbackPermissionCheck = (req, res, next) => {
  try {
    const { roles } = req.user;
    const { method } = req;
    
    // Simple fallback logic based on roles
    // Only admin and user are valid parent roles
    const hasAdminRole = roles.includes('admin') || roles.includes('super_admin') || roles.includes('tbsiemadmin') || roles.includes('tbiam-admin');
    const hasUserRole = roles.includes('user') || roles.includes('tbsiemuser') || roles.includes('super_user');
    
    // Admin can do everything
    if (hasAdminRole) {
      return next();
    }
    
    // User can only do GET operations
    if (hasUserRole && method === 'GET') {
      return next();
    }
    
    // User trying to do non-GET operations
    if (hasUserRole && method !== 'GET') {
      return res.status(403).json({
        error: 'Method not allowed',
        code: 'METHOD_NOT_ALLOWED',
        message: `User with role 'user' is not authorized to perform ${method} operations`,
        allowedMethods: ['GET']
      });
    }
    
    // If no admin or user role, deny access
    if (!hasAdminRole && !hasUserRole) {
      return res.status(403).json({
        error: 'Access denied',
        code: 'INSUFFICIENT_ROLE',
        message: 'User does not have required role (admin or user) for TBSIEM access',
        details: {
          userRoles: roles
        }
      });
    }
    
    next();
  } catch (error) {
    logger.error('Fallback permission check failed', {
      error: error.message,
      userId: req.user?.userId,
      method: req.method
    });

    return res.status(500).json({
      error: 'Permission check failed',
      code: 'PERMISSION_CHECK_FAILED',
      message: 'Internal error during permission check'
    });
  }
};

/**
 * Log access attempt for audit purposes
 */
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

    logger.info('TBSIEM access attempt', accessInfo);
    
    // Store access info for potential audit logging
    req.accessInfo = accessInfo;
    
    next();
  } catch (error) {
    logger.error('Failed to log access attempt', {
      error: error.message,
      userId: req.user?.userId
    });
    
    // Don't block the request if logging fails
    next();
  }
};

/**
 * Main RBAC middleware with RBAC service integration
 */
const tbsiemRbacIntegrationMiddleware = [
  verifyToken,
  checkRbacPermission,
  logAccessAttempt
];

/**
 * Fallback RBAC middleware for when RBAC service is unavailable
 */
const tbsiemRbacFallbackMiddleware = [
  verifyToken,
  fallbackPermissionCheck,
  logAccessAttempt
];

/**
 * Admin-only middleware with RBAC integration
 */
const tbsiemAdminOnlyIntegrationMiddleware = [
  verifyToken,
  async (req, res, next) => {
    const { roles } = req.user;
    
    if (!roles.includes('admin') || !roles.includes('super_admin') || !roles.includes('tbsiemadmin')) {
      logger.warn('Non-admin user attempted admin-only endpoint', {
        userId: req.user.userId,
        userRoles: roles,
        path: req.path
      });
      
      return res.status(403).json({
        error: 'Access denied',
        code: 'ADMIN_REQUIRED',
        message: 'This endpoint requires admin privileges'
      });
    }
    
    next();
  },
  checkRbacPermission,
  logAccessAttempt
];

module.exports = {
  verifyToken,
  checkRbacPermission,
  fallbackPermissionCheck,
  logAccessAttempt,
  tbsiemRbacIntegrationMiddleware,
  tbsiemRbacFallbackMiddleware,
  tbsiemAdminOnlyIntegrationMiddleware
};
