(function (global) {
  var DEFAULT_HA_CONFIG = {
    PROBE_TIMEOUT_MS: 2500,
    BACKEND_CACHE_TTL_MS: 60000,
    MFE_CACHE_PREFIX: 'tb_ha_mfe_',
  };

  var haSettings = Object.assign({}, DEFAULT_HA_CONFIG);

  function toPositiveInt(value, fallback) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? Math.floor(n) : fallback;
  }

  function configure(settings) {
    if (!settings || typeof settings !== 'object') return haSettings;
    haSettings = {
      PROBE_TIMEOUT_MS: toPositiveInt(settings.PROBE_TIMEOUT_MS, DEFAULT_HA_CONFIG.PROBE_TIMEOUT_MS),
      BACKEND_CACHE_TTL_MS: toPositiveInt(settings.BACKEND_CACHE_TTL_MS, DEFAULT_HA_CONFIG.BACKEND_CACHE_TTL_MS),
      MFE_CACHE_PREFIX:
        typeof settings.MFE_CACHE_PREFIX === 'string' && settings.MFE_CACHE_PREFIX.trim()
          ? settings.MFE_CACHE_PREFIX.trim()
          : DEFAULT_HA_CONFIG.MFE_CACHE_PREFIX,
    };
    return haSettings;
  }

  function getProbeTimeoutMs(override) {
    if (override != null) return toPositiveInt(override, haSettings.PROBE_TIMEOUT_MS);
    return haSettings.PROBE_TIMEOUT_MS;
  }

  function normalizeUrlList(source, singularKey, pluralKey) {
    if (!source || typeof source !== 'object') return [];

    var plural = source[pluralKey];
    var singular = source[singularKey];

    if (Array.isArray(plural) && plural.length > 0) {
      return plural.map(String).map(function (u) { return u.trim(); }).filter(Boolean);
    }
    if (Array.isArray(singular) && singular.length > 0) {
      return singular.map(String).map(function (u) { return u.trim(); }).filter(Boolean);
    }
    if (typeof singular === 'string' && singular.trim()) {
      return [singular.trim()];
    }
    return [];
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    var probeTimeout = getProbeTimeoutMs(timeoutMs);
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, probeTimeout);
    return fetch(url, Object.assign({}, options || {}, { signal: controller.signal, cache: 'no-store' }))
      .finally(function () { clearTimeout(timer); });
  }

  function probeBundleUrl(url, timeoutMs) {
    return fetchWithTimeout(url, { method: 'HEAD' }, timeoutMs)
      .then(function (res) {
        if (res.ok) return true;
        return fetchWithTimeout(url, { method: 'GET' }, timeoutMs).then(function (getRes) {
          return getRes.ok;
        });
      })
      .catch(function () {
        return fetchWithTimeout(url, { method: 'GET' }, timeoutMs)
          .then(function (getRes) { return getRes.ok; })
          .catch(function () { return false; });
      });
  }

  function promiseAny(tasks) {
    if (typeof Promise.any === 'function') {
      return Promise.any(tasks);
    }

    return new Promise(function (resolve, reject) {
      var rejections = 0;
      tasks.forEach(function (task) {
        Promise.resolve(task).then(resolve).catch(function () {
          rejections += 1;
          if (rejections === tasks.length) {
            reject(new Error('No healthy endpoint'));
          }
        });
      });
    });
  }

  function pickFirstHealthyParallel(urls, probeFn, timeoutMs) {
    var probeTimeout = getProbeTimeoutMs(timeoutMs);
    if (!urls || !urls.length) {
      return Promise.reject(new Error('No URLs configured'));
    }

    if (urls.length === 1) {
      return probeFn(urls[0], probeTimeout).then(function (ok) {
        if (ok) return urls[0];
        throw new Error('No healthy endpoint');
      });
    }

    var tasks = urls.map(function (url) {
      return probeFn(url, probeTimeout).then(function (ok) {
        if (!ok) throw new Error('unhealthy');
        return url;
      });
    });

    return promiseAny(tasks);
  }

  function fallbackPrimaryUrl(urls, singularKey) {
    console.warn('[TbHaResolve] All probes failed for ' + singularKey + ', using primary URL:', urls[0]);
    return urls[0];
  }

  function resolveMfeUrl(mfeConfig, singularKey, options) {
    var pluralKey = singularKey.replace(/_URL$/, '_URLS');
    var urls = normalizeUrlList(mfeConfig, singularKey, pluralKey);
    if (!urls.length) return Promise.resolve('');

    if (urls.length === 1) {
      return Promise.resolve(urls[0]);
    }

    var timeoutMs = getProbeTimeoutMs(options && options.timeoutMs);
    var cacheKey = haSettings.MFE_CACHE_PREFIX + singularKey;

    function storeAndReturn(chosen) {
      try { sessionStorage.setItem(cacheKey, chosen); } catch (_) { /* ignore */ }
      return chosen;
    }

    function pickWithFallback() {
      return pickFirstHealthyParallel(urls, probeBundleUrl, timeoutMs)
        .then(storeAndReturn)
        .catch(function () { return fallbackPrimaryUrl(urls, singularKey); });
    }

    try {
      var cached = sessionStorage.getItem(cacheKey);
      if (cached && urls.indexOf(cached) !== -1) {
        return probeBundleUrl(cached, timeoutMs).then(function (stillHealthy) {
          if (stillHealthy) return cached;
          return pickWithFallback();
        });
      }
    } catch (_) { /* ignore */ }

    return pickWithFallback();
  }

  global.TbHaResolve = {
    configure: configure,
    getSettings: function () { return Object.assign({}, haSettings); },
    normalizeUrlList: normalizeUrlList,
    probeBundleUrl: probeBundleUrl,
    pickFirstHealthyParallel: pickFirstHealthyParallel,
    resolveMfeUrl: resolveMfeUrl,
  };
})(window);
