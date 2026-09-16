const express = require('express');
const router = express.Router();

const logger = require('../utils/logger');
const { createProxyMiddleware } = require('http-proxy-middleware');
const https = require('https');

const licenseRoutes = require('./license');
const authRoutes = require('./auth');
const ldapRoutes = require('./ldap');
const iamRealmSettingsService = require('../services/iamRealmSettingsService');
const authIntegration = require('../services/authIntegration');
const thirdPartyRoutes = require('./thirdparty');
const auditLogsRoutes = require('./auditlogs');
const auditLogRoutes = require('./auditLog');
const assetsRoutes = require('./assets');
const profileRoutes = require('./profile');

const requestContext = require('../utils/requestContext');

const { licenseMiddleware } = require('../middleware/licenseMiddleware');
const { auditMiddleware } = require('../middleware/auditLogMiddleware');
const { verifyToken } = require('../middleware/verifyTokenMiddleware');
const { authMiddleware } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

const { getActiveLicenseByProduct } = require('../services/licenseService');
const { getProxyStats } = require('../middleware/proxy');

require('../config/loadEnv');

const proxyAgent = new https.Agent({
  rejectUnauthorized: false
});

const {
  parseServiceTargets,
  stripTargetSuffix,
  getHealthyServiceTarget,
  markServiceTargetFailed,
  isConnectionError
} = require('../utils/healthyServiceTarget');

const PROXY_FAILOVER_ATTEMPTS =
  parseInt(process.env.PROXY_FAILOVER_ATTEMPTS, 10) || 0;

const runProxyAttempt = (req, res, proxyOptions) =>
  new Promise((resolve) => {
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const proxy = createProxyMiddleware({
      ...proxyOptions,
      logLevel: 'silent',
      onProxyRes: (proxyRes, req, res) => {
        if (proxyOptions.onProxyRes) {
          proxyOptions.onProxyRes(proxyRes, req, res);
        }
        finish({ ok: true });
      },
      onError: (err, req, res) => {
        if (proxyOptions.onError) {
          proxyOptions.onError(err, req, res);
        }
        finish({
          ok: false,
          err,
          headersSent: res.headersSent,
          retryable: isConnectionError(err)
        });
      }
    });

    proxy(req, res, (err) => {
      if (err) {
        finish({
          ok: false,
          err,
          headersSent: res.headersSent,
          retryable: isConnectionError(err)
        });
      }
    });
  });

const createFailoverProxyMiddleware = ({
  serviceName,
  envVarName,
  fallbackTarget,
  routePrefix,
  healthPath = '/health',
  targetSuffixToStrip,
  extraOnProxyReq
}) => {
  const candidateCount = Math.max(
    parseServiceTargets(process.env[envVarName], fallbackTarget).length,
    1
  );
  const maxAttempts =
    PROXY_FAILOVER_ATTEMPTS > 0
      ? Math.min(PROXY_FAILOVER_ATTEMPTS, candidateCount)
      : candidateCount;

  return async (req, res) => {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const target = await getHealthyServiceTarget({
        serviceName,
        envVarName,
        fallbackTarget,
        healthPath,
        targetSuffixToStrip,
        skipCache: attempt > 0
      });

      if (!target) {
        if (!res.headersSent) {
          return res.status(503).json({
            error: 'Service unavailable',
            code: `${serviceName}_ALL_TARGETS_UNHEALTHY`,
            service: serviceName,
            message: `No healthy ${serviceName} target available`
          });
        }
        return;
      }

      req.dynamicProxyTarget = target;

      const proxyOptions = createProxyConfig({
        serviceName,
        envVarName,
        fallbackTarget,
        routePrefix,
        healthPath,
        targetSuffixToStrip,
        extraOnProxyReq,
        // Only TLS agent for https:// — https.Agent breaks plain http:// backends (e.g. TBPatch)
        activeTarget: target
      });

      const result = await runProxyAttempt(req, res, proxyOptions);

      if (result.ok) {
        return;
      }

      markServiceTargetFailed(serviceName, target);

      if (result.headersSent || !result.retryable) {
        if (!res.headersSent) {
          return res.status(502).json({
            error: 'Bad Gateway',
            code: 'PROXY_ERROR',
            service: serviceName,
            message: 'Service temporarily unavailable'
          });
        }
        return;
      }

      logger.warn('Proxy connection failed, trying next HA target', {
        service: serviceName,
        target,
        attempt: attempt + 1,
        maxAttempts,
        error: result.err?.message
      });
    }

    if (!res.headersSent) {
      return res.status(503).json({
        error: 'Service unavailable',
        code: `${serviceName}_ALL_TARGETS_UNHEALTHY`,
        service: serviceName,
        message: `No healthy ${serviceName} target available`
      });
    }
  };
};

