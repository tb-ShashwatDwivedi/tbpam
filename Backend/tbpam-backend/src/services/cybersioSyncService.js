import axios from 'axios';
import https from 'https';
import {
    buildFallbackEmail,
    extractCybersioEmail,
    isPlaceholderEmail,
    resolveCanonicalEmail,
} from './emailSync.js';

const CYBERSIO_BASE_URL = process.env.CYBERSIO_API_URL || 'https://localhost:5002';

const cybersioClient = axios.create({
    httpsAgent: new https.Agent({
        rejectUnauthorized: false,
        requestCert: false
    }),
    headers: { 'Content-Type': 'application/json' }
});

const authHeaders = (token) => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
});

/**
 * Fetch basic Cybersio user info by TBPAM username.
 * GET /api/auth/users/by-username/:username
 */
export const cybersioGetUserByUsername = async (username) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/users/by-username/${encodeURIComponent(username)}`;
    const response = await cybersioClient.get(url, { timeout: 15000 });
    return response.data;
};

/**
 * Create a new user in Cybersio via the register API.
 * Uses the tbPAM email when present; otherwise username@tbpam.local.
 * NOTE: bcrypt hashing at BCRYPT_ROUNDS=12 takes ~11s - use a generous timeout.
 */
const cybersioRegisterApi = async (username, password, email) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/register`;
    const payload = {
        username,
        email: email || buildFallbackEmail(username),
        password,
        first_name: username,
        last_name: '',
        roles: ["cyb.user"],
        user_active_status : true
    };
    const response = await cybersioClient.post(url, payload, { timeout: 30000 });
    return response.data;
};

/**
 * Fetch the default TBPAM catalog role id from Cybersio RBAC.
 * GET /api/v1/rbac/roles/tbpamadmin
 */
const cybersioGetDefaultRoleId = async (authToken) => {
    if (!authToken) {
        throw new Error('Authorization token is required');
    }
    const url = `${CYBERSIO_BASE_URL}/api/v1/rbac/roles/tbpamadmin`;
    const response = await cybersioClient.get(url, {
        timeout: 15000,
        headers: authHeaders(authToken),
    });
    const roleId = response.data?.data?.role?.id;
    if (roleId == null) {
        throw new Error('Default role id missing from Cybersio response');
    }
    return roleId;
};

/**
 * Map an external TBPAM user to a Cybersio catalog role.
 * POST /api/v1/rbac/catalog/external-user-role-mappings
 */
const cybersioMapExternalUserRole = async (username, roleId, authToken) => {
    if (!authToken) {
        throw new Error('Authorization token is required');
    }
    const url = `${CYBERSIO_BASE_URL}/api/v1/rbac/catalog/external-user-role-mappings`;
    const payload = { user_id: username, role_id: roleId };
    const response = await cybersioClient.post(url, payload, {
        timeout: 15000,
        headers: authHeaders(authToken),
    });
    return response.data;
};

/**
 * Assign the tbpamadmin catalog role to a newly created external user.
 * Non-fatal: logs warnings on failure without blocking TBPAM auth.
 */
const assignDefaultRoleToUser = async (username, authToken) => {
    if (!authToken) {
        console.warn(`[CybersioSync] Skipping default role assignment for "${username}": no auth token`);
        return;
    }
    try {
        const roleId = await cybersioGetDefaultRoleId(authToken);
        await cybersioMapExternalUserRole(username, roleId, authToken);
    } catch (error) {
        console.warn(
            `[CybersioSync] Failed to assign default role to "${username}": ${extractErrorMessage(error)}`
        );
    }
};

const extractErrorMessage = (error) =>
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.message ||
    'Unknown error';

const toSyncResult = (lookupResult, cybersioToken = null) => ({
    cybersioToken: cybersioToken || null,
    cybersioUser: lookupResult?.user || null,
    synced: Boolean(lookupResult?.user),
});

const isUserNotFoundError = (error) =>
    error?.response?.status === 404 ||
    extractErrorMessage(error).toLowerCase().includes('not found');

/**
 * Update a Cybersio user's password by TBPAM username.
 * PUT /api/auth/users/by-username/:username
 */
export const updateCybersioUserPassword = async (username, password) => {
    if (!username || !password) {
        return { synced: false };
    }

    try {
        const url = `${CYBERSIO_BASE_URL}/api/auth/users/by-username/${encodeURIComponent(username)}`;
        await cybersioClient.put(url, { password }, { timeout: 30000 });
        return { synced: true };
    } catch (error) {
        console.warn(
            `[CybersioSync] Failed to update password for "${username}": ${extractErrorMessage(error)}`
        );
        return { synced: false };
    }
};

