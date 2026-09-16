const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const authIntegration = require('../services/authIntegration');
const iamRealmSettingsService = require('../services/iamRealmSettingsService');
const logger = require('../utils/logger');
const { verifyToken } = require('../middleware/verifyTokenMiddleware');
const { requireLdapConfigured } = require('../middleware/ldapMiddleware');
const {
  isLdapAuthConfigured,
  listLdapProvidersPublic,
  listLdapProvidersForDropdown
} = require('../ldap/config');
const mfaRoutes = require('../modules/mfa/mfa.routes');
const mfaController = require('../modules/mfa/mfa.controller');

mfaController.bindFinalizeUserLogin(authIntegration.finalizeUserLogin);

const router = express.Router();
const { enforceLicense, enforceLicenseSIEM, enforcePlatformProductLicense } = require('../middleware/licenseMiddleware');
const { platformLicenseMiddleware } = require('../middleware/platformLicenseMiddleware');
const { getUserTypeFromRoles } = require('../services/platformLicenseRoleValidation');

const clientIpFromReq = (req) => {
  const forwardedForHeader = req.headers['x-forwarded-for'];
  if (typeof forwardedForHeader === 'string' && forwardedForHeader.trim()) {
    return forwardedForHeader.split(',')[0].trim();
  }
  return req.ip || undefined;
};

const sessionMetaFromReq = (req) => ({
  ipAddress: clientIpFromReq(req) || null,
  deviceInfo: req.get('user-agent') || null
});

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  return next();
};

// Add JSON parsing middleware specifically for auth routes
router.use(express.json({ limit: '10mb' }));

router.use('/mfa', mfaRoutes);

/**
 * Authentication Routes
 */

// Get all roles
router.get('/roles',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.getAllRoles();

    logger.info('All roles retrieved via gateway', {
      roleCount: result.roles?.length || 0
    });

    res.json(result);
  })
);

// Get all users
router.get('/users',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.getAllUsers();

    logger.info('All users retrieved via gateway', {
      userCount: result.users?.length || 0
    });

    res.json(result);
  })
);

// Revoke all sessions for a user (admin only)
router.post('/users/:userId/sessions/revoke',
  verifyToken,
  [
    param('userId').isUUID().withMessage('Valid user ID is required')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { isAdmin } = await getUserTypeFromRoles(req.user.roles || []);

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        code: 'ADMIN_REQUIRED',
        message: 'Admin role required to revoke user sessions'
      });
    }

    const result = await authIntegration.revokeAllUserSessions(userId);

    logger.info('User sessions revoked via gateway', {
      targetUserId: userId,
      revokedBy: req.user.userId,
      accountType: result.accountType,
      revokedSessions: result.revokedSessions
    });

    res.json(result);
  })
);

// Get basic user info by username
router.get('/users/by-username/:username',
  [
    param('username').notEmpty().withMessage('Username is required')
  ],
  asyncHandler(async (req, res) => {
    const { username } = req.params;

    const result = await authIntegration.getUserBasicInfoByUsername(username);

    logger.info('User basic info retrieved via gateway', {
      username: result.user?.user_name,
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Update user by username (no auth required)
router.put('/users/by-username/:username',
  [
    param('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { username } = req.params;
    const { password } = req.body;

    console.log('PUT /users/by-username/:username password update request:', { username });

    const result = await authIntegration.updateUserByUsername(username, { password });

    logger.info('User password updated by username via gateway', {
      username,
      userId: result.user?.user_id,
      updatedBy: 'unauthenticated'
    });

    res.json(result);
  })
);


// Realm picker for login UI (public)
router.get('/sso/tbiam/realms',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.listKeycloakRealmsForSelection();
    res.json(result);
  })
);

// IAM realm settings management (authenticated)
router.get('/sso/tbiam/realm-settings',
  verifyToken,
  asyncHandler(async (req, res) => {
    const result = await iamRealmSettingsService.listAllRealmSettings({
      includeInactive: req.query.includeInactive === 'true'
    });
    res.json(result);
  })
);

router.get('/sso/tbiam/realm-settings/:realm',
  verifyToken,
  [
    param('realm').notEmpty().withMessage('Realm is required')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const result = await iamRealmSettingsService.getRealmSettingByName(req.params.realm);
    res.json(result);
  })
);

router.post('/sso/tbiam/realm-settings',
  verifyToken,
  [
    body('realm').optional().trim(),
    body('realmName').optional().trim(),
    body('label').notEmpty().withMessage('label is required'),
    body('clientId').notEmpty().withMessage('clientId is required'),
    body('clientSecret').notEmpty().withMessage('clientSecret is required'),
    body('redirectUri').notEmpty().withMessage('redirectUri is required')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const realmName = req.body.realm || req.body.realmName;
    if (!realmName) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: [{ msg: 'realm is required', path: 'realm' }]
      });
    }
    const result = await iamRealmSettingsService.createRealmSetting({
      ...req.body,
      realm: realmName
    });
    res.status(201).json(result);
  })
);