/**
 * Get initial proxy target
 */
const getInitialProxyTarget = (
  envVarName,
  fallbackTarget,
  targetSuffixToStrip
) => {
  const firstTarget = parseServiceTargets(
    process.env[envVarName],
    fallbackTarget
  )[0];

  return firstTarget
    ? stripTargetSuffix(firstTarget, targetSuffixToStrip)
    : 'http://localhost';
};

/**
 * Shared proxy handlers
 */
const createProxyConfig = ({
  serviceName,
  envVarName,
  fallbackTarget,
  routePrefix,
  healthPath = '/health',
  targetSuffixToStrip,
  extraOnProxyReq,
  activeTarget
}) => {
  const resolvedTarget =
    activeTarget ||
    getInitialProxyTarget(envVarName, fallbackTarget, targetSuffixToStrip);
  const isHttpsTarget = String(resolvedTarget).startsWith('https://');

  return {
    target: resolvedTarget,

    router: (req) => req.dynamicProxyTarget,

    changeOrigin: true,

    secure: false,

    logLevel: 'silent',

    // https.Agent on an http:// target causes TLS handshake failures
    ...(isHttpsTarget ? { agent: proxyAgent } : {}),

    pathRewrite: {
      [`^${routePrefix}`]: routePrefix
    },

    onProxyReq: (proxyReq, req, res) => {
      if (extraOnProxyReq) {
        extraOnProxyReq(proxyReq, req, res);
      }

      logger.debug('Proxying request', {
        service: serviceName,
        url: req.originalUrl,
        method: req.method,
        target: req.dynamicProxyTarget
      });
    },

    onProxyRes: (proxyRes, req, res) => {
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }

      logger.debug('Proxied response', {
        service: serviceName,
        url: req.originalUrl,
        statusCode: proxyRes.statusCode
      });
    },

    onError: (err, req, res) => {
      logger.error('Proxy error', {
        service: serviceName,
        url: req.originalUrl,
        error: err.message,
        code: err.code
      });
    }
  };
};

/**
 * Generic proxy route registration
 */
const registerProxyRoute = ({
  route,
  serviceName,
  envVarName,
  fallbackTarget,
  productId,
  verifyAuth = false,
  enableAudit = false,
  auditServiceName,
  healthPath = '/health',
  targetSuffixToStrip,
  extraMiddleware = [],
  extraOnProxyReq
}) => {
  const middlewares = [];

  if (verifyAuth) {
    middlewares.push(verifyToken);
  }

  if (productId) {
    middlewares.push(
      licenseMiddleware(productId)
    );
  }

  if (enableAudit) {
    middlewares.push(
      auditMiddleware({
        serviceName: auditServiceName || serviceName
      })
    );
  }

  if (extraMiddleware.length) {
    middlewares.push(...extraMiddleware);
  }

  middlewares.push(
    createFailoverProxyMiddleware({
      serviceName,
      envVarName,
      fallbackTarget,
      routePrefix: route,
      healthPath,
      targetSuffixToStrip,
      extraOnProxyReq
    })
  );

  router.use(route, ...middlewares);
};

/**
 * Base routes
 */
