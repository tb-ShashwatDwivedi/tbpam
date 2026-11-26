import { cybersioV2Request, isCybersioPeerConfigured } from '../services/cybersioInternalClient.js';
import { TBPAM_ADMINISTER_KEYS } from '../helpers/guacamoleRbac.js';

const CACHE_MS = 60_000;
const effectiveByUser = new Map();

const tbpamKeys = (list) =>
    (Array.isArray(list) ? list : []).filter(
        (key) => typeof key === 'string' && key.startsWith('tbpam.'),
    );

export const fetchPamEffectiveKeys = async (username) => {
    const name = String(username || '').trim();
    if (!name || !isCybersioPeerConfigured()) return null;

    const now = Date.now();
    const cached = effectiveByUser.get(name);
    if (cached && now - cached.at < CACHE_MS) return cached.keys;

    try {
        const response = await cybersioV2Request({
            method: 'GET',
            path: `/v2/api/users/effective-permissions?username=${encodeURIComponent(name)}`,
        });
        const status = response?.status ?? 0;
        if (status < 200 || status >= 300) return null;
        const body = response?.data;
        const raw = body?.data?.effectivePermissions ?? body?.effectivePermissions;
        const keys = tbpamKeys(raw);
        effectiveByUser.set(name, { at: now, keys });
        return keys;
    } catch {
        return null;
    }
};

export const hasPamPermission = (heldKeys, required) => {
    const have = new Set(heldKeys || []);
    if (TBPAM_ADMINISTER_KEYS.some((key) => have.has(key))) return true;
    const needed = Array.isArray(required) ? required : [required];
    return needed.some((key) => have.has(key));
};

/** Gate mutating routes on CyberSIO tbPAM IAM keys (skipped when IAM peer is off). */
export const requirePamPermission = (required) => async (req, res, next) => {
    if (!isCybersioPeerConfigured()) return next();

    const username = req.pam_current_user?.username;
    if (!username) {
        return res.status(403).json({ message: 'Forbidden', code: 'USER_REQUIRED' });
    }

    const keys = await fetchPamEffectiveKeys(username);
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