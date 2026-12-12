import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    userBearerFromRequest,
} from '../services/cybersioInternalClient.js';
import { normalizeClientIp } from '../helpers/ipUtils.js';

const extractIamIdentity = (body) => {
    const data = body?.data ?? body;
    const user = data?.user ?? data;
    const username =
        user?.username
        || user?.preferred_username
        || data?.username
        || '';
    const userId = user?.id || user?.userId || data?.userId || null;
    const tenantId =
        user?.tenant_id
        || user?.tenantId
        || data?.tenant_id
        || data?.tenantId
        || null;
    const effectivePermissions =
        data?.effectivePermissions
        || user?.effectivePermissions
        || [];
    return {
        username: String(username || '').trim(),
        userId: userId != null ? String(userId) : null,
        tenantId: tenantId != null ? String(tenantId) : null,
        effectivePermissions: Array.isArray(effectivePermissions) ? effectivePermissions : [],
    };
};

/**
 * CyberSIO IAM authentication for PAM-owned session APIs (no Guacamole authToken).
 */
export const authenticateIam = async (req, res, next) => {
    if (!isCybersioPeerConfigured()) {
        return res.status(503).json({
            status: 503,
            success: false,
            code: 'IAM_NOT_CONFIGURED',
            message: 'CyberSIO identity service is not configured',
        });
    }

    const userBearer = userBearerFromRequest(req);
    if (!userBearer) {
        return res.status(401).json({
            status: 401,
            success: false,
            code: 'IAM_TOKEN_REQUIRED',
            message: 'CyberSIO access token required',
        });
    }

    try {
        const response = await cybersioV2Request({
            method: 'GET',
            path: '/v2/api/auth/me',
            userBearer,
            includeServiceKey: false,
            timeout: 30000,
        });

        const status = response?.status ?? 0;
        if (status === 401 || status === 403) {
            return res.status(401).json({
                status: 401,
                success: false,
                code: 'IAM_UNAUTHORIZED',
                message: 'Invalid or expired CyberSIO session',
            });
        }
        if (status < 200 || status >= 300) {
            return res.status(503).json({
                status: 503,
                success: false,
                code: 'IAM_UNAVAILABLE',
                message: 'Unable to validate identity with CyberSIO',
            });
        }

        const identity = extractIamIdentity(response?.data);
        if (!identity.username) {
            return res.status(401).json({
                status: 401,
                success: false,
                code: 'IAM_IDENTITY_INCOMPLETE',
                message: 'CyberSIO identity response missing username',
            });
        }

        req.iam_user_bearer = userBearer;
        req.iam_identity = identity;
        req.pam_current_user = {
            username: identity.username,
            userId: identity.userId,
            tenantId: identity.tenantId,
            effectivePermissions: identity.effectivePermissions,
            source_ip: normalizeClientIp(
                req.headers['x-forwarded-for'] || req.ip || req.connection?.remoteAddress,
            ) || 'unknown',
            auth_source: 'cybersio_iam',
        };

        return next();
    } catch (error) {
        console.warn('[authenticateIam] Identity validation failed:', error?.message);
        return res.status(503).json({
            status: 503,
            success: false,
            code: 'IAM_VALIDATION_FAILED',
            message: 'Identity validation failed',
        });
    }
};