router.use(
  '/api/auth',
  auditMiddleware({ serviceName: 'authentication' }),
  authRoutes
);

router.use(
  '/api/v1/ldap',
  auditMiddleware({ serviceName: 'ldap' }),
  ldapRoutes
);

/**
 * Public IAM realm list (sort order only — no clientId/clientSecret).
 */
router.get(
  '/api/v1/iam-realm-settings/realms',
  asyncHandler(async (req, res) => {
    const result = await iamRealmSettingsService.listPublicRealmSettings();
    res.json(result);
  })
);

/**
 * TB IAM SSO realm list — must be registered BEFORE the `/api/v1` TBVA proxy,
 * otherwise `/api/v1/sso/tbiam/realms` is forwarded to TBVA and returns 404.
 */
router.get(
  '/api/v1/sso/tbiam/realms',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.listKeycloakRealmsForSelection();
    res.json(result);
  })
);

router.get(
  '/api/v1/sso/tbiam/logout-url',
  asyncHandler(async (req, res) => {
    const payload = await authIntegration.getKeycloakLogoutRedirectUrl({
      postLogoutRedirectUri:
        req.query.post_logout_redirect_uri || req.query.postLogoutRedirectUri,
      idTokenHint: req.query.id_token_hint || req.query.idTokenHint,
      realm: req.query.realm
    });
    res.json(payload);
  })
);

router.use(
  '/api/auditlogs',
  authMiddleware,
  auditMiddleware({
    serviceName: 'cybersio-audit-logs'
  }),
  auditLogsRoutes
);

router.use('/api/auditlog', auditLogRoutes);

router.use(
  '/api/assets',
  authMiddleware,
  auditMiddleware({
    serviceName: 'cybersio-assets'
  }),
  assetsRoutes
);

router.use(
  '/api/v1/license',
  authMiddleware,
  auditMiddleware({ serviceName: 'cybersio-licensing' }),
  licenseRoutes
);

router.use(
  '/api/profile',
  authMiddleware,
  auditMiddleware({ serviceName: 'cybersio-profile' }),
  profileRoutes
);

router.use('/third-party', thirdPartyRoutes);

/**
 * TBPAM
 */
registerProxyRoute({
  route: '/v1/tbpam',
  serviceName: 'TBPAM',
  envVarName: 'TBPAM_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.81:9003',
  productId: process.env.TBPAM_PRODUCT_ID,
  healthPath: '/health',

  extraOnProxyReq: (proxyReq, req) => {
    const pamToken = req.headers['pam_token'];

    if (pamToken) {
      proxyReq.setHeader('pam_token', pamToken);

      requestContext.run(
        { pam_token: pamToken },
        () => {}
      );
    }
  }
});

/**
 * TBCONNECTOR
 */
registerProxyRoute({
  route: '/connect/api/v1',
  serviceName: 'TBCONNECTOR',
  envVarName: 'TBCONNECTOR_SERVICE_URL',
  enableAudit: true,
  auditServiceName: 'connector',
  fallbackTarget: 'https://192.168.0.188:8080',
  healthPath: '/health',
  targetSuffixToStrip: '/connect/api/v1'
});

registerProxyRoute({
  route: '/ai-soc',
  serviceName: 'AISOC',
  envVarName: 'AISOC_SERVICE_URL',
  enableAudit: true,
  auditServiceName: 'aisoc',
  fallbackTarget: 'https://192.168.0.20:3001',
  healthPath: '/ai-soc/health',
  targetSuffixToStrip: '/ai-soc'
});
registerProxyRoute({
  route: '/api/logforwarder',
  serviceName: 'LOG_FORWARDING',
  envVarName: 'LOG_FORWARDING_SERVICE_URL',
  enableAudit: true,
  auditServiceName: 'log-forwarding',
  fallbackTarget: 'https://192.168.0.62:8080',
  healthPath: '/health',
  targetSuffixToStrip: '/log-forwarding'
});

/**
 * RBAC
 */
