import axios from 'axios';
import https from 'https';
import { getCoreUrls } from '../config/coreUrls.js';
import { BACKEND_API } from '../constants/backend_api.js';
import {
    coreKeysFromIamPermissions,
    filterCoreSyncKeys,
    guacamoleSystemGrants,
    guacamoleSystemPatch,
    readSystemPermissions,
    shouldSyncUsername,
} from '../helpers/guacamoleRbac.js';
import { cybersioV2Request, isCybersioPeerConfigured } from './cybersioInternalClient.js';
import { invalidatePamEffectiveCache } from '../middlewares/pamPermission.js';
import { clearSystemPermissionCache } from '../helpers/guacamoleSystemPermission.js';

const agent = new https.Agent({ rejectUnauthorized: false });
const recent = new Map();

const bearerHeader = (userBearer = '') =>
    String(userBearer || '')
        .trim()
        .replace(/^Bearer\s+/i, '');

/** IAM reads: caller JWT first (sync API), then service key / service token. */
const iamV2Get = async (path, userBearer = '') => {
    const bearer = bearerHeader(userBearer);
    const attempts = [];
    if (bearer) attempts.push({ userBearer: bearer, includeServiceKey: false });
    if (bearer) attempts.push({ userBearer: bearer, includeServiceKey: true });
    attempts.push({ userBearer: '', includeServiceKey: true });

    let last = null;
    for (const attempt of attempts) {
        const response = await cybersioV2Request({ method: 'GET', path, ...attempt });
        last = response;
        const status = response?.status ?? 0;
        if (status >= 200 && status < 300) return response;
        if (status !== 401 && status !== 403) return response;
    }
    return last;
};

const adminTokenFor = async (coreUrl) => {
    const username = process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin';
    const password = process.env.TBPAM_CORE_API_ADMIN_PASSWORD || 'Admin@123456';
    const response = await axios.post(
        `${coreUrl}/api/tokens`,
        new URLSearchParams({ username, password }).toString(),
        {
            httpsAgent: agent,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            validateStatus: () => true,
            timeout: 20000,
        },
    );
    return response.data?.authToken || null;
};

/**
 * Mark this user's core system permissions from RBAC.
 * Uses TBPAM_CORE_URLS. A failed read is not treated as an empty grant list.
 */
