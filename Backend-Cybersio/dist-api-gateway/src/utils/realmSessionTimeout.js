const axios = require('axios');
const https = require('https');
const config = require('../config/config');
const logger = require('./logger');
const { getHealthyServiceTarget } = require('./healthyServiceTarget');
const {
  getSessionTimeoutConfig,
  DEFAULT_SESSION_SECONDS
} = require('./sessionTimeout');

const SSO_SUMMARY_CACHE_TTL_MS =
  parseInt(process.env.REALM_SESSION_TIMEOUT_CACHE_MS, 10) || 5 * 60 * 1000;

const SSO_SUMMARY_PATH = '/v1/tbiam/sessions/realm/settings/sso-summary';

let ssoSummaryCache = {
  realmsByName: null,
  fetchedAt: 0
};

const normalizeRealm = (realm) => String(realm || '').trim().toLowerCase();

const resolveRealmName = (userOrRealm) => {
  if (typeof userOrRealm === 'string') {
    const trimmed = userOrRealm.trim();
    return trimmed || null;
  }

  const realm = userOrRealm?.realm || userOrRealm?.keycloak_realm || null;
  if (realm) return String(realm).trim();

  const envRealm = process.env.IAM_REALM;
  return envRealm ? String(envRealm).trim() : null;
};

const getEnvFallbackSessionSeconds = () => {
  const cfg = getSessionTimeoutConfig();
  return cfg.configured ? cfg.seconds : DEFAULT_SESSION_SECONDS;
};

const fetchSsoSessionSettingsSummary = async (options = {}) => {
  const { forceRefresh = false } = options;
  const now = Date.now();
  if (
    !forceRefresh &&
    ssoSummaryCache.realmsByName &&
    now - ssoSummaryCache.fetchedAt < SSO_SUMMARY_CACHE_TTL_MS
  ) {
    return ssoSummaryCache.realmsByName;
  }

  const baseUrl = await getHealthyServiceTarget({
    serviceName: 'tbiam',
    envVarName: 'TBIAM_SERVICE_URL',
    fallbackTarget: config.services?.tbiam?.url || 'https://192.168.0.49:9001',
    healthPath: config.services?.tbiam?.healthEndpoint || '/health'
  });

  if (!baseUrl) {
    throw new Error('No healthy TBIAM target available for SSO session settings');
  }

  const requestOptions = {
    timeout: config.services?.tbiam?.timeout || 30000
  };

  if (baseUrl.startsWith('https://')) {
    requestOptions.httpsAgent = new https.Agent({ rejectUnauthorized: false });
  }

  const response = await axios.get(`${baseUrl}${SSO_SUMMARY_PATH}`, requestOptions);
  const realms = response?.data?.data?.realms || response?.data?.realms || [];
  const realmsByName = new Map();

  for (const entry of realms) {
    const name = normalizeRealm(entry?.realm);
    if (name) {
      realmsByName.set(name, entry);
    }
  }

  ssoSummaryCache = {
    realmsByName,
    fetchedAt: now
  };

  logger.info('Fetched SSO session settings summary', {
    realmCount: realmsByName.size,
    baseUrl
  });

  return realmsByName;
};

/**
 * Resolve session lifetime in seconds for a realm.
 * Uses ssoSessionMaxLifespanMinutes from TBIAM when available; otherwise SESSION_TIME_OUT.
 */
const getRealmSessionLifetimeSeconds = async (userOrRealm, options = {}) => {
  const { forceRefresh = false } = options;
  const realmName = resolveRealmName(userOrRealm);
  const fallbackSeconds = getEnvFallbackSessionSeconds();

  if (!realmName) {
    logger.debug('No realm resolved for session timeout; using SESSION_TIME_OUT fallback');
    return {
      realm: null,
      seconds: fallbackSeconds,
      minutes: Math.ceil(fallbackSeconds / 60),
      source: 'env'
    };
  }

  try {
    const realmsByName = await fetchSsoSessionSettingsSummary({ forceRefresh });
    const entry = realmsByName.get(normalizeRealm(realmName));
    const lifespanMinutes = Number(entry?.ssoSessionMaxLifespanMinutes);

    if (Number.isFinite(lifespanMinutes) && lifespanMinutes > 0) {
      const seconds = Math.round(lifespanMinutes * 60);
      logger.info('Mapped realm session timeout from TBIAM SSO summary', {
        realm: realmName,
        ssoSessionMaxLifespanMinutes: lifespanMinutes,
        seconds,
        forceRefresh
      });
      return {
        realm: realmName,
        seconds,
        minutes: lifespanMinutes,
        source: 'tbiam'
      };
    }

    logger.warn('Realm not found in SSO session summary; using SESSION_TIME_OUT fallback', {
      realm: realmName
    });
  } catch (error) {
    logger.warn('Failed to resolve realm session timeout from TBIAM; using SESSION_TIME_OUT fallback', {
      realm: realmName,
      error: error.message
    });
  }

  return {
    realm: realmName,
    seconds: fallbackSeconds,
    minutes: Math.ceil(fallbackSeconds / 60),
    source: 'env'
  };
};

const resetRealmSessionTimeoutCache = () => {
  ssoSummaryCache = {
    realmsByName: null,
    fetchedAt: 0
  };
};

module.exports = {
  resolveRealmName,
  getRealmSessionLifetimeSeconds,
  fetchSsoSessionSettingsSummary,
  resetRealmSessionTimeoutCache
};
