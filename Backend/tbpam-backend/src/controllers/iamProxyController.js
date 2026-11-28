/**
 * Proxy CyberSIO IAM (roles / profiles / permission catalog) through tbPAM
 * with a service key, gated by tbpam.roles / tbpam.permissions / tbpam.profiles
 * instead of cybersio.role.read / cybersio.permission.read / cybersio.profile.read.
 */

import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    isCybersioServiceKeyConfigured,
    userBearerFromRequest,
} from '../services/cybersioInternalClient.js';
import { requirePamPermission } from '../middlewares/pamPermission.js';

const ALLOWED_PREFIXES = ['/roles', '/profiles', '/permissions', '/users'];

/** Strip an accidental `/iam` prefix so mount path never leaks into CyberSIO. */
export const iamProxyRemainder = (value) => {
    const raw = String(value || '');
    const stripped = raw.startsWith('/iam') ? raw.slice(4) || '/' : raw;
    return stripped.startsWith('/') ? stripped : `/${stripped}`;
};

const pathOnly = (remainder) => String(remainder || '').split('?')[0];

const IAM_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** auth-v2 roles/profiles filter by product_id UUID; productCode `tbpam` must not be sent as productId. */
export const stripNonUuidProductIdFromUrl = (url) => {
    const raw = String(url || '');
    const q = raw.indexOf('?');
    if (q === -1) return raw;
    const path = raw.slice(0, q);
    const params = new URLSearchParams(raw.slice(q + 1));
    for (const key of ['productId', 'product_id']) {
        const value = params.get(key);
        if (value && !IAM_UUID_RE.test(String(value).trim())) {
            params.delete(key);
        }
    }
    const next = params.toString();
    return next ? `${path}?${next}` : path;
};

/** Which tbPAM key opens this IAM call. `null` means the path is not proxied. */
export const iamRequiredPermission = (method, remainderPath) => {
    const path = pathOnly(remainderPath);
    const verb = String(method || 'GET').toUpperCase();
    const allowed = ALLOWED_PREFIXES.some(
        (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    );
    if (!allowed) return null;

    if (path.startsWith('/roles')) {
        return verb === 'GET' ? 'tbpam.roles.read' : 'tbpam.roles.update';
    }
    if (path.startsWith('/profiles')) {
        return verb === 'GET' ? 'tbpam.profiles.read' : 'tbpam.profiles.update';
    }
    if (path.startsWith('/permissions')) {
        return ['tbpam.permissions.read', 'tbpam.roles.read', 'tbpam.roles.update'];
    }
    if (path.startsWith('/users')) {
        return verb === 'GET'
            ? ['tbpam.profiles.read', 'tbpam.profiles.update', 'tbpam.users.read']
            : null;
    }
    return null;
};

export const requireIamProxyPermission = (req, res, next) => {
    const required = iamRequiredPermission(req.method, iamProxyRemainder(req.path || req.url));
    if (!required) {
        return res.status(404).json({ message: 'Unknown IAM path' });
    }
    return requirePamPermission(required)(req, res, next);
};

export const proxyIam = async (req, res) => {
    if (!isCybersioPeerConfigured()) {
        return res.status(503).json({ message: 'IAM peer is not configured' });
    }

    try {
        const path = `/v2/api${stripNonUuidProductIdFromUrl(iamProxyRemainder(req.url))}`;
        const callerBearer = userBearerFromRequest(req);

        const runProxy = ({ userBearer = '', includeServiceKey = true } = {}) =>
            cybersioV2Request({
                method: req.method,
                path,
                body: req.body,
                userBearer,
                includeServiceKey,
            });

        const attempts = [];
        if (callerBearer) {
            // Placeholder/wrong CYBERSIO_SERVICE_KEY must not break the user's JWT.
            attempts.push({ userBearer: callerBearer, includeServiceKey: false });
        }
        if (isCybersioServiceKeyConfigured()) {
            attempts.push({ userBearer: '', includeServiceKey: true });
        }
        if (callerBearer && isCybersioServiceKeyConfigured()) {
            attempts.push({ userBearer: callerBearer, includeServiceKey: true });
        }
        if (!attempts.length) {
            attempts.push({ userBearer: callerBearer, includeServiceKey: false });
        }

        let response = null;
        for (const attempt of attempts) {
            const next = await runProxy(attempt);
            const status = next?.status ?? 0;
            response = next;
            if (status >= 200 && status < 300) break;
            if (status !== 401 && status !== 403) break;
        }

        const status = response?.status ?? 502;
        if (status === 401 || status === 403) {
            return res.status(502).json({
                success: false,
                message: 'IAM peer rejected credentials (check CYBERSIO_SERVICE_KEY or sign in again).',
                code: 'IAM_UPSTREAM_UNAUTHORIZED',
            });
        }

        return res.status(status).json(response?.data ?? {});
    } catch (error) {
        return res.status(error?.status || 503).json({
            message: error?.message || 'IAM proxy failed',
        });
    }
};
