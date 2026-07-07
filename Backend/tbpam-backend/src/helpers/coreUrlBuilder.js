import {
    TBPAM_CORE_CLIENT_PATH,
    TBPAM_RECORDING_PATH,
} from '../constants/backend_api.js';

const stripTrailingSlash = (url) => (url || '').replace(/\/+$/, '');

const ensureLeadingSlash = (path) => {
    if (!path) return '';
    return path.startsWith('/') ? path : `/${path}`;
};

/**
 * Join a Guacamole core base URL (from DB) with a configured hash-route suffix.
 */
export const buildCoreClientUrl = (coreBaseUrl) => {
    if (!coreBaseUrl) return '';
    return `${stripTrailingSlash(coreBaseUrl)}${ensureLeadingSlash(TBPAM_CORE_CLIENT_PATH)}`;
};

/**
 * Build the recording settings URL from the same core base URL (from DB) + recording path.
 */
export const buildRecordingUrl = (coreBaseUrl) => {
    if (!coreBaseUrl) return '';
    return `${stripTrailingSlash(coreBaseUrl)}${ensureLeadingSlash(TBPAM_RECORDING_PATH)}`;
};