router.put('/sso/tbiam/realm-settings/:realm',
  verifyToken,
  [
    param('realm').notEmpty().withMessage('Realm is required')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const result = await iamRealmSettingsService.updateRealmSetting(req.params.realm, req.body);
    res.json(result);
  })
);

router.delete('/sso/tbiam/realm-settings/:realm',
  verifyToken,
  [
    param('realm').notEmpty().withMessage('Realm is required')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const result = await iamRealmSettingsService.deleteRealmSetting(req.params.realm);
    res.json(result);
  })
);

router.post('/sso/tbiam/realm-settings/refresh-cache',
  verifyToken,
  asyncHandler(async (req, res) => {
    await iamRealmSettingsService.refreshIamRealmCache();
    const result = await authIntegration.listKeycloakRealmsForSelection();
    res.json({
      success: true,
      message: 'IAM realm cache refreshed',
      realms: result.realms,
      data: result.data
    });
  })
);

// Get Keycloak SSO authorization URL (legacy)
router.get('/sso/tbiam/url',
  asyncHandler(async (req, res) => {
    await iamRealmSettingsService.ensureIamRealmCacheFresh();
    const authUrl = authIntegration.getKeycloakAuthUrl();
    logger.info('Keycloak SSO URL generated');
    res.json({ authUrl, message: 'Keycloak SSO URL generated successfully' });
  })
);

// TB IAM login URL (frontend: GET/POST /sso/tbiam/login-url?realm=...)
router.get('/sso/tbiam/login-url',
  asyncHandler(async (req, res) => {
    const realm = req.query.realm;
    const redirectUri = req.query.redirect_uri || req.query.redirectUri;
    const payload = await authIntegration.getKeycloakSsoLoginRedirect({ realm, redirectUri });
    res.json(payload);
  })
);

router.post('/sso/tbiam/login-url',
  asyncHandler(async (req, res) => {
    const realm = req.body.realm;
    const redirectUri = req.body.redirect_uri || req.body.redirectUri;
    const payload = await authIntegration.getKeycloakSsoLoginRedirect({ realm, redirectUri });
    res.json(payload);
  })
);

// Browser OAuth redirect target (Keycloak → gateway → frontend with sso_pending)
router.get('/sso/tbiam/callback',
  asyncHandler(async (req, res) => {
    const code = req.query.code;
    if (!code) {
      return res.status(400).json({ success: false, message: 'Authorization code is required' });
    }
    const postLoginBase =
      process.env.IAM_POST_LOGIN_REDIRECT ||
      process.env.FRONTEND_URL ||
      'https://192.168.0.182:9007/cybersio';
    try {
      const kcOpts = { state: req.query.state };
      const result = await authIntegration.keycloakLogin(code, sessionMetaFromReq(req), kcOpts);
      const pendingId = authIntegration.storePendingSsoResult(result);
      const separator = postLoginBase.includes('?') ? '&' : '?';
      return res.redirect(
        `${postLoginBase}${separator}sso_pending=${encodeURIComponent(pendingId)}`
      );
    } catch (error) {
      logger.error('TB IAM SSO callback failed', {
        error: error.message,
        status: error.status || error.response?.status
      });
      const separator = postLoginBase.includes('?') ? '&' : '?';
      return res.redirect(`${postLoginBase}${separator}sso_error=1`);
    }
  })
);

