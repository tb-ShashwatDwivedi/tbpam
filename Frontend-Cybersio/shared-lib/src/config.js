import CryptoJS from 'crypto-js';
import { applyHaConfig, getHaConfig } from './config/haConfig';
import {
    normalizeUrlList,
    resolveBackendUrl,
    resolvePamLunaUrl,
    resolveSsoBackendUrlFromMfe,
} from './config/resolveHaUrl';

// Read key and IV from environment variables
const encryptionKey = '1234567890123456'; // Fallback value if not set
const iv = '1234567890123456'; // Fallback value if not set

// Decrypt function
const decrypt = (ciphertext, key, iv) => {
    const bytes = CryptoJS.AES.decrypt(ciphertext, CryptoJS.enc.Utf8.parse(key), {
        iv: CryptoJS.enc.Utf8.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return bytes.toString(CryptoJS.enc.Utf8);
};

let config = null; // Cached configuration
let configPromise = null; // In-flight fetch (prevents concurrent load races)

export const invalidateConfigCache = () => {
    config = null;
    configPromise = null;
};

/** Parse encrypted `Configuration` from fetchConfig(); never throws. */
export const parseConfiguration = (configData, fallback = []) => {
    const raw = configData?.Configuration;
    if (raw === undefined || raw === null || raw === '') {
        return fallback;
    }
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return parsed ?? fallback;
    } catch (e) {
        console.error('Failed to parse Configuration:', e);
        return fallback;
    }
};

const decryptConfigPayload = (encryptedConfig) =>
    Object.keys(encryptedConfig).reduce((acc, key) => {
        const decrypted = decrypt(encryptedConfig[key], encryptionKey, iv);
        acc[key] = decrypted || encryptedConfig[key];
        return acc;
    }, {});

/** Load HA probe/cache timings from root-config `config.json` */
export const loadHaConfigFromConfigFile = async () => {
    const configResponse = await fetch('/config.json', { cache: 'no-store' });
    if (!configResponse.ok) {
        applyHaConfig(null);
        return getHaConfig();
    }
    const encryptedConfig = await configResponse.json();
    const resolvedConfig = decryptConfigPayload(encryptedConfig);
    return applyHaConfig(resolvedConfig);
};

const applyMicrofrontendHaConfig = async (baseConfig, mf) => {
    if (!baseConfig || typeof baseConfig !== 'object') return;
    if (!mf || typeof mf !== 'object') return;

    const backendCandidates = normalizeUrlList(mf, 'BACKEND_URL', 'BACKEND_URLS');
    const ssoCandidates = normalizeUrlList(mf, 'SSO_BACKEND_URL', 'SSO_BACKEND_URLS');
    const pamLunaCandidates = normalizeUrlList(mf, 'TB_PAM_LUNA_URL', 'TB_PAM_LUNA_URLS');

    if (backendCandidates.length) baseConfig.BACKEND_URLS = backendCandidates;
    if (ssoCandidates.length) baseConfig.SSO_BACKEND_URLS = ssoCandidates;
    if (pamLunaCandidates.length) baseConfig.TB_PAM_LUNA_URLS = pamLunaCandidates;

    // Set primary URLs immediately so API calls never see undefined while probing runs.
    if (mf.BACKEND_URL) baseConfig.BACKEND_URL = mf.BACKEND_URL;
    if (mf.SSO_BACKEND_URL) baseConfig.SSO_BACKEND_URL = mf.SSO_BACKEND_URL;
    if (mf.TB_PAM_LUNA_URL) baseConfig.TB_PAM_LUNA_URL = mf.TB_PAM_LUNA_URL;

    const backendUrl = await resolveBackendUrl(mf);
    if (backendUrl) baseConfig.BACKEND_URL = backendUrl;

    const ssoBackendUrl = await resolveSsoBackendUrlFromMfe(mf);
    if (ssoBackendUrl) baseConfig.SSO_BACKEND_URL = ssoBackendUrl;

    const pamLunaUrl = await resolvePamLunaUrl(mf);
    if (pamLunaUrl) baseConfig.TB_PAM_LUNA_URL = pamLunaUrl;

    if (mf.SSO_OAUTH_REDIRECT_URI) {
        baseConfig.SSO_OAUTH_REDIRECT_URI = mf.SSO_OAUTH_REDIRECT_URI;
    }
    if (mf.IAM_REDIRECT_URI) {
        baseConfig.IAM_REDIRECT_URI = mf.IAM_REDIRECT_URI;
    }
    if (mf.IAM_POST_LOGIN_REDIRECT) {
        baseConfig.IAM_POST_LOGIN_REDIRECT = mf.IAM_POST_LOGIN_REDIRECT;
    }
    if (mf.SSO_POST_LOGOUT_REDIRECT_URI) {
        baseConfig.SSO_POST_LOGOUT_REDIRECT_URI = mf.SSO_POST_LOGOUT_REDIRECT_URI;
    }
    if (mf.FRONTEND_URL) baseConfig.FRONTEND_URL = mf.FRONTEND_URL;
};

export const fetchConfig = async () => {
    if (config) {
        return config;
    }

    if (configPromise) {
        return configPromise;
    }

    configPromise = (async () => {
        const configResponse = await fetch('/config.json');

        if (!configResponse.ok) {
            throw new Error('Failed to load config');
        }

        const encryptedConfig = await configResponse.json();

        // Local object — must not use module-level `config` across await (invalidateConfigCache can null it).
        const resolvedConfig = decryptConfigPayload(encryptedConfig);
        applyHaConfig(resolvedConfig);

        try {
            const mfResponse = await fetch('/microfrontends.json', { cache: 'no-store' });
            if (mfResponse.ok) {
                const mf = await mfResponse.json();
                await applyMicrofrontendHaConfig(resolvedConfig, mf);
            }
        } catch (e) {
            console.error('Failed to load microfrontends.json:', e);
        }

        config = resolvedConfig;
        return resolvedConfig;
    })();

    try {
        return await configPromise;
    } finally {
        configPromise = null;
    }
};
