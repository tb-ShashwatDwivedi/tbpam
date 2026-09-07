import {
    extractCybersioEmail,
    isPlaceholderEmail,
    resolveCanonicalEmail,
} from './emailSync.js';
import { cybersioInternalRequest, isCybersioPeerConfigured } from './cybersioInternalClient.js';

const extractErrorMessage = (errorOrBody) =>
    errorOrBody?.response?.data?.error?.message ||
    errorOrBody?.response?.data?.message ||
    errorOrBody?.data?.message ||
    errorOrBody?.message ||
    'Unknown error';

const splitName = (fullName, username) => {
    const trimmed = String(fullName || '').trim();
    if (!trimmed) {
        return { first_name: username, last_name: 'user' };
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) {
        return { first_name: parts[0], last_name: 'user' };
    }
    return { first_name: parts[0], last_name: parts.slice(1).join(' ') };
};

const toFail = (status, message) => ({
    ok: false,
    created: false,
    status: status || 502,
    message: message || 'CyberSIO sync failed',
});

export const provisionCybersioUserStrict = async ({
    username,
    password,
    email,
    fullName,
} = {}) => {
    if (!username || !password || !email) {
        return toFail(400, 'Username, password, and email are required to sync with CyberSIO');
    }
    if (isPlaceholderEmail(email, username)) {
        return toFail(400, 'A real email address is required to sync with CyberSIO');
    }

    const { first_name, last_name } = splitName(fullName, username);
    const body = {
        username,
        password,
        email,
        first_name,
        last_name,
        roles: ['cyb.user'],
        user_active_status: true,
        skipTbpamSync: true,
    };

    try {
        const response = await cybersioInternalRequest({
            method: 'POST',
            path: '/api/internal/tbpam/users',
            body,
        });
        if (response.status === 409) {
            return { ok: true, created: false };
        }
        if (response.status >= 200 && response.status < 300) {
            return { ok: true, created: true };
        }
        return toFail(response.status, extractErrorMessage(response));
    } catch (error) {
        return toFail(error.status || 503, extractErrorMessage(error));
    }
};

export const pushCybersioProfileStrict = async ({ username, password, email } = {}) => {
    if (!username) {
        return toFail(400, 'username is required');
    }
    if (!password && !email) {
        return { ok: true, created: false };
    }

    const body = { skipTbpamSync: true };
    if (password) body.password = password;
    if (email && !isPlaceholderEmail(email, username)) body.email = email;

    try {
        const path = `/api/internal/tbpam/users/${encodeURIComponent(username)}`;
        const response = await cybersioInternalRequest({ method: 'PUT', path, body });
        if (response.status >= 200 && response.status < 300) {
            return { ok: true, created: false };
        }
        if (response.status === 404 && password) {
            return provisionCybersioUserStrict({ username, password, email });
        }
        return toFail(response.status, extractErrorMessage(response));
    } catch (error) {
        return toFail(error.status || 503, extractErrorMessage(error));
    }
};

export const deleteCybersioUserStrict = async (username) => {
    if (!username) {
        return { ok: true };
    }
    try {
        const response = await cybersioInternalRequest({
            method: 'DELETE',
            path: `/api/internal/tbpam/users/${encodeURIComponent(username)}`,
            body: { skipTbpamSync: true },
        });
        if (response.status === 404 || (response.status >= 200 && response.status < 300)) {
            return { ok: true };
        }
        console.warn(`[CybersioSync] Compensate delete failed for "${username}": ${extractErrorMessage(response)}`);
        return { ok: false };
    } catch (error) {
        console.warn(`[CybersioSync] Compensate delete failed for "${username}": ${extractErrorMessage(error)}`);
        return { ok: false };
    }
};

export const cybersioGetUserByUsername = async (username) => {
    const response = await cybersioInternalRequest({
        method: 'GET',
        path: `/api/internal/tbpam/users/${encodeURIComponent(username)}`,
    });
    if (response.status === 404) {
        const err = new Error('not found');
        err.response = { status: 404, data: response.data };
        throw err;
    }
    if (response.status < 200 || response.status >= 300) {
        const err = new Error(extractErrorMessage(response));
        err.response = { status: response.status, data: response.data };
        throw err;
    }
    return response.data;
};

export const updateCybersioUserPassword = async (username, password) => {
    const result = await pushCybersioProfileStrict({ username, password });
    return { synced: result.ok };
};

export const updateCybersioUserEmail = async (username, email) => {
    const result = await pushCybersioProfileStrict({ username, email });
    return { synced: result.ok };
};

export const reconcileEmailsWithCybersio = async (
    username,
    guacamoleEmail,
    lookupResult = null,
) => {
    if (!username || !isCybersioPeerConfigured()) {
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
        return {
            canonicalEmail,
            cybersioEmail,
            synced: true,
        };
    } catch (error) {
        return {
            canonicalEmail: guacamoleEmail || '',
            cybersioEmail: '',
            synced: false,
        };
    }
};

/**
 * Login-time lookup only. Never registers (create-time HMAC handles that).
 */
export const syncUserWithCybersio = async (username, _password, email) => {
    if (!username || !isCybersioPeerConfigured()) {
        return { cybersioToken: null, cybersioUser: null, synced: false };
    }

    try {
        const lookupResult = await cybersioGetUserByUsername(username);
        const reconcile = await reconcileEmailsWithCybersio(username, email, lookupResult);
        return {
            cybersioToken: lookupResult?.token || null,
            cybersioUser: lookupResult?.user || null,
            synced: Boolean(lookupResult?.user || lookupResult),
            canonicalEmail: reconcile.canonicalEmail,
        };
    } catch (error) {
        return { cybersioToken: null, cybersioUser: null, synced: false };
    }
};

export { isCybersioPeerConfigured } from './cybersioInternalClient.js';