// Keycloak SSO callback (SPA / AuthCallback POST)
router.post('/sso/tbiam/callback',
  [
    body('code').notEmpty().withMessage('Authorization code is required')
  ],
  asyncHandler(async (req, res) => {
    const { code } = req.body;
    
    const result = await authIntegration.keycloakLogin(code, sessionMetaFromReq(req));
    logger.info('Keycloak SSO login successful via gateway', {
      userId: result.user?.user_id,
      email: result.user?.user_email
    });
    res.json(result);
  })
);

// Finish browser SSO (frontend: GET/POST /sso/tbiam/complete?pending=...)
router.get('/sso/tbiam/complete',
  asyncHandler(async (req, res) => {
    const result = authIntegration.consumePendingSsoResult(req.query.pending);
    res.json(result);
  })
);

router.post('/sso/tbiam/complete',
  asyncHandler(async (req, res) => {
    const pending = req.body.pending ?? req.query.pending;
    const result = authIntegration.consumePendingSsoResult(pending);
    res.json(result);
  })
);

// Refresh Keycloak token
router.post('/sso/tbiam/refresh',
  [
    body('refreshToken').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;

    const result = await authIntegration.refreshKeycloakToken(refreshToken);

    logger.info('Keycloak token refreshed via gateway');

    res.json(result);
  })
);

// OIDC end-session URL for browser logout (frontend: GET logout-url)
router.get('/sso/tbiam/logout-url',
  asyncHandler(async (req, res) => {
    const postLogoutRedirectUri =
      req.query.post_logout_redirect_uri || req.query.postLogoutRedirectUri;
    const idTokenHint = req.query.id_token_hint || req.query.idTokenHint;
    const realm = req.query.realm;
    const payload = await authIntegration.getKeycloakLogoutRedirectUrl({
      postLogoutRedirectUri,
      idTokenHint,
      realm
    });
    res.json(payload);
  })
);

router.post('/sso/tbiam/logout-url',
  asyncHandler(async (req, res) => {
    const postLogoutRedirectUri =
      req.body.post_logout_redirect_uri || req.body.postLogoutRedirectUri;
    const idTokenHint = req.body.id_token_hint || req.body.idTokenHint;
    const realm = req.body.realm;
    const payload = await authIntegration.getKeycloakLogoutRedirectUrl({
      postLogoutRedirectUri,
      idTokenHint,
      realm
    });
    res.json(payload);
  })
);

// Keycloak SSO logout — revoke gateway session + Keycloak refresh token
router.post('/sso/tbiam/logout',
  asyncHandler(async (req, res) => {
    const refreshToken =
      req.body.refreshToken ||
      req.body.keycloakRefreshToken ||
      req.body.keycloak_refresh_token;
    const idTokenHint = req.body.idTokenHint || req.body.id_token_hint;
    const realm = req.body.realm;

    await authIntegration.revokeGatewaySessionFromAuthHeader(req.headers.authorization);

    const result = await authIntegration.keycloakLogout(refreshToken, {
      realm,
      idTokenHint
    });

    logger.info('Keycloak SSO logout via gateway', { realm: result.realm });

    res.json(result);
  })
);

// Keycloak ROPC (Resource Owner Password Credentials) login
router.post('/sso/tbiam/ropc',
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;

    const result = await authIntegration.keycloakRopcLogin(username, password, sessionMetaFromReq(req));

    console.log("result in ropc>>>>>>>", result);

    logger.info('Keycloak ROPC login successful via gateway', {
      username: result.user?.user_name,
      email: result.user?.user_email,
      tbpamTokenAvailable: !!result.tbpamToken
    });

    res.json(result);
  })
);

// User registration
router.post('/register',
  enforcePlatformProductLicense({ type: 'user' }),
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('user_contact').optional().isString().withMessage('User contact must be a string'),
    body('first_name').notEmpty().withMessage('First name is required'),
    body('last_name').notEmpty().withMessage('Last name is required'),
    body('user_active_status').optional().isBoolean().withMessage('User active status must be a boolean'),
    body('groups').optional().isArray().withMessage('Groups must be an array'),
    body('roles').optional().isArray().withMessage('Roles must be an array')
  ],
  asyncHandler(async (req, res) => {
    const {
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id
    } = req.body;

    try {
      const result = await authIntegration.registerUser({
        username,
        email,
        password,
        user_contact,
        first_name,
        last_name,
        user_active_status,
        groups,
        roles,
        admin_id: admin_id || null,
        ...sessionMetaFromReq(req)
      });

      logger.info('User registered via gateway', {
        email,
        username,
        userId: result.user?.user_id
      });

      res.status(201).json(result);
    } catch (error) {
      if (
        error.code === 'ADMIN_LICENSE_LIMIT_EXCEEDED'
        || error.code === 'USER_LICENSE_LIMIT_EXCEEDED'
      ) {
        return res.status(error.status || 403).json({
          success: false,
          message: error.message
        });
      }

      throw error;
    }
  })
);

