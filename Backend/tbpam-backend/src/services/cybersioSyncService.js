import axios from 'axios';
import https from 'https';

const CYBERSIO_BASE_URL = process.env.CYBERSIO_API_URL || 'https://localhost:5002';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const baseOptions = {
    httpsAgent,
    headers: { 'Content-Type': 'application/json' }
};

const buildFallbackEmail = (username) => `${username}@tbpam.local`;

/**
 * Attempt to authenticate a user against the Cybersio API.
 * Returns the cybersio token on success.
 */
const cybersioLoginApi = async (username, password) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/login`;
    const payload = {
        email: buildFallbackEmail(username),
        username,
        password,
        useLdap: false
    };
    const response = await axios.post(url, payload, { ...baseOptions, timeout: 15000 });
    return response.data;
};

/**
 * Create a new user in Cybersio via the register API.
 * Uses username@tbpam.local as a placeholder email for users sourced from tbpam.
 * NOTE: bcrypt hashing at BCRYPT_ROUNDS=12 takes ~11s - use a generous timeout.
 */
const cybersioRegisterApi = async (username, password) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/register`;
    const payload = {
        username,
        email: buildFallbackEmail(username),
        password,
        first_name: username,
        last_name: '',
        roles: ['user']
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
 * Syncs a TBPAM-authenticated user with Cybersio.
 *
 * Flow:
 *   1. Try cybersio login → if success, return cybersio token
 *   2. If login fails with auth-style errors:
 *      a. Try register -> if success, the user was new -> login again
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

    // Step 2: login failed - try to register (handles user-not-found case)
    try {
        await cybersioRegisterApi(username, password);
        console.log(`[CybersioSync] User "${username}" created in Cybersio`);

        // Step 3: newly created user should authenticate via login as requested flow
        const loginResultAfterRegister = await cybersioLoginApi(username, password);
        return {
            cybersioToken: loginResultAfterRegister?.token || null,
            cybersioUser: loginResultAfterRegister?.user || null,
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