export const syncGuacamoleSystemPermissions = async (
    username,
    providedKeys,
    token,
    { userBearer = '', fallbackKeys, mapFromRole = false } = {},
) => {
    if (!isGuacamoleRbacSyncEnabled()) {
        return { ok: true, skipped: true, reason: 'disabled' };
    }
    const name = String(username || '').trim();
    if (!shouldSyncUsername(name)) return { ok: false, skipped: true, reason: 'username' };

    const hasExplicitKeys = providedKeys !== undefined && providedKeys !== null;
    let keys = hasExplicitKeys ? filterCoreSyncKeys(providedKeys) : undefined;
    let keysSource = hasExplicitKeys ? 'explicit' : 'effective';

    if (!hasExplicitKeys && !isCybersioPeerConfigured()) {
        return { ok: false, skipped: true, reason: 'cybersio' };
    }
    if (!hasExplicitKeys) {
        const resolved = await resolveIamCoreKeys(name, userBearer, { fallbackKeys, mapFromRole });
        if (resolved.keys == null) {
            return {
                ok: false,
                status: resolved.status,
                reason: resolved.reason || 'effective-permissions',
            };
        }
        keys = resolved.keys;
        keysSource = resolved.source;
    } else {
        keys = filterCoreSyncKeys(keys);
    }
    const desired = guacamoleSystemGrants(keys);

    // Other users' /permissions must use guacadmin — a normal session token often 404s
    // (wrong core from token registry or missing ADMINISTER on the caller).
    const cores = getCoreUrls().filter((core) => core.url);
    if (!cores.length) return { ok: false, skipped: true, reason: 'core-url' };

    const tried = [];

    for (const core of cores) {
        try {
            const token = await adminTokenFor(core.url);
            if (!token) {
                tried.push({ core: core.id, reason: 'admin-token' });
                continue;
            }

            const listRes = await axios.get(`${core.url}/api/session/data/postgresql/users`, {
                headers: { 'Guacamole-Token': token },
                httpsAgent: agent,
                validateStatus: () => true,
                timeout: 20000,
            });
            const coreName =
                listRes.status >= 200 && listRes.status < 300
                    ? resolveCoreUsername(coreUsernames(listRes.data), name)
                    : '';
            if (!coreName) {
                tried.push({
                    core: core.id,
                    reason: 'user-not-on-core',
                    message: `No Guacamole user "${name}" on this core — create the user in PAM Users or log in once to sync.`,
                });
                continue;
            }

            const path = `/api/session/data/postgresql/users/${encodeURIComponent(coreName)}/permissions`;

            const currentRes = await axios.get(`${core.url}${path}`, {
                headers: { 'Guacamole-Token': token },
                httpsAgent: agent,
                validateStatus: () => true,
                timeout: 20000,
            });
            if (currentRes.status === 404) {
                tried.push({
                    core: core.id,
                    reason: 'user-not-on-core',
                    message: `No Guacamole user "${name}" on this core — create the user in PAM Users first.`,
                });
                continue;
            }
            if (currentRes.status < 200 || currentRes.status >= 300) {
                tried.push({ core: core.id, status: currentRes.status });
                continue;
            }

            const current = readSystemPermissions(currentRes.data);
            const ops = guacamoleSystemPatch(current, desired);
            if (!ops.length) {
                return { ok: true, core: core.url, desired, ops, keysSource };
            }

            let patched = null;
            let status = 0;
            for (let attempt = 0; attempt < 3; attempt++) {
                patched = await axios.patch(`${core.url}${path}`, ops, {
                    headers: { 'Guacamole-Token': token, 'Content-Type': 'application/json' },
                    httpsAgent: agent,
                    validateStatus: () => true,
                    timeout: 20000,
                });
                status = patched.status ?? 0;
                if (status === 200 || status === 204) break;
                if (status < 500 || attempt === 2) break;
                await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
            }
            if (status === 200 || status === 204) {
                /* The permission just changed - the cached admin flag must not
                   keep the old answer for the rest of its TTL. */
                clearSystemPermissionCache(name);
            }
            return {
                ok: status === 200 || status === 204,
                status,
                core: core.url,
                desired,
                ops,
                keysSource,
            };
        } catch (error) {
            tried.push({ core: core.id, reason: error?.message || 'core' });
        }
    }

    const missingOnCore = tried.every((row) => row.reason === 'user-not-on-core');
    if (missingOnCore && tried.length) {
        return {
            ok: false,
            skipped: true,
            status: 404,
            reason: 'user-not-on-core',
            username: name,
            message: `User "${name}" was not found on tbPAM core. Create or sync the user in Guacamole (PAM → Users) before assigning core permissions.`,
            desired,
            tried,
        };
    }

    return { ok: false, reason: 'core', desired, tried };
};

const asList = (body) => {
    if (Array.isArray(body)) return body;
    if (Array.isArray(body?.data)) return body.data;
    if (Array.isArray(body?.items)) return body.items;
    if (Array.isArray(body?.data?.items)) return body.data.items;
    if (Array.isArray(body?.data?.data)) return body.data.data;
    return [];
};

const usernameOf = (user) =>
    String(user?.username || user?.userName || user?.preferredUsername || '').trim();

const coreUsernames = (body) => {
    if (Array.isArray(body)) {
        return body.map((row) => String(row?.username || '').trim()).filter(Boolean);
    }
    if (body && typeof body === 'object') {
        return Object.keys(body).map((key) => String(key).trim()).filter(Boolean);
    }
    return [];
};

/** IAM profile users may differ in case from Guacamole usernames. */
const resolveCoreUsername = (listed, requested) => {
    const req = String(requested || '').trim();
    if (!req || !listed.length) return '';
    if (listed.includes(req)) return req;
    return listed.find((name) => name.toLowerCase() === req.toLowerCase()) || '';
};

const listField = (row, keys) => {
    for (const key of keys) {
        if (Array.isArray(row?.[key])) return row[key];
    }
    return [];
};

const idOf = (item) => (typeof item === 'string' || typeof item === 'number' ? item : item?.id);

const IAM_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const iamPathOnly = (remainder) => String(remainder || '').split('?')[0];

const cybersioRecord = async (path, userBearer = '') => {
    const response = await iamV2Get(path, userBearer);
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;
    const body = response?.data;
    return body?.data ?? body?.user ?? body?.profile ?? body?.role ?? body;
};

const usernameFromUserId = async (id, userBearer = '') => {
    const record = await cybersioRecord(`/v2/api/users/${encodeURIComponent(id)}`, userBearer);
    return record ? usernameOf(record) : '';
};

