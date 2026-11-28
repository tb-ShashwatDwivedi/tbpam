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
/** JWT from the PAM UI (`Authorization` or `access_token` header). */
export const userBearerFromRequest = (req) => {
    const auth = req?.headers?.authorization || req?.headers?.Authorization;
    if (auth && /^Bearer\s+/i.test(String(auth))) return String(auth).trim();
    const raw = req?.headers?.access_token;
    if (raw) return `Bearer ${String(raw).trim()}`;
    return '';
};

export const cybersioV2Request = async ({
    method = 'GET',
    path,
    body,
    timeout = 30000,
    userBearer = '',
    /** When false, omit x-auth-v2-service-key (user JWT only). Use for delegated UI calls. */
    includeServiceKey = true,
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
    const bearerToken = fromUser || cybersioServiceToken();
    if (bearerToken) {
        headers.Authorization = `Bearer ${bearerToken}`;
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
