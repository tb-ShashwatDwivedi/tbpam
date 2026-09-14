/** Fallback HA timings when keys are missing from root-config `config.json` */
export const DEFAULT_HA_CONFIG = {
    PROBE_TIMEOUT_MS: 2500,
    BACKEND_CACHE_TTL_MS: 60_000,
    MFE_CACHE_PREFIX: 'tb_ha_mfe_',
};

let activeHaConfig = { ...DEFAULT_HA_CONFIG };

const toPositiveInt = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

/**
 * Apply HA timings from root-config `config.json` (decrypted app config).
 * Expected keys: PROBE_TIMEOUT_MS, BACKEND_CACHE_TTL_MS, MFE_CACHE_PREFIX
 */
export const applyHaConfig = (appConfig) => {
    if (!appConfig || typeof appConfig !== 'object') {
        activeHaConfig = { ...DEFAULT_HA_CONFIG };
        return activeHaConfig;
    }

    activeHaConfig = {
        PROBE_TIMEOUT_MS: toPositiveInt(
            appConfig.PROBE_TIMEOUT_MS,
            DEFAULT_HA_CONFIG.PROBE_TIMEOUT_MS,
        ),
        BACKEND_CACHE_TTL_MS: toPositiveInt(
            appConfig.BACKEND_CACHE_TTL_MS,
            DEFAULT_HA_CONFIG.BACKEND_CACHE_TTL_MS,
        ),
        MFE_CACHE_PREFIX:
            typeof appConfig.MFE_CACHE_PREFIX === 'string' && appConfig.MFE_CACHE_PREFIX.trim()
                ? appConfig.MFE_CACHE_PREFIX.trim()
                : DEFAULT_HA_CONFIG.MFE_CACHE_PREFIX,
    };

    return activeHaConfig;
};

export const getHaConfig = () => ({ ...activeHaConfig });

export const getProbeTimeoutMs = (override) => {
    if (override != null) return toPositiveInt(override, activeHaConfig.PROBE_TIMEOUT_MS);
    return activeHaConfig.PROBE_TIMEOUT_MS;
};

export const getBackendCacheTtlMs = () => activeHaConfig.BACKEND_CACHE_TTL_MS;

export const getMfeCachePrefix = () => activeHaConfig.MFE_CACHE_PREFIX;