const findIamUserByUsername = async (username, userBearer = '') => {
    const response = await iamV2Get(
        `/v2/api/users?search=${encodeURIComponent(username)}&page=0&limit=50`,
        userBearer,
    );
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;
    const wanted = String(username || '').trim().toLowerCase();
    return (
        asList(response?.data).find((row) => usernameOf(row).toLowerCase() === wanted) ?? null
    );
};

const profileListForRoleScan = async (userBearer) => {
    const paths = [
        '/v2/api/profiles?product=tbpam&page=0&limit=10000',
        '/v2/api/profiles?productCode=tbpam&page=0&limit=10000',
        '/v2/api/profiles?page=0&limit=10000',
    ];
    let lastOk = null;
    for (const path of paths) {
        const response = await iamV2Get(path, userBearer);
        const status = response?.status ?? 0;
        if (status >= 200 && status < 300) {
            lastOk = response;
            if (asList(response?.data).length) return response;
        }
    }
    return lastOk || iamV2Get(paths[0], userBearer);
};

/** List rows omit roleIds/users — load full profile when needed. */
const loadProfileRow = async (row, userBearer = '') => {
    const pid = idOf(row);
    const roles = listField(row, ['roleIds', 'roles']);
    const users = listField(row, ['userIds', 'users']);
    if (pid && (!roles.length || !users.length)) {
        return (await cybersioRecord(`/v2/api/profiles/${encodeURIComponent(pid)}`, userBearer)) || row;
    }
    return row;
};

const profileIncludesRole = (profile, roleId) =>
    listField(profile, ['roleIds', 'roles'])
        .map(idOf)
        .filter(Boolean)
        .some((id) => String(id) === String(roleId));

const memberMatchesUser = (entry, { username, userId }) => {
    const wanted = String(username || '').trim().toLowerCase();
    if (typeof entry === 'object') {
        const un = usernameOf(entry).toLowerCase();
        if (un && un === wanted) return true;
        if (userId && String(idOf(entry)) === String(userId)) return true;
        return false;
    }
    if (userId && String(entry) === String(userId)) return true;
    return false;
};

const usernamesOnProfile = async (profile, userBearer = '') => {
    const names = new Set();
    for (const user of listField(profile, ['userIds', 'users'])) {
        const embedded = typeof user === 'object' ? usernameOf(user) : '';
        const name = embedded || (idOf(user) ? await usernameFromUserId(idOf(user), userBearer) : '');
        if (name) names.add(name);
    }
    return [...names];
};

const roleCoreKeysCached = async (roleId, userBearer, cache) => {
    const key = String(roleId);
    if (cache.has(key)) return cache.get(key);
    const keys = await coreKeysForRoleId(roleId, userBearer);
    cache.set(key, keys);
    return keys;
};

/** When effective-permissions 500s — union core keys from every role on the user's profiles. */
const coreKeysFromUserProfiles = async (username, userBearer = '') => {
    const userRecord = await findIamUserByUsername(username, userBearer);
    const userId = userRecord ? idOf(userRecord) : '';
    const response = await profileListForRoleScan(userBearer);
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;

    const roleCache = new Map();
    const keys = new Set();
    for (const row of asList(response?.data)) {
        const profile = await loadProfileRow(row, userBearer);
        const users = listField(profile, ['userIds', 'users']);
        const onProfile = users.some((entry) => memberMatchesUser(entry, { username, userId }));
        if (!onProfile) continue;

        const roleIds = listField(profile, ['roleIds', 'roles']).map(idOf).filter(Boolean);
        for (const roleId of roleIds) {
            for (const coreKey of await roleCoreKeysCached(roleId, userBearer, roleCache)) {
                keys.add(coreKey);
            }
        }
    }
    return [...keys];
};

const resolveIamCoreKeys = async (username, userBearer = '', { fallbackKeys, mapFromRole = false } = {}) => {
    if (mapFromRole && Array.isArray(fallbackKeys) && fallbackKeys.length) {
        return { keys: filterCoreSyncKeys(fallbackKeys), source: 'role' };
    }

    const response = await iamV2Get(
        `/v2/api/users/effective-permissions?username=${encodeURIComponent(username)}`,
        userBearer,
    );
    const status = response?.status ?? 0;
    if (status >= 200 && status < 300) {
        const body = response?.data;
        const list = body?.data?.effectivePermissions ?? body?.effectivePermissions;
        if (Array.isArray(list)) {
            return { keys: filterCoreSyncKeys(list), source: 'effective' };
        }
    }

    const computed = await coreKeysFromUserProfiles(username, userBearer);
    if (computed !== null) {
        return { keys: filterCoreSyncKeys(computed), source: 'profiles-roles' };
    }
    if (Array.isArray(fallbackKeys) && fallbackKeys.length) {
        return { keys: filterCoreSyncKeys(fallbackKeys), source: 'role-fallback' };
    }

    return {
        keys: null,
        status: status || undefined,
        reason: status >= 500 ? 'effective-permissions-unavailable' : 'effective-permissions',
    };
};