/**
 * Login dropdown: list AD/LDAP providers (public, no auth).
 * Use returned id as ldapProviderId on POST /api/auth/login when useLdap=true.
 */
router.get(
  '/ldap-providers',
  asyncHandler((req, res) => {
    const providers = listLdapProvidersForDropdown();
    res.json({
      success: true,
      enabled: providers.length > 0,
      multiProvider: providers.length > 1,
      providers
    });
  })
);

// LDAP availability (no credentials) — extended detail for admin/diagnostics
router.get(
  '/ldap-status',
  asyncHandler((req, res) => {
    const providers = listLdapProvidersPublic();
    const enabled = providers.length > 0;

    res.json({
      success: true,
      ldap: {
        enabled,
        multiProvider: providers.length > 1,
        providers,
        /** @deprecated Use ldap.providers; kept for single-provider clients */
        authMode: providers[0]?.authMode || null,
        defaultRole: providers[0]?.defaultRole || null,
        useGroupRoleMapping: providers[0]?.useGroupRoleMapping ?? false,
        hasRoleMapping: providers[0]?.hasRoleMapping ?? false
      }
    });
  })
);

// User login — local by default; set useLdap: true for Active Directory / LDAP
router.post('/login',
  [
    body().custom((_, { req }) => {
      const hasUsername = String(req.body.username || '').trim();
      const hasEmail = String(req.body.email || '').trim();
      if (!hasUsername && !hasEmail) {
        throw new Error('Username or email is required');
      }
      return true;
    }),
    body('email')
      .optional()
      .if((value) => value && String(value).includes('@'))
      .isEmail()
      .withMessage('Invalid email format'),
    body('ldapProviderId')
      .optional()
      .trim()
      .isLength({ min: 1, max: 64 })
      .matches(/^[a-z0-9][a-z0-9_-]*$/)
      .withMessage('ldapProviderId must be a lowercase slug (a-z, 0-9, _, -)'),
    body('username')
      .optional()
      .trim()
      .isLength({ max: 64 })
      .matches(/^[a-zA-Z0-9._@+-]+$/)
      .withMessage('Username contains invalid characters'),
    body('password')
      .notEmpty()
      .withMessage('Password is required')
      .isLength({ max: 256 })
      .withMessage('Password exceeds maximum length'),
    body('guacTotp').optional(),
    body('guac-totp').optional()
  ],
  validateRequest,
  platformLicenseMiddleware(),
  asyncHandler(async (req, res) => {
    const { email, password, useLdap, username, ldapProviderId, guacTotp: guacTotpCamel, realm } = req.body;
    // Local login resolves by user_name; email is optional (username-only is supported).
    const loginUsername = useLdap
      ? username
      : (username || email);
    const guacTotpRaw = req.body['guac-totp'] ?? guacTotpCamel;
    const guacTotp =
      guacTotpRaw == null || String(guacTotpRaw).trim() === ''
        ? undefined
        : String(guacTotpRaw).trim();

    const forwardedForHeader = req.headers['x-forwarded-for'];
    const tbpamForwardedFor =
      (typeof forwardedForHeader === 'string' && forwardedForHeader.split(',')[0].trim()) ||
      req.ip ||
      undefined;

    const result = await authIntegration.loginUser({
      username: loginUsername,
      email,
      password,
      useLdap,
      ldapProviderId,
      realm,
      guacTotp,
      tbpamForwardedFor,
      ...sessionMetaFromReq(req)
    });

    logger.info('User logged in via gateway', {
      email,
      userId: result.user?.user_id,
      tbpamTokenAvailable: !!result.tbpamToken
    });

    res.json(result);
  })
);

