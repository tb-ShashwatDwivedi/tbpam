import axios from 'axios';
import https from 'https';
import { getCoreUrls } from '../config/coreUrls.js';
import { BACKEND_API } from '../constants/backend_api.js';
import {
    filterCoreSyncKeys,
    guacamoleSystemGrants,
    guacamoleSystemPatch,
    readSystemPermissions,
    shouldSyncUsername,
} from '../helpers/guacamoleRbac.js';
import { cybersioV2Request, isCybersioPeerConfigured } from './cybersioInternalClient.js';

const agent = new https.Agent({ rejectUnauthorized: false });
const recent = new Map();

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
export const syncGuacamoleSystemPermissions = async (username, providedKeys, token) => {
    const name = String(username || '').trim();
    if (!shouldSyncUsername(name)) return { ok: false, skipped: true, reason: 'username' };

    let keys = Array.isArray(providedKeys) ? filterCoreSyncKeys(providedKeys) : undefined;
    if (Array.isArray(providedKeys) && !keys.length) {
        return { ok: true, skipped: true, reason: 'no-core-keys' };
    }
    if (!keys && !isCybersioPeerConfigured()) return { ok: false, skipped: true, reason: 'cybersio' };
    if (!keys) try {
        const response = await cybersioV2Request({
            method: 'GET',
            path: `/v2/api/users/effective-permissions?username=${encodeURIComponent(name)}`,
        });
        const status = response?.status ?? 0;
        if (status < 200 || status >= 300) {
            return { ok: false, status, reason: 'effective-permissions' };
        }
        const body = response?.data;
        keys = body?.data?.effectivePermissions ?? body?.effectivePermissions;
    } catch (error) {
        return { ok: false, reason: error?.message || 'effective-permissions' };
    }
    if (!Array.isArray(keys)) return { ok: false, reason: 'effective-permissions' };

    keys = filterCoreSyncKeys(keys);
    if (!keys.length) return { ok: true, skipped: true, reason: 'no-core-keys' };

    const desired = guacamoleSystemGrants(keys);

    // Other users' /permissions must use guacadmin — a normal session token often 404s
    // (wrong core from token registry or missing ADMINISTER on the caller).
    const cores = getCoreUrls().filter((core) => core.url);
    if (!cores.length) return { ok: false, skipped: true, reason: 'core-url' };

    const path = `/api/session/data/postgresql/users/${encodeURIComponent(name)}/permissions`;
    const tried = [];

    for (const core of cores) {
        try {
            const token = await adminTokenFor(core.url);
            if (!token) {
                tried.push({ core: core.id, reason: 'admin-token' });
                continue;
            }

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
            if (!ops.length) return { ok: true, core: core.url, desired, ops };

            const patched = await axios.patch(`${core.url}${path}`, ops, {
                headers: { 'Guacamole-Token': token, 'Content-Type': 'application/json' },
                httpsAgent: agent,
                validateStatus: () => true,
                timeout: 20000,
            });
            const status = patched.status ?? 0;
            return {
                ok: status === 200 || status === 204,
                status,
                core: core.url,
                desired,
                ops,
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
    String(user?.username || user?.userName || user?.preferredUsername || user?.name || '').trim();

const listField = (row, keys) => {
    for (const key of keys) {
        if (Array.isArray(row?.[key])) return row[key];
    }
    return [];
};

const idOf = (item) => (typeof item === 'string' || typeof item === 'number' ? item : item?.id);

const cybersioRecord = async (path) => {
    const response = await cybersioV2Request({ method: 'GET', path });
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;
    const body = response?.data;
    return body?.data ?? body?.user ?? body?.profile ?? body;
};

const usernameFromUserId = async (id) => {
    const record = await cybersioRecord(`/v2/api/users/${encodeURIComponent(id)}`);
    return record ? usernameOf(record) : '';
};

const usernamesForRoleId = async (roleId) => {
    const wanted = String(roleId || '');
    if (!wanted) return [];
    const response = await cybersioV2Request({
        method: 'GET',
        path: '/v2/api/profiles?product=tbpam&page=0&limit=10000',
    });
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return [];

    const names = new Set();
    for (const profile of asList(response?.data)) {
        const roleIds = listField(profile, ['roleIds', 'roles']).map(idOf).filter(Boolean);
        if (!roleIds.some((id) => String(id) === wanted)) continue;
        for (const user of listField(profile, ['userIds', 'users'])) {
            const embedded = typeof user === 'object' ? usernameOf(user) : '';
            const name = embedded || (idOf(user) ? await usernameFromUserId(idOf(user)) : '');
            if (name) names.add(name);
        }
    }
    return [...names];
};

/**
 * After IAM role/profile assignment, PATCH the same user's core systemPermissions.
 */
export const syncIamUsersToCore = async ({ usernames = [], userIds = [], roleId, keys } = {}) => {
    const names = new Set(
        (usernames || []).map((name) => String(name || '').trim()).filter(Boolean),
    );
    for (const id of userIds || []) {
        const name = await usernameFromUserId(id);
        if (name) names.add(name);
    }
    if (roleId) {
        for (const name of await usernamesForRoleId(roleId)) names.add(name);
    }

    const grantKeys = Array.isArray(keys) ? keys : undefined;
    const results = [];
    for (const username of names) {
        results.push({ username, ...(await syncGuacamoleSystemPermissions(username, grantKeys)) });
    }
    return { ok: results.every((row) => row.ok || row.skipped), count: results.length, results };
};

/** First open in a short window waits for the patch. Later requests do not. */
export const syncCorePermissionsSoon = (username) => {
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
