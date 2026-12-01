import axios from 'axios';
import https from 'https';

const httpsAgent = new https.Agent({
    rejectUnauthorized: false,
    requestCert: false,
});

const cybersioBaseUrl = () => String(process.env.CYBERSIO_API_URL || '').trim().replace(/\/+$/, '');

const cybersioServiceKey = () => String(process.env.CYBERSIO_SERVICE_KEY || '').trim();

const cybersioServiceToken = () => String(process.env.CYBERSIO_SERVICE_TOKEN || '').trim();

export const isCybersioPeerConfigured = () => Boolean(cybersioBaseUrl());

export const isCybersioServiceKeyConfigured = () => Boolean(cybersioServiceKey());

export const cybersioInternalRequest = async ({ method, path, body }) => {
    const base = cybersioBaseUrl();
    if (!base) {
        const err = new Error('CYBERSIO_API_URL is not configured');
        err.status = 503;
        throw err;
    }

    const isGet = String(method).toUpperCase() === 'GET' || String(method).toUpperCase() === 'HEAD';
    return axios({
        method,
        url: `${base}${path}`,
        data: isGet ? undefined : body,
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        timeout: 30000,
        httpsAgent,
        validateStatus: () => true,
    });
};

/**
 * Call the CyberSIO v2 API (identity service).
 *
 * Authentication is service-to-service: the `x-auth-v2-service-key` header
 * carries CYBERSIO_SERVICE_KEY. A bearer token is only attached when
 * CYBERSIO_SERVICE_TOKEN is explicitly configured, for deployments where the
 * identity service still enforces access tokens.
 */
const IAM_JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/** JWT-shaped bearer only (Guacamole pam tokens are opaque hex). IAM validates claims. */
export const isCybersioIamJwt = (rawToken) => {
    const token = String(rawToken || '').trim().replace(/^Bearer\s+/i, '');
    return Boolean(token && IAM_JWT_RE.test(token));
};

const bearerFromIamJwt = (raw) => {
    const token = String(raw || '').trim();
    if (!token) return '';
    const bare = token.replace(/^Bearer\s+/i, '').trim();
    if (!isCybersioIamJwt(bare)) return '';
    return `Bearer ${bare}`;
};

const bearerFromCookieHeader = (req) => {
    const raw = req?.headers?.cookie;
    if (!raw || typeof raw !== 'string') return '';
    for (const part of raw.split(';')) {
        const eq = part.indexOf('=');
        if (eq === -1) continue;
        const name = part.slice(0, eq).trim().toLowerCase();
        // Do not use generic `access_token` — often the Guacamole session token.
        if (name !== 'cybersio_access_token') continue;
        try {
            const value = decodeURIComponent(part.slice(eq + 1).trim());
            const bearer = bearerFromIamJwt(value);
            if (bearer) return bearer;
        } catch {
            const bearer = bearerFromIamJwt(part.slice(eq + 1).trim());
            if (bearer) return bearer;
        }
    }
    return '';
};

/** JWT from the PAM UI (`Authorization`, `access_token` header, or IAM cookie). */
export const userBearerFromRequest = (req) => {
    const auth = req?.headers?.authorization || req?.headers?.Authorization;
    if (auth) {
        const bearer = bearerFromIamJwt(auth);
        if (bearer) return bearer;
    }
    const raw = req?.headers?.access_token;
    if (raw) {
        const bearer = bearerFromIamJwt(raw);
        if (bearer) return bearer;
    }
    return bearerFromCookieHeader(req);
};

export const cybersioV2Request = async ({
    method = 'GET',
    path,
    body,
    timeout = 30000,
    userBearer = '',
    /** When false, omit x-auth-v2-service-key (user JWT only). Use for delegated UI calls. */
    includeServiceKey = true,
    /** Pass through IAM session cookies (`cybersio_access_token`) like the browser. */
    cookieHeader = '',
} = {}) => {
    const base = cybersioBaseUrl();
    if (!base) {
        const err = new Error('CYBERSIO_API_URL is not configured');
        err.status = 503;
        throw err;
    }

    const isGet = String(method).toUpperCase() === 'GET' || String(method).toUpperCase() === 'HEAD';

    const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
    };

    const serviceKey = cybersioServiceKey();
    if (includeServiceKey && serviceKey) {
        headers['x-auth-v2-service-key'] = serviceKey;
    }

    const fromUser = String(userBearer || '')
        .trim()
        .replace(/^Bearer\s+/i, '');
    const bearerToken = fromUser || (includeServiceKey ? cybersioServiceToken() : '');
    if (bearerToken) {
        headers.Authorization = `Bearer ${bearerToken}`;
    }
    const cookie = String(cookieHeader || '').trim();
    if (cookie) {
        headers.Cookie = cookie;
    }

    return axios({
        method,
        url: `${base}${path}`,
        data: isGet ? undefined : body,
        headers,
        timeout,
        httpsAgent,
        validateStatus: () => true,
    });
};
