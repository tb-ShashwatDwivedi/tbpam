import axios from 'axios';
import https from 'https';
import { getCoreUrls } from '../config/coreUrls.js';
import {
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
    const password = process.env.TBPAM_CORE_API_ADMIN_PASSWORD || 'guacadmin';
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
export const syncGuacamoleSystemPermissions = async (username, providedKeys) => {
    const name = String(username || '').trim();
    if (!shouldSyncUsername(name)) return { ok: false, skipped: true, reason: 'username' };

    const cores = getCoreUrls().filter((core) => core.url);
    if (!cores.length) return { ok: false, skipped: true, reason: 'core-url' };

    let keys = Array.isArray(providedKeys) ? providedKeys : undefined;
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

    const desired = guacamoleSystemGrants(keys);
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
                tried.push({ core: core.id, reason: 'user-not-on-core' });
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

    return { ok: false, reason: 'core', desired, tried };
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
