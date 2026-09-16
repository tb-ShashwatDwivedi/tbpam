const {
  isLdapAuthConfigured,
  resolveLdapProviderId
} = require('../ldap/config');

const pickLdapProviderId = (req) =>
  req.body?.ldapProviderId ||
  req.body?.ldap_provider_id ||
  req.query?.ldapProviderId ||
  req.query?.ldap_provider_id;

/**
 * Ensure LDAP env configuration is present before LDAP endpoints run.
 */
const requireLdapConfigured = (req, res, next) => {
  const providerId = pickLdapProviderId(req);

  if (providerId) {
    if (!isLdapAuthConfigured(providerId)) {
      return res.status(404).json({
        success: false,
        error: `LDAP provider "${providerId}" is not configured or not enabled`,
        code: 'LDAP_PROVIDER_NOT_FOUND'
      });
    }
    req.ldapProviderId = resolveLdapProviderId({ providerId }) || providerId;
    return next();
  }

  if (!isLdapAuthConfigured()) {
    return res.status(503).json({
      success: false,
      error: 'LDAP is not configured',
      code: 'LDAP_NOT_CONFIGURED'
    });
  }

  return next();
};

module.exports = {
  requireLdapConfigured
};