const usernamesForRoleId = async (roleId, userBearer = '') => {
    const wanted = String(roleId || '');
    if (!wanted) return [];
    const response = await profileListForRoleScan(userBearer);
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return [];

    const names = new Set();
    for (const row of asList(response?.data)) {
        const profile = await loadProfileRow(row, userBearer);
        if (!profileIncludesRole(profile, wanted)) continue;
        for (const name of await usernamesOnProfile(profile, userBearer)) names.add(name);
    }
    return [...names];
};

const permissionRowId = (row) => String(idOf(row) || row?.permissionId || '').trim();

const coreKeysFromPermissionIds = async (permissionIds, userBearer = '') => {
    const wanted = new Set((permissionIds || []).map(permissionRowId).filter(Boolean));
    const keys = new Set();
    for (const pid of wanted) {
        const perm = await cybersioRecord(
            `/v2/api/permissions/${encodeURIComponent(pid)}`,
            userBearer,
        );
        if (perm) {
            for (const key of coreKeysFromIamPermissions([perm])) keys.add(key);
        }
    }
    let resolved = filterCoreSyncKeys([...keys]);
    if (resolved.length) return resolved;

    // IAM GET by id can 403 for delegated JWT — scan the tbpam permission list once.
    const found = new Set();
    for (const search of ['administer', '']) {
        for (let page = 0; page < 6; page += 1) {
            const params = new URLSearchParams({
                page: String(page),
                limit: '500',
                product: 'tbpam',
                productCode: 'tbpam',
            });
            if (search) params.set('search', search);
            const response = await iamV2Get(`/v2/api/permissions?${params}`, userBearer);
            const status = response?.status ?? 0;
            if (status < 200 || status >= 300) break;
            const items = asList(response?.data);
            for (const row of items) {
                if (!wanted.has(permissionRowId(row))) continue;
                for (const key of coreKeysFromIamPermissions([row])) found.add(key);
            }
            if ([...found].length) return filterCoreSyncKeys([...found]);
            if (items.length < 500) break;
        }
    }
    return filterCoreSyncKeys([...found]);
};

const coreKeysForRoleId = async (roleId, userBearer = '') => {
    const record = await cybersioRecord(`/v2/api/roles/${encodeURIComponent(roleId)}`, userBearer);
    if (!record) return [];
    const embedded = listField(record, ['permissions']);
    if (embedded.length) return coreKeysFromIamPermissions(embedded);
    const ids = listField(record, ['permissionIds']).map(idOf).filter(Boolean);
    if (ids.length) return coreKeysFromPermissionIds(ids, userBearer);
    return [];
};

/**
 * After IAM role/profile assignment, PATCH the same user's core systemPermissions.
 */
export const syncIamUsersToCore = async ({
    usernames = [],
    userIds = [],
    roleId,
    permissionIds: rolePermissionIds,
    keys,
    userBearer = '',
    mapFromRole = false,
} = {}) => {
    if (!isGuacamoleRbacSyncEnabled()) {
        return { ok: true, skipped: true, reason: 'disabled', count: 0, results: [] };
    }
    const names = new Set(
        (usernames || []).map((name) => String(name || '').trim()).filter(Boolean),
    );
    for (const id of userIds || []) {
        const name = await usernameFromUserId(id, userBearer);
        if (name) names.add(name);
    }

    let roleCoreKeys = [];
    if (roleId) {
        const hintIds = Array.isArray(rolePermissionIds) ? rolePermissionIds : [];
        if (hintIds.length) {
            roleCoreKeys = await coreKeysFromPermissionIds(hintIds, userBearer);
        }
        if (!roleCoreKeys.length) {
            roleCoreKeys = await coreKeysForRoleId(roleId, userBearer);
        }
        let roleUsers = await usernamesForRoleId(roleId, userBearer);
        if (!roleUsers.length) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            roleUsers = await usernamesForRoleId(roleId, userBearer);
        }
        for (const name of roleUsers) names.add(name);
    }

    const cores = getCoreUrls().map((core) => core.url);
    if (!names.size) {
        return {
            ok: true,
            skipped: true,
            count: 0,
            reason: roleId ? 'no-users-for-role' : 'no-users',
            roleId: roleId || undefined,
            roleCoreKeys,
            coreUrls: cores,
            results: [],
        };
    }

    // Omit `keys` unless the caller set it (e.g. PATCH /users/:id/permissions). Role/profile
    // saves must load each user's effective IAM permissions after the IAM change.
    const grantKeys = keys === undefined || keys === null ? undefined : filterCoreSyncKeys(keys);
    const results = [];
    for (const username of names) {
        invalidatePamEffectiveCache(username);
        const perUserFallback =
            grantKeys !== undefined
                ? undefined
                : roleCoreKeys.length
                  ? roleCoreKeys
                  : roleId
                    ? await coreKeysFromUserProfiles(username, userBearer)
                    : undefined;
        results.push({
            username,
            ...(await syncGuacamoleSystemPermissions(username, grantKeys, undefined, {
                userBearer,
                fallbackKeys: perUserFallback?.length ? perUserFallback : undefined,
                mapFromRole: Boolean(mapFromRole && roleId && grantKeys === undefined),
            })),
        });
    }
    return {
        ok: results.every((row) => row.ok || row.skipped),
        count: results.length,
        roleCoreKeys: roleId ? roleCoreKeys : undefined,
        coreUrls: cores,
        results,
    };
};

