const logger = require('../utils/logger');
const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * RBAC Middleware for TBPAM Services
 * 
 * This middleware handles role-based access control for TBPAM endpoints.
 * It supports two user types:
 * - 'user': Can only perform GET operations
 * - 'admin': Can perform GET, POST, PUT, PATCH, DELETE operations
 */

/**
 * Role-based authorization for TBPAM routes
 */
const authorize = (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'User not authenticated',
        code: 'USER_NOT_AUTHENTICATED',
        message: 'User must be authenticated to access this resource'
      });
    }

    const { roles } = req.user;
    const method = req.method;
    const path = req.path;
    
    // Check if user has any roles
    if (!roles || roles.length === 0) {
      return res.status(403).json({
        error: 'Access denied',
        code: 'NO_ROLES',
        message: 'User has no assigned roles'
      });
    }

    // Check if user has admin role (full access)
    if (roles.includes('admin')) {
      logger.debug('Admin access granted for TBPAM route', { 
        userId: req.user.userId, 
        method, 
        path 
      });
      return next();
    }

    // Check if user has tbpamadmin role (full TBPAM access)
    if (roles.includes('tbpamadmin')) {
      logger.debug('TBPAM Admin access granted for TBPAM route', { 
        userId: req.user.userId, 
        method, 
        path 
      });
      return next();
    }

    // Check if user has tbpamauditer role (audit read-only access)
    if (roles.includes('tbpamauditer')) {
      // Allow only GET requests for audit endpoints
      if (method === 'GET' && (path.includes('/audit/') || path.includes('/online-sessions') || 
          path.includes('/historical-sessions') || path.includes('/session-commands') || 
          path.includes('/file-transfers') || path.includes('/login-logs') || 
          path.includes('/operate-logs') || path.includes('/password-change-logs'))) {
        logger.debug('TBPAM Auditor read access granted for audit route', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return next();
      } else {
        logger.warn('TBPAM Auditor attempted non-audit or write operation', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return res.status(403).json({
          error: 'Access denied',
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'TBPAM Auditor role can only perform read operations on audit endpoints'
        });
      }
    }

    // Check if user has tbpamuser role (workbench read-only access)
    if (roles.includes('tbpamuser')) {
      // Allow only GET requests for workbench endpoints
      if (method === 'GET' && (path.includes('/workbench/') || path.includes('/recent-sessions') || 
          path.includes('/recent-login') || path.includes('/perms/users/self/assets'))) {
        logger.debug('TBPAM User read access granted for workbench route', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return next();
      } else {
        logger.warn('TBPAM User attempted non-workbench or write operation', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return res.status(403).json({
          error: 'Access denied',
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'TBPAM User role can only perform read operations on workbench endpoints'
        });
      }
    }

    // Check if user has user role (read-only access)
    if (roles.includes('user')) {
      // Allow only GET requests for user role
      if (method === 'GET') {
        logger.debug('User read access granted for TBPAM route', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return next();
      } else {
        logger.warn('User attempted write operation on TBPAM route', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return res.status(403).json({
          error: 'Access denied',
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'User role can only perform read operations (GET requests)'
        });
      }
    }

    // User has roles but none that grant access to TBPAM
    logger.warn('User with unrecognized roles attempted TBPAM access', { 
      userId: req.user.userId, 
      roles, 
      method, 
      path 
    });
    
    return res.status(403).json({
      error: 'Access denied',
      code: 'INSUFFICIENT_PERMISSIONS',
      message: 'User role does not have access to TBPAM resources'
    });

  } catch (error) {
    logger.error('Authorization failed:', error);
    return res.status(500).json({
      error: 'Authorization failed',
      code: 'AUTHZ_FAILED',
      message: 'Failed to authorize user access'
    });
  }
};

/**
 * Admin-only authorization for TBPAM routes
 */
const authorizeAdmin = (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'User not authenticated',
        code: 'USER_NOT_AUTHENTICATED',
        message: 'User must be authenticated to access this resource'
      });
    }

    const { roles } = req.user;
    const method = req.method;
    const path = req.path;
    
    // Check if user has admin or tbpamadmin role
    if (!roles || (!roles.includes('admin') && !roles.includes('tbpamadmin'))) {
      logger.warn('Non-admin user attempted admin-only TBPAM operation', { 
        userId: req.user.userId, 
        roles, 
        method, 
        path 
      });
      
      return res.status(403).json({
        error: 'Access denied',
        code: 'ADMIN_REQUIRED',
        message: 'Admin role required for this operation'
      });
    }

    logger.debug('Admin access granted for admin-only TBPAM route', { 
      userId: req.user.userId, 
      method, 
      path 
    });
    
    next();
  } catch (error) {
    logger.error('Admin authorization failed:', error);
    return res.status(500).json({
      error: 'Authorization failed',
      code: 'AUTHZ_FAILED',
      message: 'Failed to authorize admin access'
    });
  }
};

/**
 * Read-only authorization for TBPAM routes (GET only)
 */
const authorizeReadOnly = (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'User not authenticated',
        code: 'USER_NOT_AUTHENTICATED',
        message: 'User must be authenticated to access this resource'
      });
    }

    const { roles } = req.user;
    const method = req.method;
    const path = req.path;
    
    // Check if user has any roles
    if (!roles || roles.length === 0) {
      return res.status(403).json({
        error: 'Access denied',
        code: 'NO_ROLES',
        message: 'User has no assigned roles'
      });
    }

    // Allow GET requests for user, admin, tbpamadmin, tbpamauditer, and tbpamuser roles
    if (method === 'GET') {
      logger.debug('Read access granted for TBPAM route', { 
        userId: req.user.userId, 
        roles, 
        method, 
        path 
      });
      return next();
    }

    // For non-GET requests, only admin and tbpamadmin are allowed
    if (roles.includes('admin') || roles.includes('tbpamadmin')) {
      logger.debug('Admin write access granted for TBPAM route', { 
        userId: req.user.userId, 
        method, 
        path 
      });
      return next();
    }

    // User role attempting non-GET operation
    logger.warn('User attempted write operation on TBPAM route', { 
      userId: req.user.userId, 
      method, 
      path 
    });
    
    return res.status(403).json({
      error: 'Access denied',
      code: 'INSUFFICIENT_PERMISSIONS',
      message: 'User role can only perform read operations (GET requests)'
    });

  } catch (error) {
    logger.error('Read-only authorization failed:', error);
    return res.status(500).json({
      error: 'Authorization failed',
      code: 'AUTHZ_FAILED',
      message: 'Failed to authorize read access'
    });
  }
};

// Export middleware functions
module.exports = {
  verifyToken,
  authorize,
  authorizeAdmin,
  authorizeReadOnly,
  
  // Combined middleware arrays for easy use
  tbpamRbacMiddleware: [verifyToken, authorize],
  tbpamAdminOnlyMiddleware: [verifyToken, authorizeAdmin],
  tbpamReadOnlyMiddleware: [verifyToken, authorizeReadOnly]
};
