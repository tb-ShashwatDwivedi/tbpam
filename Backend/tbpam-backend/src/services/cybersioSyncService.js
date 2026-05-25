import axios from 'axios';
import https from 'https';
import { query } from '../config/db.js';

const CYBERSIO_BASE_URL = process.env.CYBERSIO_API_URL || 'https://localhost:5002';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const baseOptions = {
    httpsAgent,
    headers: { 'Content-Type': 'application/json' }
};

/**
 * Attempt to authenticate a user against the Cybersio API.
 * Returns the cybersio token on success.
 */
const cybersioLoginApi = async (username, password) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/login`;
    const response = await axios.post(url, { username, password }, { ...baseOptions, timeout: 15000 });
    return response.data;
};

/**
 * Derive the tenant_hint for a TBPAM username by looking it up in the
 * sidecar map. Returns the tenant UUID, or the literal 'default' on miss /
 * error — the gateway's /api/auth/register endpoint accepts either form.
 *
 * This is DB-backed but safe to call on cold register; any failure is
 * swallowed into a 'default' fallback so login-sync never blocks on it.
 */
export const deriveTenantHint = async (username) => {
    if (!username) return 'default';
    try {
        const res = await query(
            `SELECT ttum.tenant_id
             FROM tbpam_tenant_user_map ttum
             JOIN guacamole_entity ge ON ge.entity_id = ttum.entity_id
             WHERE ge.name = $1 AND ge.type = 'USER'
             LIMIT 1`,
            [username]
        );
        if (res.rowCount > 0 && res.rows[0].tenant_id) {
            return res.rows[0].tenant_id;
        }
    } catch (err) {
        console.warn(`[CybersioSync] tenant_hint lookup failed for "${username}": ${err.message}`);
    }
    return 'default';
};

/**
 * Create a new user in Cybersio via the register API.
 * Uses username@tbpam.local as a placeholder email for users sourced from tbpam.
 * NOTE: bcrypt hashing at BCRYPT_ROUNDS=12 takes ~11s — use a generous timeout.
 * The register response already includes a JWT token, so no separate login call is needed.
 *
 * @param {string} username
 * @param {string} password
 * @param {string} [tenantHint] — tenant UUID or code; defaults to 'default'
 */
const cybersioRegisterApi = async (username, password, tenantHint) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/register`;
    const payload = {
        username,
        email: `${username}@tbpam.local`,
        password,
        first_name: username,
        last_name: '',
        user_active_status: true,
        roles: ['user'],
        groups: [],
        tenant_hint: tenantHint || 'default'
    };
    const response = await axios.post(url, payload, { ...baseOptions, timeout: 30000 });
    return response.data;
};

const extractErrorMessage = (error) =>
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.message ||
    'Unknown error';

/**
 * Syncs a tbpam user with Cybersio on login.
 *
 * Flow:
 *   1. Try cybersio login → if success, return cybersio token
 *   2. If login fails with "Invalid username or password":
 *      a. Try register → if success, the user was new → login again
 *      b. If register fails with "Username/Email already exists" → user has different
 *         credentials in cybersio, log warning, continue without cybersio token
 *   3. All failures are non-fatal; tbpam/guacamole auth is the primary authority
 *
 * @returns {{ cybersioToken: string|null, cybersioUser: object|null, synced: boolean }}
 */
export const syncUserWithCybersio = async (username, password) => {
    if (!username || !password) {
        return { cybersioToken: null, cybersioUser: null, synced: false };
    }

    // Step 1: attempt cybersio login
    try {
        const loginResult = await cybersioLoginApi(username, password);
        console.log(`[CybersioSync] User "${username}" authenticated with Cybersio`);
        return {
            cybersioToken: loginResult?.token || null,
            cybersioUser: loginResult?.user || null,
            synced: true
        };
    } catch (loginError) {
        const loginErrMsg = extractErrorMessage(loginError);
        console.warn(`[CybersioSync] Cybersio login attempt for "${username}" failed: ${loginErrMsg}`);

        // Cybersio reports "Invalid username or password" for both user-not-found and wrong-password
        const isAuthError = loginErrMsg.toLowerCase().includes('invalid username or password') ||
            loginErrMsg.toLowerCase().includes('invalid') ||
            loginErrMsg.toLowerCase().includes('not found') ||
            loginError?.response?.status >= 400;

        if (!isAuthError) {
            // Network error or unexpected failure — skip sync
            return { cybersioToken: null, cybersioUser: null, synced: false };
        }
    }

    // Step 2: login failed — try to register (handles user-not-found case).
    // Derive the tenant_hint lazily so the happy (cached-login) path pays
    // no extra DB hop.
    const tenantHint = await deriveTenantHint(username);
    try {
        const registerResult = await cybersioRegisterApi(username, password, tenantHint);
        console.log(`[CybersioSync] User "${username}" created in Cybersio (tenant_hint=${tenantHint})`);

        // The register response already contains a token — use it directly
        return {
            cybersioToken: registerResult?.token || null,
            cybersioUser: registerResult?.user || null,
            synced: true
        };

    } catch (registerError) {
        const registerErrMsg = extractErrorMessage(registerError);

        const isAlreadyExists = registerErrMsg.toLowerCase().includes('already exists') ||
            registerErrMsg.toLowerCase().includes('duplicate');

        if (isAlreadyExists) {
            // User exists in cybersio but with different credentials (password mismatch)
            console.warn(`[CybersioSync] User "${username}" already exists in Cybersio with different credentials. Skipping cybersio token.`);
        } else {
            console.error(`[CybersioSync] Failed to create user "${username}" in Cybersio: ${registerErrMsg}`);
        }

        return { cybersioToken: null, cybersioUser: null, synced: false };
    }
};