/** First open in a short window waits for the patch. Later requests do not. */
/**
 * After IAM proxy writes (roles/profiles/users), re-sync affected Guacamole users
 * from effective IAM permissions — covers user pages and any client not calling /core-permissions/sync.
 */
const roleSyncFromBody = async (roleId, body, bearer) => {
    const permissionIds = Array.isArray(body?.permissionIds)
        ? body.permissionIds.map(idOf).filter(Boolean)
        : [];
    const keys = Array.isArray(body?.keys) ? filterCoreSyncKeys(body.keys) : undefined;
    await syncIamUsersToCore({
        roleId,
        permissionIds,
        keys: keys?.length ? keys : undefined,
        userBearer: bearer,
        mapFromRole: permissionIds.length > 0 || Boolean(keys?.length),
    });
};

export const triggerCoreSyncAfterIamWrite = (
    method,
    remainderPath,
    body = {},
    userBearer = '',
    createdResourceId = '',
) => {
    const verb = String(method || '').toUpperCase();
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(verb)) return;

    const path = iamPathOnly(remainderPath);
    const bearer = bearerHeader(userBearer);
    const run = async () => {
        // shortcut: IAM read-after-write can lag; brief pause before effective-permissions
        await new Promise((resolve) => setTimeout(resolve, 300));

        if (path === '/roles' && verb === 'POST' && createdResourceId) {
            await roleSyncFromBody(createdResourceId, body, bearer);
            return;
        }

        const roleMatch = path.match(/^\/roles\/([^/]+)$/);
        if (roleMatch && verb !== 'POST') {
            await roleSyncFromBody(roleMatch[1], body, bearer);
            return;
        }

        const profileMatch = path.match(/^\/profiles\/([^/]+)$/);
        if (profileMatch || (path === '/profiles' && verb === 'POST')) {
            const userIds = Array.isArray(body?.userIds) ? body.userIds.map(idOf).filter(Boolean) : [];
            if (userIds.length) await syncIamUsersToCore({ userIds, userBearer: bearer });
            return;
        }

        const userMatch = path.match(/^\/users\/([^/]+)$/);
        if (userMatch) {
            const id = decodeURIComponent(userMatch[1]);
            if (IAM_UUID_RE.test(id)) {
                await syncIamUsersToCore({ userIds: [id], userBearer: bearer });
            } else {
                await syncIamUsersToCore({ usernames: [id], userBearer: bearer });
            }
        }
    };

    run().catch((error) => {
        console.warn('[core-sync] IAM write follow-up failed:', error?.message || error);
    });
};

export const syncCorePermissionsSoon = (username) => {
    if (!isGuacamoleRbacSyncEnabled()) {
        return Promise.resolve({ ok: true, skipped: true, reason: 'disabled' });
    }
    const name = String(username || '').trim();
    if (!shouldSyncUsername(name)) return Promise.resolve({ ok: false, skipped: true, reason: 'username' });
    const now = Date.now();
    const last = recent.get(name);
    if (last && now - last.at < 30000) return last.pending;
    const pending = syncGuacamoleSystemPermissions(name).catch((error) => ({
        ok: false,
        reason: error?.message || 'sync failed',
    }));
    recent.set(name, { at: now, pending });
    return pending;
};
