import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    userBearerFromRequest,
} from '../services/cybersioInternalClient.js';
import { TBPAM_ADMINISTER_KEYS } from '../helpers/guacamoleRbac.js';

const CACHE_MS = 60_000;
const effectiveByUser = new Map();

/** Drop cached IAM keys after role/profile changes so the next request sees fresh grants. */
export const invalidatePamEffectiveCache = (username) => {
    const name = String(username || '').trim();
    if (name) effectiveByUser.delete(name);
    else effectiveByUser.clear();
};

const tbpamKeys = (list) =>
    (Array.isArray(list) ? list : []).filter(
        (key) => typeof key === 'string' && key.startsWith('tbpam.'),
    );

const extractEffectiveKeys = (body) =>
    tbpamKeys(body?.data?.effectivePermissions ?? body?.effectivePermissions);

export const fetchPamEffectiveKeys = async (username, req, { timeoutMs = 30000 } = {}) => {
    const name = String(username || '').trim();
    if (!name || !isCybersioPeerConfigured()) return null;

    const now = Date.now();
    const cached = effectiveByUser.get(name);
    if (cached && now - cached.at < CACHE_MS) return cached.keys;

    const userBearer = userBearerFromRequest(req);

    const loadKeys = async (path, bearer, includeServiceKey) => {
        const response = await cybersioV2Request({
            method: 'GET',
            path,
            userBearer: bearer,
            includeServiceKey,
            timeout: timeoutMs,
        });
        const status = response?.status ?? 0;
        if (status >= 200 && status < 300) {
            return extractEffectiveKeys(response?.data);
        }
        return null;
    };

    const effectivePath = `/v2/api/users/effective-permissions?username=${encodeURIComponent(name)}`;

    try {
        let keys = null;
        if (userBearer) {
            keys = await loadKeys(effectivePath, userBearer, false);
        }
        if (keys == null) {
            // Service key only — do not attach Guacamole/opaque tokens to IAM.
            keys = await loadKeys(effectivePath, '', true);
        }
        if (keys != null) {
            effectiveByUser.set(name, { at: now, keys });
            return keys;
        }
    } catch {
        /* fall through — try auth/me with the user JWT */
    }

    if (!userBearer) return null;

    try {
        let keys = await loadKeys('/v2/api/auth/me', userBearer, false);
        if (keys == null) {
            keys = await loadKeys('/v2/api/auth/me', '', true);
        }
        if (keys == null) return null;
        effectiveByUser.set(name, { at: now, keys });
        return keys;
    } catch {
        return null;
    }
};

/** Accept legacy plural catalog keys (`tbpam.roles.read`) at the tbPAM gate only. */
const pamKeyVariants = (key) => {
    const raw = String(key || '');
    const keys = [raw];
    const m = /^tbpam\.([^.]+)\.([^.]+)$/.exec(raw);
    if (!m) return keys;
    const [, res, act] = m;
    if (res.endsWith('s') && res.length > 2) keys.push(`tbpam.${res.slice(0, -1)}.${act}`);
    else if (!res.endsWith('s')) keys.push(`tbpam.${res}s.${act}`);
    return keys;
};

export const hasPamPermission = (heldKeys, required) => {
    const have = new Set(heldKeys || []);
    if (TBPAM_ADMINISTER_KEYS.some((key) => have.has(key))) return true;
    const needed = Array.isArray(required) ? required : [required];
    return needed.some((key) => pamKeyVariants(key).some((variant) => have.has(variant)));
};

/** Gate mutating routes on CyberSIO tbPAM IAM keys (skipped when IAM peer is off). */
export const requirePamPermission = (required) => async (req, res, next) => {
    if (!isCybersioPeerConfigured()) return next();

    const username = req.pam_current_user?.username;
    if (!username) {
        return res.status(403).json({ message: 'Forbidden', code: 'USER_REQUIRED' });
    }

    const keys = await fetchPamEffectiveKeys(username, req);
    if (keys == null) {
        return res.status(503).json({ message: 'Could not load IAM permissions' });
    }

    if (!hasPamPermission(keys, required)) {
        const need = Array.isArray(required) ? required : [required];
        return res.status(403).json({
            message: 'Insufficient permission',
            required: need,
        });
    }

    req.pam_effective_keys = keys;
    return next();
};