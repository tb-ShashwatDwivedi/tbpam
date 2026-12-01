/**
 * Proxy CyberSIO IAM (roles / profiles / permission catalog) through tbPAM
 * with a service key, gated by tbpam.role / tbpam.permission / tbpam.profile
 * instead of cybersio.role.read / cybersio.permission.read / cybersio.profile.read.
 */

import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    isCybersioServiceKeyConfigured,
    userBearerFromRequest,
} from '../services/cybersioInternalClient.js';
import { requirePamPermission } from '../middlewares/pamPermission.js';
import { triggerCoreSyncAfterIamWrite } from '../services/guacamoleRbacSync.js';

const ALLOWED_PREFIXES = ['/roles', '/profiles', '/permissions', '/users'];

/** tbPAM mounts that differ from CyberSIO path (avoid clash with local /permissions and /users). */
const IAM_MOUNT_ALIASES = [
    ['/identity-permissions', '/permissions'],
    ['/identity-users', '/users'],
];

const normalizeIamPath = (pathOnly) => {
    let path = pathOnly;
    for (const [mount, upstream] of IAM_MOUNT_ALIASES) {
        if (path === mount || path.startsWith(`${mount}/`)) {
            path = path.replace(mount, upstream);
            break;
        }
    }
    return path;
};

/** Resolve `/v1/tbpam/...` (and legacy `/v1/tbpam/iam/...`) to the CyberSIO IAM path. */
export const iamRequestRemainder = (req) => {
    const raw = String(req?.originalUrl || req?.url || '');
    let path = raw.split('?')[0];
    path = path.replace(/^\/v1\/tbpam/, '') || '/';
    if (path.startsWith('/iam')) path = path.slice(4) || '/';
    if (!path.startsWith('/')) path = `/${path}`;
    path = normalizeIamPath(path);
    const qs = raw.includes('?') ? raw.slice(raw.indexOf('?')) : '';
    return `${path}${qs}`;
};

/** @deprecated Use iamRequestRemainder(req). Kept for tests that pass path strings. */
export const iamProxyRemainder = (value) => {
    const raw = String(value || '');
    const qs = raw.includes('?') ? raw.slice(raw.indexOf('?')) : '';
    let stripped = raw.split('?')[0];
    stripped = stripped.replace(/^\/v1\/tbpam/, '') || '/';
    if (stripped.startsWith('/iam')) stripped = stripped.slice(4) || '/';
    const path = normalizeIamPath(stripped.startsWith('/') ? stripped : `/${stripped}`);
    return `${path}${qs}`;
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

const CRUD_BY_VERB = {
    GET: 'read',
    POST: 'create',
    PATCH: 'update',
    PUT: 'update',
    DELETE: 'delete',
};

const iamCrudKey = (resource, verb) => {
    const action = CRUD_BY_VERB[String(verb || 'GET').toUpperCase()];
    return action ? `tbpam.${resource}.${action}` : null;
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
        return iamCrudKey('role', verb);
    }
    if (path.startsWith('/profiles')) {
        return iamCrudKey('profile', verb);
    }
    if (path.startsWith('/permissions')) {
        if (verb === 'GET') {
            return [
                'tbpam.permission.read',
                'tbpam.role.read',
                'tbpam.role.create',
                'tbpam.role.update',
            ];
        }
        return iamCrudKey('permission', verb);
    }
    if (path.startsWith('/users')) {
        if (verb === 'GET') {
            return ['tbpam.profile.read', 'tbpam.profile.update', 'tbpam.users.read'];
        }
        return iamCrudKey('users', verb) || iamCrudKey('profile', verb);
    }
    return null;
};

export const requireIamProxyPermission = (req, res, next) => {
    const required = iamRequiredPermission(req.method, iamRequestRemainder(req));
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
        const path = `/v2/api${stripNonUuidProductIdFromUrl(iamRequestRemainder(req))}`;
        const callerBearer = userBearerFromRequest(req);

        const runProxy = ({ userBearer = '', includeServiceKey = true } = {}) =>
            cybersioV2Request({
                method: req.method,
                path,
                body: req.body,
                userBearer,
                includeServiceKey,
            });

        // tbPAM already enforced tbpam.role.* / profile.* / permission.* — forward the
        // user JWT only (no service key). CyberSIO must accept those keys on /roles|profiles|permissions.
        const attempts = [];
        if (callerBearer) {
            attempts.push({ userBearer: callerBearer, includeServiceKey: false });
        }
        if (callerBearer && isCybersioServiceKeyConfigured()) {
            attempts.push({ userBearer: callerBearer, includeServiceKey: true });
        }
        if (!attempts.length) {
            attempts.push({ userBearer: '', includeServiceKey: isCybersioServiceKeyConfigured() });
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

        if (status >= 200 && status < 300) {
            const createdRoleId =
                String(req.method || '').toUpperCase() === 'POST'
                && pathOnly(iamRequestRemainder(req)) === '/roles'
                    ? response?.data?.data?.id
                        ?? response?.data?.id
                        ?? response?.data?.role?.id
                    : '';
            triggerCoreSyncAfterIamWrite(
                req.method,
                iamRequestRemainder(req),
                req.body,
                userBearerFromRequest(req),
                createdRoleId ? String(createdRoleId) : '',
            );
        }

        return res.status(status).json(response?.data ?? {});
    } catch (error) {
        return res.status(error?.status || 503).json({
            message: error?.message || 'IAM proxy failed',
        });
    }
};
