import {
    getBackendCacheTtlMs,
    getMfeCachePrefix,
    getProbeTimeoutMs,
} from './haConfig';

export { applyHaConfig, getHaConfig } from './haConfig';

export function normalizeUrlList(source, singularKey, pluralKey) {
    if (!source || typeof source !== 'object') return [];

    const plural = source[pluralKey];
    const singular = source[singularKey];

    if (Array.isArray(plural) && plural.length > 0) {
        return plural.map(String).map((u) => u.trim()).filter(Boolean);
    }
    if (Array.isArray(singular) && singular.length > 0) {
        return singular.map(String).map((u) => u.trim()).filter(Boolean);
    }
    if (typeof singular === 'string' && singular.trim()) {
        return [singular.trim()];
    }
    return [];
}

export async function fetchWithTimeout(url, options = {}, timeoutMs) {
    const probeTimeout = getProbeTimeoutMs(timeoutMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), probeTimeout);
    try {
        return await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
    } finally {
        clearTimeout(timer);
    }
}

export async function probeBundleUrl(url, timeoutMs) {
    const probeTimeout = getProbeTimeoutMs(timeoutMs);
    try {
        const headRes = await fetchWithTimeout(url, { method: 'HEAD' }, probeTimeout);
        if (headRes.ok) return true;
    } catch (_) { /* fall through to GET */ }

    try {
        const getRes = await fetchWithTimeout(url, { method: 'GET' }, probeTimeout);
        return getRes.ok;
    } catch (_) {
        return false;
    }
}

export async function probeBackendHealth(baseUrl, timeoutMs) {
    const normalized = String(baseUrl || '').replace(/\/$/, '');
    if (!normalized) return false;

    try {
        const res = await fetchWithTimeout(`${normalized}/health`, { method: 'GET' }, timeoutMs);
        return res.ok;
    } catch (_) {
        return false;
    }
}

function promiseAny(tasks) {
    if (typeof Promise.any === 'function') {
        return Promise.any(tasks);
    }

    return new Promise((resolve, reject) => {
        let rejections = 0;
        tasks.forEach((task) => {
            Promise.resolve(task).then(resolve).catch(() => {
                rejections += 1;
                if (rejections === tasks.length) {
                    reject(new Error('No healthy endpoint'));
                }
            });
        });
    });
}

export async function pickFirstHealthyParallel(urls, probeFn, timeoutMs) {
    const probeTimeout = getProbeTimeoutMs(timeoutMs);
    if (!urls?.length) {
        throw new Error('No URLs configured');
    }

    if (urls.length === 1) {
        const ok = await probeFn(urls[0], probeTimeout);
        if (ok) return urls[0];
        throw new Error('No healthy endpoint');
    }

    const tasks = urls.map((url) =>
        probeFn(url, probeTimeout).then((ok) => {
            if (!ok) throw new Error('unhealthy');
            return url;
        })
    );

    return promiseAny(tasks);
}

export async function resolveMfeBundleUrl(mfeConfig, singularKey, options = {}) {
    const pluralKey = singularKey.endsWith('_URL')
        ? singularKey.replace(/_URL$/, '_URLS')
        : `${singularKey}_URLS`;
    const urls = normalizeUrlList(mfeConfig, singularKey, pluralKey);
    if (!urls.length) return '';

    if (urls.length === 1) {
        return urls[0];
    }

    const timeoutMs = getProbeTimeoutMs(options.timeoutMs);
    const cacheKey = `${getMfeCachePrefix()}${singularKey}`;

    try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached && urls.includes(cached)) {
            const stillHealthy = await probeBundleUrl(cached, timeoutMs);
            if (stillHealthy) return cached;
        }
    } catch (_) { /* ignore storage errors */ }

    try {
        const chosen = await pickFirstHealthyParallel(urls, probeBundleUrl, timeoutMs);
        try {
            sessionStorage.setItem(cacheKey, chosen);
        } catch (_) { /* ignore storage errors */ }
        return chosen;
    } catch (_) {
        console.warn(`[resolveHaUrl] All probes failed for ${singularKey}, using primary URL:`, urls[0]);
        return urls[0];
    }
}

let backendResolvedAt = 0;
let resolvingBackend = null;

