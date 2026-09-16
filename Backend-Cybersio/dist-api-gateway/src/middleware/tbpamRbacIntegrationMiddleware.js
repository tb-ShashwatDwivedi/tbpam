const logger = require('../utils/logger');
const { checkPermission } = require('../services/rbacIntegration_temp');
const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * RBAC Integration Middleware for TBPAM Services
 * 
 * This middleware integrates with the external RBAC service for policy-based authorization.
 * It provides a fallback mechanism to basic role-based checks if the RBAC service is unavailable.
 */

/**
 * Policy-based authorization using external RBAC service
 */
const authorize = async (req, res, next) => {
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

    // Use the first role for policy check (assuming single role per user)
    const userRole = roles[0];
    const resourcePath = `/tbpam${path}`;
    
    try {
      // Check permission with RBAC service
      const isAuthorized = await checkPermission(userRole, resourcePath, method);
      
      if (isAuthorized) {
        logger.debug('RBAC authorization granted for TBPAM route', { 
          userId: req.user.userId, 
          role: userRole,
          method, 
          path: resourcePath 
        });
        return next();
      } else {
        logger.warn('RBAC authorization denied for TBPAM route', { 
          userId: req.user.userId, 
          role: userRole,
          method, 
          path: resourcePath 
        });
        
        return res.status(403).json({
          error: 'Access denied',
          code: 'RBAC_DENIED',
          message: 'Insufficient permissions for this resource'
        });
      }
    } catch (rbacError) {
      logger.warn('RBAC service unavailable, falling back to basic role check', { 
        error: rbacError.message,
        userId: req.user.userId, 
        role: userRole,
        method, 
        path 
      });
      
      // Fallback to basic role-based authorization
      return fallbackAuthorize(req, res, next);
    }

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
 * Fallback authorization when RBAC service is unavailable
 */
const fallbackAuthorize = (req, res, next) => {
  try {
    const { roles } = req.user;
    const method = req.method;
    const path = req.path;
    
    // Check if user has admin role (full access)
    if (roles.includes('admin')) {
      logger.debug('Fallback: Admin access granted for TBPAM route', { 
        userId: req.user.userId, 
        method, 
        path 
      });
      return next();
    }

    // Check if user has user role (read-only access)
    if (roles.includes('user')) {
      // Allow only GET requests for user role
      if (method === 'GET') {
        logger.debug('Fallback: User read access granted for TBPAM route', { 
          userId: req.user.userId, 
          method, 
          path 
        });
        return next();
      } else {
        logger.warn('Fallback: User attempted write operation on TBPAM route', { 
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
    logger.warn('Fallback: User with unrecognized roles attempted TBPAM access', { 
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
    logger.error('Fallback authorization failed:', error);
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
const authorizeAdmin = async (req, res, next) => {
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
    
    // Check if user has admin role
    if (!roles || !roles.includes('admin')) {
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

    // For admin operations, also check with RBAC service if available
    const userRole = roles[0];
    const resourcePath = `/tbpam${path}`;
    
    try {
      const isAuthorized = await checkPermission(userRole, resourcePath, method);
      
      if (isAuthorized) {
        logger.debug('RBAC admin authorization granted for TBPAM route', { 
          userId: req.user.userId, 
          role: userRole,
          method, 
          path: resourcePath 
        });
        return next();
      } else {
        logger.warn('RBAC admin authorization denied for TBPAM route', { 
          userId: req.user.userId, 
          role: userRole,
          method, 
          path: resourcePath 
        });
        
        return res.status(403).json({
          error: 'Access denied',
          code: 'RBAC_DENIED',
          message: 'Insufficient permissions for this admin operation'
        });
      }
    } catch (rbacError) {
      logger.warn('RBAC service unavailable for admin check, using basic admin role check', { 
        error: rbacError.message,
        userId: req.user.userId, 
        role: userRole,
        method, 
        path 
      });
      
      // Fallback: Admin role is sufficient
      logger.debug('Fallback: Admin access granted for admin-only TBPAM route', { 
        userId: req.user.userId, 
        method, 
        path 
      });
      return next();
    }

  } catch (error) {
    logger.error('Admin authorization failed:', error);
    return res.status(500).json({
      error: 'Authorization failed',
      code: 'AUTHZ_FAILED',
      message: 'Failed to authorize admin access'
    });
  }
};

// Export middleware functions
module.exports = {
  verifyToken,
  authorize,
  authorizeAdmin,
  fallbackAuthorize,
  
  // Combined middleware arrays for easy use
  tbpamRbacIntegrationMiddleware: [verifyToken, authorize],
  tbpamAdminOnlyIntegrationMiddleware: [verifyToken, authorizeAdmin],
  tbpamRbacFallbackMiddleware: [verifyToken, fallbackAuthorize]
};
