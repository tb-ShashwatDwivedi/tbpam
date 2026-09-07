import axios from 'axios';
import https from 'https';

const httpsAgent = new https.Agent({
    rejectUnauthorized: false,
    requestCert: false,
});

const cybersioBaseUrl = () => String(process.env.CYBERSIO_API_URL || '').trim().replace(/\/+$/, '');

export const isCybersioPeerConfigured = () => Boolean(cybersioBaseUrl());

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