// registerProxyRoute({
//   route: '/api/v1/rbac',
//   serviceName: 'RBAC',
//   envVarName: 'RBAC_SERVICE_URL',
//   authMiddleware,
//   auditMiddleware({
//     serviceName: 'cybersio-audit-logs'
//   })
//   fallbackTarget: 'https://192.168.0.178:9006',
//   healthPath: '/health',
//   targetSuffixToStrip: '/api/v1/rbac'
// });

registerProxyRoute({
  route: '/api/v1/rbac',
  serviceName: 'RBAC',
  envVarName: 'RBAC_SERVICE_URL',
  enableAudit: true,
  verifyAuth: true,
  auditServiceName: 'cybersio-rbac',
  fallbackTarget: 'https://192.168.0.178:9006',
  healthPath: '/health',
  targetSuffixToStrip: '/api/v1/rbac'
});

/**
 * TBVA
 */
registerProxyRoute({
  route: '/api/v1',
  serviceName: 'TBVA',
  envVarName: 'TBVA_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.33:3001/api/v1',
  productId: process.env.TBVA_PRODUCT_ID,
  healthPath: '/api/v1/health',
  targetSuffixToStrip: '/api/v1'
});

/**
 * TBSIEM
 */
registerProxyRoute({
  route: '/tbsiem',
  serviceName: 'TBSIEM',
  envVarName: 'TBSIEM_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.20:5001',
  productId: process.env.TBSIEM_PRODUCT_ID,
  verifyAuth: true,
  enableAudit: true,
  auditServiceName: 'tbSIEM',
  healthPath: '/health'
});

/**
 * TBIAM
 */
registerProxyRoute({
  route: '/v1/tbiam',
  serviceName: 'TBIAM',
  envVarName: 'TBIAM_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.34:9001',
  verifyAuth: true,
  productId: process.env.TBIAM_PRODUCT_ID,
  healthPath: '/health'
});

/**
 * SYSLOG
 */
registerProxyRoute({
  route: '/syslog',
  serviceName: 'SYSLOG',
  envVarName: 'SYSLOG_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.20:5204',
  productId: process.env.TBSYSLOG_PRODUCT_ID,
  verifyAuth: true,
  enableAudit: true,
  auditServiceName: 'tbsyslog',
  healthPath: '/health'
});

/**
 * TBSOAR
 */
registerProxyRoute({
  route: '/tbsoar',
  serviceName: 'TBSOAR',
  envVarName: 'TBSOAR_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.34:8001',
  productId: process.env.TBSOAR_PRODUCT_ID,
  healthPath: '/health'
});

/**
 * TBUEBA
 */
registerProxyRoute({
  route: '/tbueba',
  serviceName: 'TBUEBA',
  envVarName: 'TBUEBA_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.20:1443',
  productId: process.env.TBUEBA_PRODUCT_ID,
  healthPath: '/health'
});

/**
 * TBNAC
 */
registerProxyRoute({
  route: '/v1/tbnac',
  serviceName: 'TBNAC',
  envVarName: 'TBNAC_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.61:9005',
  productId: process.env.TBNAC_PRODUCT_ID,
  
  healthPath: '/'
});

/**
 * TBA — no product license check
 */
registerProxyRoute({
  route: '/auto',
  serviceName: 'TBA',
  envVarName: 'TBA_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.72:8443',
  healthPath: '/auto/health',
});
/**
 * CHATBOT
 */
registerProxyRoute({
  route: '/mcp',
  serviceName: 'TBCHATBOT',
  envVarName: 'TBCHATBOT_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.72:443',
  healthPath: '/mcp/agent/health',
  productId: process.env.ASTRA_AI_PRODUCT_ID,
});

/**
 * TBPATCH
 */
registerProxyRoute({
  route: '/v1/tbpatch',
  serviceName: 'TBPATCH',
  envVarName: 'TBPATCH_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.19:8084',
  productId: process.env.TBPATCH_PRODUCT_ID,
  healthPath: '/health'
});

