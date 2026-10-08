/**
 * Parses TBPAM Guacamole core base URLs from environment.
 *
 * Supports:
 *   TBPAM_CORE_URLS=http://core1:8080/tbPAM,http://core2:8080/tbPAM
 *   TBPAM_CORE_URLS=[{"id":"core1","url":"http://..."},{"id":"core2","url":"http://..."}]
 *
 * Falls back to TBPAM_BASE_URL as a single core when TBPAM_CORE_URLS is unset.
 */

const stripTrailingSlash = (url) => (url || '').replace(/\/+$/, '');

const parseCoreUrls = () => {
    const raw = process.env.TBPAM_CORE_URLS?.trim();
    const fallbackUrl = stripTrailingSlash(
        process.env.TBPAM_BASE_URL || 'https://192.168.0.184',
    );

    if (!raw) {
        return [{ id: 'core1', url: fallbackUrl }];
    }

    if (raw.startsWith('[')) {
        try {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed) || parsed.length === 0) {
                return [{ id: 'core1', url: fallbackUrl }];
            }
            return parsed.map((entry, index) => {
                if (typeof entry === 'string') {
                    return { id: `core${index + 1}`, url: stripTrailingSlash(entry) };
                }
                return {
                    id: entry.id || `core${index + 1}`,
                    url: stripTrailingSlash(entry.url),
                };
            }).filter((entry) => entry.url);
        } catch {
            return [{ id: 'core1', url: fallbackUrl }];
        }
    }

    return raw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((url, index) => ({ id: `core${index + 1}`, url: stripTrailingSlash(url) }));
};

const coreUrls = parseCoreUrls();

let roundRobinIndex = 0;

export const getCoreUrls = () => coreUrls;

export const getDefaultCoreUrl = () => coreUrls[0]?.url || '';

/**
 * Returns the next core for a new login (round-robin across configured cores).
 */
export const getNextCoreForLogin = () => {
    if (coreUrls.length === 0) {
        return { id: 'core1', url: getDefaultCoreUrl() };
    }
    const core = coreUrls[roundRobinIndex % coreUrls.length];
    roundRobinIndex += 1;
    return core;
};

/**
 * Ordered cores for login attempts: preferred core first, then the rest.
 */
export const getCoreLoginOrder = (preferredCore = null) => {
    if (!preferredCore) {
        const first = getNextCoreForLogin();
        const rest = coreUrls.filter((core) => core.url !== first.url);
        return [first, ...rest];
    }

    const match = coreUrls.find(
        (core) => core.id === preferredCore.id || core.url === preferredCore.url,
    );
    if (!match) {
        return [preferredCore, ...coreUrls];
    }

    const rest = coreUrls.filter((core) => core.url !== match.url);
    return [match, ...rest];
};

export const findCoreByUrl = (url) => {
    const normalized = stripTrailingSlash(url);
    return coreUrls.find((core) => core.url === normalized) || null;
};

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export const hostnameFromUrl = (url) => {
    try {
        return new URL(url).hostname;
    } catch {
        return '';
    }
};

/** IPv4 hosts from TBPAM_CORE_URLS / TBPAM_BASE_URL — PAM SSH source on targets. */
export const getCoreHostIps = () => {
    const ips = [];
    for (const core of getCoreUrls()) {
        const host = hostnameFromUrl(core.url);
        if (IPV4.test(host) && !ips.includes(host)) ips.push(host);
    }
    return ips;
};