export async function resolveBackendUrl(mfeConfig, { forceRefresh = false, timeoutMs } = {}) {
    const urls = normalizeUrlList(mfeConfig, 'BACKEND_URL', 'BACKEND_URLS');
    if (!urls.length) return '';

    const probeTimeout = getProbeTimeoutMs(timeoutMs);
    const backendCacheTtl = getBackendCacheTtlMs();
    const now = Date.now();

    if (!forceRefresh) {
        try {
            const cached = localStorage.getItem('BACKEND_URL');
            if (cached && urls.includes(cached) && now - backendResolvedAt < backendCacheTtl) {
                return cached;
            }
        } catch (_) { /* ignore */ }
    }

    if (resolvingBackend) {
        return resolvingBackend;
    }

    resolvingBackend = (async () => {
        try {
            let chosen = urls[0];

            if (urls.length > 1) {
                try {
                    chosen = await pickFirstHealthyParallel(urls, probeBackendHealth, probeTimeout);
                } catch (_) {
                    console.warn('[resolveHaUrl] All backend health probes failed, using primary URL:', urls[0]);
                    chosen = urls[0];
                }
            }

            try {
                localStorage.setItem('BACKEND_URL', chosen);
            } catch (_) { /* ignore */ }

            backendResolvedAt = Date.now();
            return chosen;
        } finally {
            resolvingBackend = null;
        }
    })();

    return resolvingBackend;
}

export async function resolveSsoBackendUrlFromMfe(mfeConfig, options = {}) {
    const urls = normalizeUrlList(mfeConfig, 'SSO_BACKEND_URL', 'SSO_BACKEND_URLS');
    if (!urls.length) {
        return resolveBackendUrl(mfeConfig, options);
    }

    if (urls.length === 1) {
        return urls[0].replace(/\/$/, '');
    }

    try {
        const chosen = await pickFirstHealthyParallel(
            urls,
            probeBackendHealth,
            getProbeTimeoutMs(options.timeoutMs)
        );
        return chosen.replace(/\/$/, '');
    } catch (_) {
        console.warn('[resolveHaUrl] All SSO backend health probes failed, using primary URL:', urls[0]);
        return urls[0].replace(/\/$/, '');
    }
}

export async function resolvePamLunaUrl(mfeConfig, options = {}) {
    const urls = normalizeUrlList(mfeConfig, 'TB_PAM_LUNA_URL', 'TB_PAM_LUNA_URLS');
    if (!urls.length) return '';

    if (urls.length === 1) {
        return urls[0];
    }

    try {
        const chosen = await pickFirstHealthyParallel(
            urls,
            async (url, probeTimeout) => {
                try {
                    const res = await fetchWithTimeout(url, { method: 'GET' }, probeTimeout);
                    return res.ok || res.status < 500;
                } catch (_) {
                    return false;
                }
            },
            getProbeTimeoutMs(options.timeoutMs)
        );
        return chosen;
    } catch (_) {
        console.warn('[resolveHaUrl] All PAM Luna probes failed, using primary URL:', urls[0]);
        return urls[0];
    }
}

export function invalidateBackendUrl() {
    backendResolvedAt = 0;
    try {
        localStorage.removeItem('BACKEND_URL');
    } catch (_) { /* ignore */ }
}

export function isBackendConnectionError(error) {
    const code = error?.code;
    const status = error?.response?.status;

    return (
        code === 'ERR_NETWORK' ||
        code === 'ERR_CONNECTION_REFUSED' ||
        code === 'ERR_NAME_NOT_RESOLVED' ||
        code === 'ECONNABORTED' ||
        error?.name === 'AbortError' ||
        status === 0 ||
        status === 502 ||
        status === 503 ||
        status === 504
    );
}

export function replaceUrlOrigin(url, oldBase, newBase) {
    const normalizedOld = String(oldBase || '').replace(/\/$/, '');
    const normalizedNew = String(newBase || '').replace(/\/$/, '');
    if (!url || !normalizedOld || !normalizedNew) return url;
    if (url.startsWith(normalizedOld)) {
        return `${normalizedNew}${url.slice(normalizedOld.length)}`;
    }
    return url;
}
