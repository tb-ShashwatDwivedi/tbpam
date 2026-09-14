const logger = require("../utils/logger");
const jwt = require("jsonwebtoken");
const {
  isAccessTokenSessionValid,
  touchUserSession,
} = require("../services/userSessionValidation");

const verifyToken = async (req, res, next) => {
  const expandEquivalentRoles = (roles = []) => {
    const expanded = new Set(
      (Array.isArray(roles) ? roles : [])
        .map((role) => String(role || '').trim())
        .filter(Boolean)
    );
    const lower = new Set([...expanded].map((role) => role.toLowerCase()));
    const hasTbiamAdmin = lower.has('tbiam-admin');
    const hasCybersioAdmin = lower.has('cybersio-admin') || lower.has('admin');

    if (hasTbiamAdmin || hasCybersioAdmin) {
      expanded.add('tbiam-admin');
      expanded.add('cybersio-admin');
      expanded.add('admin');
      expanded.add('tbsiemadmin');
    }

    return [...expanded];
  };

  const buildAuthContext = (decoded) => {
    const accountType =
      decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak'
        ? 'sso'
        : 'local';
    const userId =
      accountType === 'sso'
        ? decoded.sso_user_id || decoded.user_id
        : decoded.user_id || decoded.admin_id;
    return {
      accountType,
      userId,
      sessionId: decoded.session_id,
      jwtId: decoded.jwt_id,
    };
  };

  const attachUserToRequest = (decoded, authContext) => {
    const tokenRoles = Array.isArray(decoded.roles)
      ? decoded.roles
      : decoded.roles
      ? [decoded.roles]
      : [];
    req.user = {
      userId: authContext.userId,
      ssoUserId:
        decoded.sso_user_id || (authContext.accountType === 'sso' ? authContext.userId : null),
      accountType: authContext.accountType,
      realm: decoded.realm || decoded.keycloak_realm || null,
      username: decoded.username,
      email: decoded.email,
      roles: expandEquivalentRoles(tokenRoles),
      groups: Array.isArray(decoded.groups)
        ? decoded.groups
        : decoded.groups
        ? [decoded.groups]
        : [],
      sessionId: authContext.sessionId,
      jwtId: authContext.jwtId,
    };
  };

  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }
    if (!token && req.query.token) {
      token = req.query.token;
    }

    if (!token) {
      return res.status(401).json({
        error: "Access token required",
        code: "TOKEN_REQUIRED",
        message: "Authorization token is required",
      });
    }

    let decoded;
    let allowExpiredToken = false;
    const jwtSecret = process.env.JWT_SECRET || "supersecretkey";
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch (verifyError) {
      if (verifyError.name !== "TokenExpiredError") {
        throw verifyError;
      }
      // Keep users logged in while server-side session remains active.
      decoded = jwt.verify(token, jwtSecret, { ignoreExpiration: true });
      allowExpiredToken = true;
    }

    const { accountType, userId, sessionId, jwtId } = buildAuthContext(decoded);

    if (!userId || !sessionId || !jwtId) {
      return res.status(401).json({
        error: "Unauthorized",
        code: "SESSION_REQUIRED",
        message:
          "This token is not bound to a server session. Please sign in again.",
      });
    }

    const sessionOk = await isAccessTokenSessionValid(
      userId,
      sessionId,
      jwtId,
      accountType
    );
    if (!sessionOk) {
      return res.status(401).json({
        error: "Unauthorized",
        code: allowExpiredToken ? "TOKEN_EXPIRED" : "SESSION_EXPIRED",
        message:
          allowExpiredToken
            ? "Your token has expired and no active session was found. Please sign in again."
            : "Your session has expired or is no longer active. Please sign in again.",
      });
    }

    // Don't await — last_seen writes have been taking 1–27s and block every
    // authenticated route (e.g. /api/v1/license/platform-license) as "pending".
    touchUserSession(userId, sessionId, accountType).catch((err) => {
      logger.warn("Failed to touch user session", {
        userId,
        error: err.message,
      });
    });

    attachUserToRequest(decoded, { accountType, userId, sessionId, jwtId });

    logger.debug("Token verified successfully", {
      userId: req.user.userId,
      roles: req.user.roles,
      usedExpiredToken: allowExpiredToken,
    });

    next();
  } catch (error) {
    logger.error("Token verification failed", {
      error: error.message,
    });

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        error: "Invalid token",
        code: "INVALID_TOKEN",
      });
    }

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        error: "Token expired",
        code: "TOKEN_EXPIRED",
      });
    }

    return res.status(401).json({
      error: "Authentication failed",
      code: "AUTH_FAILED",
    });
  }
};

module.exports = { verifyToken };
