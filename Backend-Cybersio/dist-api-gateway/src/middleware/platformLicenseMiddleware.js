const jwt = require('jsonwebtoken');
const { query } = require('../database/db');
const {
  enforcePlatformLimitByAction
} = require('../services/licensingService');
const logger = require('../utils/logger');

const isSuperAdminRole = (roles = []) =>
  (Array.isArray(roles) ? roles : []).some(
    (role) => String(role).toLowerCase() === 'super_admin'
  );

const isSuperAdminPermission = (permissions = []) =>
  (Array.isArray(permissions) ? permissions : []).some((permission) => {
    const name = typeof permission === 'string' ? permission : permission?.permission_name;
    return String(name || '').toLowerCase() === 'super_admin';
  });

const rolesAndPermissionsFromJwt = (req) => {
  const authHeader = req.headers?.authorization;
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) {
    return { roles: [], permissions: [] };
  }

  try {
    const decoded = jwt.decode(authHeader.split(' ')[1]);
    if (!decoded || typeof decoded !== 'object') {
      return { roles: [], permissions: [] };
    }

    const roles = Array.isArray(decoded.roles)
      ? decoded.roles
      : decoded.roles
        ? [decoded.roles]
        : [];
    const permissions = Array.isArray(decoded.permissions) ? decoded.permissions : [];

    return { roles, permissions };
  } catch {
    return { roles: [], permissions: [] };
  }
};

async function lookupSuperAdminByLoginIdentity(req) {
  const username = String(req.body?.username || '').trim();
  const email = String(req.body?.email || '').trim();
  const loginIdentity = username || email;

  if (!loginIdentity) {
    return false;
  }

  const result = await query(
    `SELECT EXISTS (
       SELECT 1
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.user_id
       INNER JOIN roles r ON r.role_id = ur.role_id
       WHERE u.is_deleted = false
         AND (u.user_name = $1 OR u.user_email = $1)
         AND LOWER(r.role_name) = 'super_admin'
     ) AS is_super_admin`,
    [loginIdentity]
  );

  return Boolean(result.rows[0]?.is_super_admin);
}

async function hasSuperAdminBypass(req) {
  if (req.user && isSuperAdminRole(req.user.roles)) {
    return true;
  }

  const { roles, permissions } = rolesAndPermissionsFromJwt(req);
  if (isSuperAdminRole(roles) || isSuperAdminPermission(permissions)) {
    return true;
  }

  return lookupSuperAdminByLoginIdentity(req);
}

function platformLicenseMiddleware(options = {}) {
  const { action = 'general' } = options;

  return async (req, res, next) => {
    try {
      const license = await enforcePlatformLimitByAction(action);
      req.platformLicense = license;
      return next();
    } catch (error) {
      try {
        if (await hasSuperAdminBypass(req)) {
          logger.info('Platform license check bypassed for super_admin', {
            path: req.path,
            action
          });
          return next();
        }
      } catch (bypassError) {
        logger.error('Super admin bypass check failed', { error: bypassError.message });
      }

      return res.status(error.status || 403).json({
        message: 'PLATFORM_LICENSE_EXPIRED OR NOT ACTIVE',
        error: error.message,
        code: error.code || 'PLATFORM_LICENSE_REJECTED',
        details: error.details || {}
      });
    }
  };
}

module.exports = { platformLicenseMiddleware };
