import { fetchConfig, invalidateConfigCache, loadHaConfigFromConfigFile } from "../config";
import {
    invalidateBackendUrl,
    resolveBackendUrl,
    resolvePamLunaUrl,
} from "./resolveHaUrl";

const loadMicrofrontendsConfig = async () => {
    const response = await fetch('/microfrontends.json', { cache: 'no-store' });
    if (!response.ok) {
        throw new Error('Failed to load microfrontends.json');
    }
    return response.json();
};

const isValidBackendUrl = (url) =>
    typeof url === 'string' && url.trim() !== '' && url !== 'undefined';

export const getBackendAPI = async (forceRefresh = false) => {
    if (!forceRefresh) {
        const cachedBackend = localStorage.getItem('BACKEND_URL');
        if (isValidBackendUrl(cachedBackend)) {
            return cachedBackend;
        }
        if (cachedBackend === 'undefined') {
            localStorage.removeItem('BACKEND_URL');
        }
    }

    if (forceRefresh) {
        invalidateBackendUrl();
        invalidateConfigCache();
    }

    try {
        await loadHaConfigFromConfigFile();
        const mf = await loadMicrofrontendsConfig();
        let backendUrl = mf?.BACKEND_URL || '';

        try {
            backendUrl = (await resolveBackendUrl(mf, { forceRefresh: true })) || backendUrl;
        } catch (_) {
            console.warn('[getBackendAPI] Backend health probe failed, using primary BACKEND_URL:', backendUrl);
        }

        let pamLunaUrl = mf?.TB_PAM_LUNA_URL || '';
        try {
            pamLunaUrl = (await resolvePamLunaUrl(mf)) || pamLunaUrl;
        } catch (_) {
            console.warn('[getBackendAPI] PAM Luna probe failed, using primary TB_PAM_LUNA_URL:', pamLunaUrl);
        }

        if (backendUrl) {
            localStorage.setItem('BACKEND_URL', backendUrl);
        }
        if (pamLunaUrl) {
            localStorage.setItem('PAM_LUNA_URL', pamLunaUrl);
        }

        if (backendUrl) {
            return backendUrl;
        }
    } catch (_) {
        // Fall back to encrypted config when microfrontends.json is unavailable.
    }

    const allConfig = await fetchConfig();
    const fallbackBackend = allConfig?.BACKEND_URL || '';
    if (fallbackBackend) {
        localStorage.setItem('BACKEND_URL', fallbackBackend);
    }
    if (allConfig?.TB_PAM_LUNA_URL) {
        localStorage.setItem('PAM_LUNA_URL', allConfig.TB_PAM_LUNA_URL);
    }

    return fallbackBackend;
};

export const getBackendAPIDemo = async (forceRefresh = false) => {
    return getBackendAPI(forceRefresh);
};
