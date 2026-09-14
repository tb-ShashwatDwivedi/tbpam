const axios = require('axios');
const https = require('https');
const net = require('net');
const logger = require('./logger');

const proxyAgent = new https.Agent({
  rejectUnauthorized: false
});

const SERVICE_TARGET_CACHE_TTL_MS =
  parseInt(process.env.SERVICE_TARGET_CACHE_TTL_MS, 10) || 10000;

const SERVICE_HEALTH_TIMEOUT_MS =
  parseInt(process.env.SERVICE_HEALTH_TIMEOUT_MS, 10) || 5000;

const SERVICE_CONNECT_TIMEOUT_MS =
  parseInt(process.env.SERVICE_CONNECT_TIMEOUT_MS, 10) || 3000;

const SERVICE_FAILED_TARGET_COOLDOWN_MS =
  parseInt(process.env.SERVICE_FAILED_TARGET_COOLDOWN_MS, 10) || 30000;

const HEALTHY_TARGET_CACHE = new Map();
const FAILED_TARGETS = new Map();

const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN'
]);

const parseServiceTargets = (rawValue, fallbackValue) => {
  if (!rawValue && !fallbackValue) return [];

  let value = String(rawValue || fallbackValue || '').trim();

  if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
    value = value.slice(1, -1).trim();
  }

  if (!value) return [];

  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch (error) {
      logger.warn('Failed to parse service target JSON array', {
        value,
        error: error.message
      });
    }
  }

  if (value.includes(',')) {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [value];
};

const stripTargetSuffix = (target, suffixToStrip) => {
  let normalized = target.trim().replace(/\/+$/, '');

  if (suffixToStrip && normalized.endsWith(suffixToStrip)) {
    normalized = normalized.slice(0, normalized.length - suffixToStrip.length);
  }

  return normalized;
};

const getFailedTargetKey = (serviceName, target) => `${serviceName}:${target}`;

const isTargetInCooldown = (serviceName, target) => {
  const failedAt = FAILED_TARGETS.get(getFailedTargetKey(serviceName, target));
  if (!failedAt) return false;

  if (Date.now() - failedAt > SERVICE_FAILED_TARGET_COOLDOWN_MS) {
    FAILED_TARGETS.delete(getFailedTargetKey(serviceName, target));
    return false;
  }

  return true;
};

const markServiceTargetFailed = (serviceName, target) => {
  if (!serviceName || !target) return;

  FAILED_TARGETS.set(getFailedTargetKey(serviceName, target), Date.now());

  const cachedTarget = HEALTHY_TARGET_CACHE.get(serviceName);
  if (cachedTarget && cachedTarget.target === target) {
    HEALTHY_TARGET_CACHE.delete(serviceName);
  }
};

const invalidateHealthyServiceTarget = (serviceName) => {
  if (!serviceName) {
    HEALTHY_TARGET_CACHE.clear();
    FAILED_TARGETS.clear();
    return;
  }

  HEALTHY_TARGET_CACHE.delete(serviceName);

  for (const key of FAILED_TARGETS.keys()) {
    if (key.startsWith(`${serviceName}:`)) {
      FAILED_TARGETS.delete(key);
    }
  }
};

const isTcpReachable = (targetUrl, timeoutMs = SERVICE_CONNECT_TIMEOUT_MS) =>
  new Promise((resolve) => {
    let parsed;

    try {
      parsed = new URL(targetUrl);
    } catch (error) {
      resolve(false);
      return;
    }

    const port = parseInt(parsed.port, 10) || (parsed.protocol === 'https:' ? 443 : 80);
    const socket = new net.Socket();
    let settled = false;

    const finish = (reachable) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(reachable);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, parsed.hostname);
  });

const isConnectionError = (error) => {
  if (!error) return false;

  const code = error.code || error.cause?.code;
  if (code && CONNECTION_ERROR_CODES.has(code)) {
    return true;
  }

  const message = String(error.message || '').toLowerCase();
  return (
    message.includes('connect econnrefused') ||
    message.includes('connect etimedout') ||
    message.includes('socket hang up') ||
    message.includes('network error') ||
    message.includes('timeout')
  );
};

const checkTargetHealth = async (candidate, healthPath) => {
  const reachable = await isTcpReachable(candidate.original);
  if (!reachable) {
    return false;
  }

  const healthUrl = `${candidate.original.replace(/\/+$/, '')}${healthPath}`;
  const requestOptions = {
    timeout: SERVICE_HEALTH_TIMEOUT_MS
  };

  if (candidate.original.startsWith('https://')) {
    requestOptions.httpsAgent = proxyAgent;
  }

  const response = await axios.get(healthUrl, requestOptions);
  return response.status >= 200 && response.status < 300;
};

const getHealthyServiceTarget = async (options = {}) => {
  const {
    serviceName = 'service',
    envVarName,
    fallbackTarget,
    healthPath = '/health',
    targetSuffixToStrip,
    skipCache = false
  } = options;

  const now = Date.now();
  const cachedTarget = HEALTHY_TARGET_CACHE.get(serviceName);

  if (
    !skipCache &&
    cachedTarget &&
    now - cachedTarget.checkedAt < SERVICE_TARGET_CACHE_TTL_MS &&
    !isTargetInCooldown(serviceName, cachedTarget.target)
  ) {
    return cachedTarget.target;
  }

  const candidates = parseServiceTargets(
    envVarName ? process.env[envVarName] : null,
    fallbackTarget
  ).map((target) => ({
    original: target,
    proxyTarget: stripTargetSuffix(target, targetSuffixToStrip)
  }));

  for (const candidate of candidates) {
    if (isTargetInCooldown(serviceName, candidate.proxyTarget)) {
      continue;
    }

    const healthUrl = `${candidate.original.replace(/\/+$/, '')}${healthPath}`;

    try {
      const healthy = await checkTargetHealth(candidate, healthPath);

      if (healthy) {
        HEALTHY_TARGET_CACHE.set(serviceName, {
          target: candidate.proxyTarget,
          checkedAt: Date.now()
        });

        logger.info('Healthy service discovered', {
          service: serviceName,
          target: candidate.proxyTarget
        });

        return candidate.proxyTarget;
      }
    } catch (error) {
      logger.warn('Service target health check failed', {
        service: serviceName,
        target: candidate.original,
        healthUrl,
        error: error.message,
        code: error.code
      });

      markServiceTargetFailed(serviceName, candidate.proxyTarget);
    }
  }

  HEALTHY_TARGET_CACHE.delete(serviceName);
  return null;
};

const resetHealthyServiceTargetCache = () => {
  HEALTHY_TARGET_CACHE.clear();
  FAILED_TARGETS.clear();
};

module.exports = {
  parseServiceTargets,
  stripTargetSuffix,
  getHealthyServiceTarget,
  invalidateHealthyServiceTarget,
  markServiceTargetFailed,
  isConnectionError,
  resetHealthyServiceTargetCache
};
