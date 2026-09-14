const jwt = require('jsonwebtoken');

function getRolesFromReq(req) {
  if (req.user?.roles) {
    return Array.isArray(req.user.roles) ? req.user.roles : [req.user.roles];
  }

  const authHeader = req.headers?.authorization;
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) {
    return [];
  }

  try {
    const decoded = jwt.decode(authHeader.split(' ')[1]) || {};
    if (Array.isArray(decoded.roles)) return decoded.roles;
    if (decoded.roles) return [decoded.roles];
    return [];
  } catch {
    return [];
  }
}

function isSuperAdmin(req) {
  const roles = getRolesFromReq(req);
  return roles.some((role) => String(role).toLowerCase() === 'super_admin');
}

const requireSuperAdmin = (req, res, next) => {
  if (!isSuperAdmin(req)) {
    return res.status(403).json({
      message: 'Super administrator access required for license configuration',
      code: 'LICENSE_ADMIN_REQUIRED',
    });
  }
  return next();
};

module.exports = { requireSuperAdmin, isSuperAdmin, getRolesFromReq };
