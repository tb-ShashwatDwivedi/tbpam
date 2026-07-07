import axios from 'axios';
import https from 'https';
import { query } from '../config/db.js';
import { getCoreUrls } from '../config/coreUrls.js';
import { BACKEND_API } from '../constants/backend_api.js';

const guacamoleHttpsAgent = new https.Agent({
    rejectUnauthorized: false,
    requestCert: false,
});

/**
 * Persist which Guacamole core issued a session token.
 */
export const registerCoreToken = async (token, coreUrl, coreId = null) => {
    if (!token || !coreUrl) return;

    await query(
        `INSERT INTO tbpam_core_registry (session_id, core_url, core_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (session_id)
         DO UPDATE SET core_url = EXCLUDED.core_url, core_id = EXCLUDED.core_id`,
        [token, coreUrl, coreId],
        { isWrite: true },
    ).catch((error) => {
        console.warn('[registerCoreToken] Failed to persist core mapping:', error.message);
    });
};

/**
 * Remove a token mapping after logout or expiry cleanup.
 */
export const removeCoreToken = async (token) => {
    if (!token) return;

    await query(
        `DELETE FROM tbpam_core_registry WHERE session_id = $1`,
        [token],
        { isWrite: true },
    ).catch((error) => {
        console.warn('[removeCoreToken] Failed to remove core mapping:', error.message);
    });
};

/**
 * HEAD /api/session/ against a specific core to see if the token is valid there.
 */
export const probeCoreForToken = async (token, coreUrl) => {
    if (!token || !coreUrl) return false;

    try {
        const apiUrl = `${coreUrl}${BACKEND_API.SESSION_VALIDATE}`;
        const response = await axios.head(apiUrl, {
            headers: { 'Guacamole-Token': token },
            httpsAgent: guacamoleHttpsAgent,
            timeout: 10000,
            validateStatus: () => true,
        });
        return response.status === 204;
    } catch {
        return false;
    }
};

/**
 * Resolve which core owns a Guacamole auth token.
 * Checks the local registry first, then probes all configured cores.
 *
 * @returns {Promise<{ coreUrl: string, coreId: string|null }|null>}
 */
export const resolveCoreUrlByToken = async (token) => {
    if (!token) return null;

    const registryResult = await query(
        `SELECT core_url, core_id
         FROM tbpam_core_registry
         WHERE session_id = $1
         LIMIT 1`,
        [token],
    ).catch(() => null);

    const registryRow = registryResult?.rows?.[0];
    if (registryRow?.core_url) {
        const stillValid = await probeCoreForToken(token, registryRow.core_url);
        if (stillValid) {
            return {
                coreUrl: registryRow.core_url,
                coreId: registryRow.core_id || null,
            };
        }
        await removeCoreToken(token);
    }

    for (const core of getCoreUrls()) {
        const valid = await probeCoreForToken(token, core.url);
        if (valid) {
            await registerCoreToken(token, core.url, core.id);
            return { coreUrl: core.url, coreId: core.id || null };
        }
    }

    return null;
};

/**
 * List configured core URLs (for admin/diagnostic use).
 */
export const listConfiguredCores = () => getCoreUrls();