export const updateCybersioUserEmail = async (username, email) => {
    if (!username || !email) {
        return { synced: false };
    }

    try {
        const url = `${CYBERSIO_BASE_URL}/api/auth/users/by-username/${encodeURIComponent(username)}`;
        await cybersioClient.put(url, { email }, { timeout: 30000 });
        return { synced: true };
    } catch (error) {
        console.warn(
            `[CybersioSync] Failed to update email for "${username}": ${extractErrorMessage(error)}`
        );
        return { synced: false };
    }
};

/**
 * Align emails between tbPAM (guacamole) and Cyber SIO.
 * Placeholder addresses (empty / username@tbpam.local) yield to a real address.
 */
export const reconcileEmailsWithCybersio = async (
    username,
    guacamoleEmail,
    lookupResult = null,
) => {
    if (!username) {
        return { canonicalEmail: guacamoleEmail || '', cybersioEmail: '', synced: false };
    }

    try {
        const resolvedLookup = lookupResult || await cybersioGetUserByUsername(username);
        const cybersioEmail = extractCybersioEmail(resolvedLookup);
        const canonicalEmail = resolveCanonicalEmail({
            username,
            guacamoleEmail,
            cybersioEmail,
        });

        if (
            canonicalEmail &&
            !isPlaceholderEmail(canonicalEmail, username) &&
            isPlaceholderEmail(cybersioEmail, username)
        ) {
            await updateCybersioUserEmail(username, canonicalEmail);
        }

        return {
            canonicalEmail,
            cybersioEmail,
            synced: true,
        };
    } catch (error) {
        if (!isUserNotFoundError(error)) {
            console.warn(
                `[CybersioSync] Email reconcile for "${username}" failed: ${extractErrorMessage(error)}`
            );
        }
        return {
            canonicalEmail: guacamoleEmail || '',
            cybersioEmail: '',
            synced: false,
        };
    }
};

/**
 * Syncs a TBPAM-authenticated user with Cybersio.
 *
 * Flow:
 *   1. GET user by username → if found, return basic Cybersio user info
 *   2. If user not found → register, then GET by username again
 *   3. If register reports duplicate → GET by username (user already exists)
 *   4. All failures are non-fatal; tbpam/guacamole auth is the primary authority
 *
 * @returns {{ cybersioToken: string|null, cybersioUser: object|null, synced: boolean, canonicalEmail?: string }}
 */
export const syncUserWithCybersio = async (username, password, email) => {
    if (!username || !password) {
        return { cybersioToken: null, cybersioUser: null, synced: false };
    }

    const registerEmail = email && !isPlaceholderEmail(email, username)
        ? email
        : buildFallbackEmail(username);

    // Step 1: look up existing Cybersio user by username
    try {
        const lookupResult = await cybersioGetUserByUsername(username);
        console.log(`[CybersioSync] User "${username}" found in Cybersio`);
        const reconcile = await reconcileEmailsWithCybersio(username, email, lookupResult);
        return {
            ...toSyncResult(lookupResult),
            canonicalEmail: reconcile.canonicalEmail,
        };
    } catch (lookupError) {
        if (!isUserNotFoundError(lookupError)) {
            const lookupErrMsg = extractErrorMessage(lookupError);
            console.warn(`[CybersioSync] Cybersio lookup for "${username}" failed: ${lookupErrMsg}`);
            return { cybersioToken: null, cybersioUser: null, synced: false };
        }
        console.log(`[CybersioSync] User "${username}" not found in Cybersio, attempting register`);
    }

    // Step 2: user not found — register, assign role with JWT, then look up again
    try {
        const registerResult = await cybersioRegisterApi(username, password, registerEmail);
        const authToken = registerResult?.token || null;

        await assignDefaultRoleToUser(username, authToken);

        const lookupAfterRegister = await cybersioGetUserByUsername(username);
        return {
            ...toSyncResult(lookupAfterRegister, authToken),
            canonicalEmail: registerEmail,
        };
    } catch (registerError) {
        const registerErrMsg = extractErrorMessage(registerError);

        const isAlreadyExists = registerErrMsg.toLowerCase().includes('already exists') ||
            registerErrMsg.toLowerCase().includes('duplicate');
        if (isAlreadyExists) {
            try {
                const lookupResult = await cybersioGetUserByUsername(username);
                console.log(`[CybersioSync] User "${username}" already exists in Cybersio; linked by username`);
                const reconcile = await reconcileEmailsWithCybersio(username, email, lookupResult);
                return {
                    ...toSyncResult(lookupResult),
                    canonicalEmail: reconcile.canonicalEmail,
                };
            } catch (lookupError) {
                console.warn(`[CybersioSync] User "${username}" exists in Cybersio but lookup failed: ${extractErrorMessage(lookupError)}`);
            }
        } else {
            console.error(`[CybersioSync] Failed to create user "${username}" in Cybersio: ${registerErrMsg}`);
        }

        return { cybersioToken: null, cybersioUser: null, synced: false };
    }
};
