import crypto from 'crypto';

export const TBPAM_ADMINISTER_KEY = 'tbpam.administer';

/** Only these IAM keys are mirrored onto Guacamole /systemPermissions. */
export const CORE_SYNC_PERMISSION_KEYS = new Set([
    TBPAM_ADMINISTER_KEY,
    'tbpam.administer.administer',
    'tbpam.administer.administrator',
    'tbpam.assets.create',
    'tbpam.asset.create',
]);

export const TBPAM_ADMINISTER_KEYS = [
    TBPAM_ADMINISTER_KEY,
    'tbpam.administer.administer',
    'tbpam.administer.administrator',
];

const GUACAMOLE_SYSTEM_BY_KEY = {
    'tbpam.administer': 'ADMINISTER',
    'tbpam.administer.administer': 'ADMINISTER',
    'tbpam.administer.administrator': 'ADMINISTER',
    'tbpam.assets.create': ['CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'],
    'tbpam.asset.create': ['CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'],
};

const MANAGED_SYSTEM_VALUES = ['ADMINISTER', 'CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'];

const valuesOf = (mapped) => (Array.isArray(mapped) ? mapped : [mapped]);

export const filterCoreSyncKeys = (keys) =>
    (keys || []).filter((key) => typeof key === 'string' && CORE_SYNC_PERMISSION_KEYS.has(key));

/** IAM permission row → catalog key (matches PAM UI getPermissionCode). */
export const iamPermissionKey = (permission) => {
    if (!permission) return '';
    if (typeof permission === 'string') return permission;
    const product = permission.productCode ?? permission.product_code ?? '';
    const resource = permission.resourceCode ?? permission.resource_code ?? '';
    const action = permission.actionCode ?? permission.action_code ?? '';
    const derived = [product, resource, action].filter(Boolean).join('.');
    let key =
        permission.permission_key ??
        permission.permissionKey ??
        permission.code ??
        derived;
    if (
        key === 'tbpam.administer.administer' ||
        key === 'tbpam.administer.administrator' ||
        (String(product).toLowerCase() === 'tbpam' && String(resource).toLowerCase() === 'administer')
    ) {
        return TBPAM_ADMINISTER_KEY;
    }
    return String(key || derived);
};

export const coreKeysFromIamPermissions = (permissions) =>
    filterCoreSyncKeys(
        (Array.isArray(permissions) ? permissions : [])
            .map(iamPermissionKey)
            .filter(Boolean),
    );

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
    return filterCoreSyncKeys(list);
};

export const readSystemPermissions = (body) => {
    const data = body?.systemPermissions != null ? body : body?.data;
    const list = data?.systemPermissions;
    if (Array.isArray(list)) return list;
    if (list && typeof list === 'object') {
        return Object.keys(list).filter((key) => list[key]);
    }
    return [];
};

const isAdministerKey = (key) => TBPAM_ADMINISTER_KEYS.includes(key);

/** Maps filtered IAM keys → Guacamole system permission values. */
export const guacamoleSystemGrants = (effectiveKeys) => {
    const keys = new Set(filterCoreSyncKeys(effectiveKeys));
    if ([...keys].some(isAdministerKey)) return ['ADMINISTER'];

    const grants = new Set();
    for (const [key, mapped] of Object.entries(GUACAMOLE_SYSTEM_BY_KEY)) {
        if (isAdministerKey(key)) continue;
        if (keys.has(key)) {
            for (const value of valuesOf(mapped)) grants.add(value);
        }
    }
    return [...grants];
};

/** JSON-patch ops for managed system permissions only. */
export const guacamoleSystemPatch = (current, desired) => {
    const cur = new Set(current || []);
    const next = new Set(desired || []);
    const ops = [];
    for (const value of MANAGED_SYSTEM_VALUES) {
        if (cur.has(value) && !next.has(value)) {
            ops.push({ op: 'remove', path: '/systemPermissions', value });
        } else if (!cur.has(value) && next.has(value)) {
            ops.push({ op: 'add', path: '/systemPermissions', value });
        }
    }
    return ops;
};