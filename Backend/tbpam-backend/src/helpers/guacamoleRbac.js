import crypto from 'crypto';

export const TBPAM_ADMINISTER_KEY = 'tbpam.tbpamcore.administer';

/**
 * The seeded catalog ships the admin/audit permissions under more than one
 * key. Every spelling is honoured, so granting any of them grants the
 * matching core system permission.
 */
export const TBPAM_ADMINISTER_KEYS = [
    TBPAM_ADMINISTER_KEY,
    'tbpam.system.administer',
];

export const TBPAM_AUDIT_KEYS = [
    'tbpam.tbpamcore.audit',
    'tbpam.system.audit',
    'tbpam.super.audit',
];

// Permission resource is tbpamcore. These values are the core system permissions.
export const GUACAMOLE_SYSTEM_BY_KEY = {
    'tbpam.tbpamcore.administer': 'ADMINISTER',
    'tbpam.system.administer': 'ADMINISTER',
    'tbpam.tbpamcore.audit': 'AUDIT',
    'tbpam.system.audit': 'AUDIT',
    'tbpam.super.audit': 'AUDIT',
    'tbpam.tbpamcore.create_user': 'CREATE_USER',
    'tbpam.tbpamcore.create_user_group': 'CREATE_USER_GROUP',
    'tbpam.tbpamcore.create_connection': 'CREATE_CONNECTION',
    'tbpam.tbpamcore.create_connection_group': 'CREATE_CONNECTION_GROUP',
    'tbpam.tbpamcore.create_sharing_profile': 'CREATE_SHARING_PROFILE',
};

// Deduplicated — several keys map to the same core system permission.
const SYSTEM_VALUES = [...new Set(Object.values(GUACAMOLE_SYSTEM_BY_KEY))];

/** The service admin account keeps its core rights. Syncing it would remove them. */
export const shouldSyncUsername = (username) => {
    const name = String(username || '').trim();
    const admin = String(process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin').trim();
    if (!name || name.toLowerCase() === 'unknown') return false;
    if (admin && name.toLowerCase() === admin.toLowerCase()) return false;
    return true;
};

/** Login may send the key list. A wrong caller is ignored so this route cannot grant ADMINISTER. */
export const trustedEffectiveKeys = (headerValue, list) => {
    const expected = String(process.env.CYBERSIO_SERVICE_KEY || '').trim();
    const provided = String(headerValue || '');
    if (!expected || !Array.isArray(list)) return undefined;
    const left = Buffer.from(provided);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return undefined;
    return list.filter((key) => typeof key === 'string');
};

export const readSystemPermissions = (body) => {
    const data = body?.systemPermissions ? body : body?.data;
    const list = data?.systemPermissions;
    return Array.isArray(list) ? list : [];
};

const asCoreKey = (key) => String(key || '').replace(/^tbpam\.guacamole\./, 'tbpam.tbpamcore.');

/** Administer replaces the other six. A missing key grants nothing. */
export const guacamoleSystemGrants = (effectiveKeys) => {
    const keys = new Set([...(effectiveKeys || [])].map(asCoreKey));
    if (TBPAM_ADMINISTER_KEYS.some((key) => keys.has(key))) return ['ADMINISTER'];

    const grants = new Set();
    for (const [key, value] of Object.entries(GUACAMOLE_SYSTEM_BY_KEY)) {
        if (TBPAM_ADMINISTER_KEYS.includes(key)) continue;
        if (keys.has(key)) grants.add(value);
    }
    return [...grants];
};

/** Only /systemPermissions. Connection and user object grants are left alone. */
export const guacamoleSystemPatch = (current, desired) => {
    const cur = new Set(current || []);
    const next = new Set(desired || []);
    const ops = [];
    for (const value of SYSTEM_VALUES) {
        if (cur.has(value) && !next.has(value)) {
            ops.push({ op: 'remove', path: '/systemPermissions', value });
        } else if (!cur.has(value) && next.has(value)) {
            ops.push({ op: 'add', path: '/systemPermissions', value });
        }
    }
    return ops;
};