// registerProxyRoute({
//   route: '/aisoc',
//   serviceName: 'AISOC',
//   envVarName: 'AISOC_SERVICE_URL',
//   fallbackTarget: 'https://192.168.0.19:8084',
//   productId: process.env.AISOC_PRODUCT_ID,
//   healthPath: '/health'
// });

/**
 * Gateway health
 */
router.get('/health', asyncHandler(async (req, res) => {
  const serviceStats = await getProxyStats();

  const healthData = {
    service:
      process.env.GATEWAY_NAME ||
      'cybersio-api-gateway',

    version:
      process.env.GATEWAY_VERSION || '1.0.0',

    status: 'OK',

    timestamp: new Date().toISOString(),

    uptime: process.uptime(),

    environment:
      process.env.NODE_ENV || 'development',

    checks: {
      memory: {
        used: Math.round(
          process.memoryUsage().heapUsed /
          1024 /
          1024
        ),

        total: Math.round(
          process.memoryUsage().heapTotal /
          1024 /
          1024
        ),

        unit: 'MB'
      },

      services: serviceStats.serviceStats
    }
  };

  const criticalServices = [
    'rbac',
    'tbsiem',
    'tbpam',
    'tbiam',
    'tbueba',
    'tbva'
  ];

  const unhealthyServices =
    criticalServices.filter(
      (service) =>
        !serviceStats.serviceStats.services?.[
          service
        ]?.healthy
    );

  if (unhealthyServices.length > 0) {
    healthData.status = 'DEGRADED';
    healthData.unhealthyServices =
      unhealthyServices;

    return res.status(503).json(healthData);
  }

  return res.status(200).json(healthData);
}));

/**
 * Clear cache
 */
router.post('/cache/clear', asyncHandler(async (req, res) => {
  const { service } = req.body;

  const {
    clearHealthCache
  } = require('../services/ServiceDiscovery');

  if (service) {
    clearHealthCache(service);

    logger.info('Health cache cleared', {
      service
    });
  } else {
    clearHealthCache();

    logger.info('All health caches cleared');
  }

  res.json({
    message: 'Cache cleared successfully',
    service: service || 'all'
  });
}));

/**
 * Circuit breaker status
 */
router.get('/circuit-breakers', asyncHandler(async (req, res) => {
  const {
    getCircuitBreakerStatus
  } = require('../services/ServiceDiscovery');

  res.json({
    circuitBreakers:
      getCircuitBreakerStatus(),

    timestamp: new Date().toISOString()
  });
}));

/**
 * Generic license endpoint creator
 */
const createLicenseEndpoint = (
  route,
  productEnvKey
) => {
  router.get(route, asyncHandler(async (req, res) => {
    const productId =
      process.env[productEnvKey];

    if (!productId) {
      const err = new Error(
        'productId is required'
      );

      err.status = 400;

      throw err;
    }

    const lic =
      await getActiveLicenseByProduct(
        productId
      );

    if (!lic) {
      const err = new Error(
        'No active license for product'
      );

      err.status = 402;

      throw err;
    }

    res.json({
      success: true,
      eps: lic.eps_value,
      license_key: lic.license_key,
      storage_GB: lic.storage_value,
      max_assets: lic.max_assets,
      metadata: lic.metadata,
      created_at: lic.created_at,
      updated_at: lic.updated_at,
      timestamp: new Date().toISOString()
    });
  }));
};

createLicenseEndpoint(
  '/getLicenseInfo',
  'TBSIEM_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicenseSyslogInfo',
  'TBSYSLOG_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicenseUebaInfo',
  'TBUEBA_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicenseSoarInfo',
  'TBSOAR_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicenseVaInfo',
  'TBVA_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicenseIamInfo',
  'TBIAM_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicenseNacInfo',
  'TBNAC_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicensePatchInfo',
  'TBPATCH_PRODUCT_ID'
);

createLicenseEndpoint(
  '/getLicensePamInfo',
  'TBPAM_PRODUCT_ID'
);

module.exports = router;