// User logout
// router.post('/logout',
//   [
//     body('token').optional().isString().withMessage('Token must be a string')
//   ],
//   asyncHandler(async (req, res) => {
//     const token = req.body.token || req.headers.authorization?.replace('Bearer ', '');

//     if (!token) {
//       return res.status(400).json({
//         error: 'Token is required',
//         code: 'TOKEN_REQUIRED'
//       });
//     }

//     const result = await authIntegration.logoutUser(token);

//     logger.info('User logged out via gateway');

//     res.json(result);
//   })
// );

router.post('/logout',
  verifyToken,
  asyncHandler(async (req, res) => {
    await authIntegration.revokeUserSession(
      req.user.userId,
      req.user.sessionId,
      req.user.accountType || 'local'
    );
    res.json({
      message: 'Logout successful'
    });
  })
);

// Refresh authentication token
router.post('/refresh-token',
  [
    body('token').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { token } = req.body;

    // Get token from Authorization header
    const authToken = req.headers.authorization?.replace('Bearer ', '');
    if (!authToken) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.refreshToken(token, authToken);

    logger.info('Token refreshed via gateway', {
      userId: result.user?.user_id
    });

    res.json(result);
  })
);


// Change password
router.post('/change-password',
  [
    body('oldPassword').notEmpty().withMessage('Old password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
  ],
  asyncHandler(async (req, res) => {
    const { oldPassword, newPassword } = req.body;

    // Get user from token (assuming middleware extracts user)
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.changePassword(token, oldPassword, newPassword);

    logger.info('Password changed via gateway', {
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Update user status
router.patch('/:userId/status',
  // [
  //   param('userId').isUUID().withMessage('Valid user ID is required'),
  //   body('status').isInt({ min: 0, max: 1 }).withMessage('Status must be 0 or 1')
  // ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { status } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.updateUserStatus(userId, status, token);

    logger.info('User status updated via gateway', {
      userId,
      status,
      updatedBy: 'user'
    });

    res.json(result);
  })
);

// Update user
router.put('/:userId',
  [
    param('userId').isUUID().withMessage('VaSlid user ID is required'),
    body('username').optional().isString().withMessage('Username must be a string'),
    body('email').optional().isEmail().withMessage('Valid email is required'),
    body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('roles').optional().isArray().withMessage('Roles must be an array'),
    body('user_active_status').optional().isBoolean().withMessage('User active status must be a boolean'),
    body('user_contact').optional().isString().withMessage('User contact must be a string'),
    body('first_name').optional().isString().withMessage('First name must be a string'),
    body('last_name').optional().isString().withMessage('Last name must be a string'),
    body('groups').optional().isArray().withMessage('Groups must be an array')
  ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const {
      username,
      email,
      password,
      roles,
      user_active_status,
      user_contact,
      first_name,
      last_name,
      groups
    } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const userData = {
      username,
      email,
      password,
      roles,
      user_active_status,
      user_contact,
      first_name,
      last_name,
      groups
    };

    // Remove undefined values
    Object.keys(userData).forEach(key => {
      if (userData[key] === undefined) {
        delete userData[key];
      }
    });

    const result = await authIntegration.updateUser(userId, userData, token);

    logger.info('User updated via gateway', {
      userId,
      username,
      email,
      updatedBy: 'user'
    });

    res.json(result);
  })
);

router.get('/current-user',
  verifyToken,
  asyncHandler(async (req, res) => {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED',
        message: 'Access token required'
      });
    }
    try {
      const result = await authIntegration.getCurrentUser(authHeader);
      res.json({
        ...result,
        data: result.user
      });
      logger.info('Current user retrieved via gateway', {
        userId: result.user?.user_id,
        email: result.user?.user_email
      });
    } catch (error) {
      const status = error.status || 401;
      res.status(status).json({
        success: false,
        message: error.message || 'Invalid or expired token'
      });
    }
  })
);

// Delete user
router.delete('/:userId',
  [
    param('userId').isUUID().withMessage('Valid user ID is required'),
    body('roles').optional().isArray().withMessage('Roles must be an array')
  ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { roles } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.deleteUser(userId, roles, token);

    logger.info('User deleted via gateway', {
      userId,
      deletedBy: 'user'
    });

    res.json(result);
  })
);

// router.get('/mfa-details' , authIntegration.getMfaDetails(username))

module.exports = router;
