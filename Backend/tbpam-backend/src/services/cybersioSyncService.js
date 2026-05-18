import axios from 'axios';
import https from 'https';

const CYBERSIO_BASE_URL = process.env.CYBERSIO_API_URL || 'https://localhost:5002';

const cybersioClient = axios.create({
    httpsAgent: new https.Agent({
        rejectUnauthorized: false,
        requestCert: false
    }),
    headers: { 'Content-Type': 'application/json' }
});

const buildFallbackEmail = (username) => `${username}@tbpam.local`;

/**
 * Fetch basic Cybersio user info by TBPAM username.
 * GET /api/auth/users/by-username/:username
 */
const cybersioGetUserByUsername = async (username) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/users/by-username/${encodeURIComponent(username)}`;
    const response = await cybersioClient.get(url, { timeout: 15000 });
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
        roles: ["cyb.user"],
        user_active_status : true
    };
    const response = await cybersioClient.post(url, payload, { timeout: 30000 });
    console.log("-------------response--------------", response.data);
    return response.data;
};

const extractErrorMessage = (error) =>
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.message ||
    'Unknown error';

const toSyncResult = (lookupResult) => ({
    cybersioToken: null,
    cybersioUser: lookupResult?.user || null,
    synced: Boolean(lookupResult?.user)
});

const isUserNotFoundError = (error) =>
    error?.response?.status === 404 ||
    extractErrorMessage(error).toLowerCase().includes('not found');

/**
 * Syncs a TBPAM-authenticated user with Cybersio.
 *
 * Flow:
 *   1. GET user by username → if found, return basic Cybersio user info
 *   2. If user not found → register, then GET by username again
 *   3. If register reports duplicate → GET by username (user already exists)
 *   4. All failures are non-fatal; tbpam/guacamole auth is the primary authority
 *
 * @returns {{ cybersioToken: string|null, cybersioUser: object|null, synced: boolean }}
 */
export const syncUserWithCybersio = async (username, password) => {
    if (!username || !password) {
        return { cybersioToken: null, cybersioUser: null, synced: false };
    }

    // Step 1: look up existing Cybersio user by username
    try {
        const lookupResult = await cybersioGetUserByUsername(username);
        console.log(`[CybersioSync] User "${username}" found in Cybersio`);
        return toSyncResult(lookupResult);
    } catch (lookupError) {
        if (!isUserNotFoundError(lookupError)) {
            const lookupErrMsg = extractErrorMessage(lookupError);
            console.warn(`[CybersioSync] Cybersio lookup for "${username}" failed: ${lookupErrMsg}`);
            return { cybersioToken: null, cybersioUser: null, synced: false };
        }
        console.log(`[CybersioSync] User "${username}" not found in Cybersio, attempting register`);
    }

    // Step 2: user not found — register, then look up again
    try {
        await cybersioRegisterApi(username, password);
        console.log(`[CybersioSync] User "${username}" created in Cybersio`);

        const lookupAfterRegister = await cybersioGetUserByUsername(username);
        return toSyncResult(lookupAfterRegister);
    } catch (registerError) {
        console.log("-------------registerError--------------", registerError);
        const registerErrMsg = extractErrorMessage(registerError);

        const isAlreadyExists = registerErrMsg.toLowerCase().includes('already exists') ||
            registerErrMsg.toLowerCase().includes('duplicate');

        if (isAlreadyExists) {
            try {
                const lookupResult = await cybersioGetUserByUsername(username);
                console.log(`[CybersioSync] User "${username}" already exists in Cybersio; linked by username`);
                return toSyncResult(lookupResult);
            } catch (lookupError) {
                console.warn(`[CybersioSync] User "${username}" exists in Cybersio but lookup failed: ${extractErrorMessage(lookupError)}`);
            }
        } else {
            console.error(`[CybersioSync] Failed to create user "${username}" in Cybersio: ${registerErrMsg}`);
        }

        return { cybersioToken: null, cybersioUser: null, synced: false };
    }
};
