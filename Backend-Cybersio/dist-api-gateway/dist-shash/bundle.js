/******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ({

/***/ 44:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

/* module decorator */ module = __webpack_require__.nmd(module);
// Load .env before any module that opens DB connections or runs migrations
const { envPath: loadedEnvPath } = __webpack_require__(7636);

const express = __webpack_require__(7252);
const cors = __webpack_require__(8577);
const helmet = __webpack_require__(2525);
const compression = __webpack_require__(7174);
const rateLimit = __webpack_require__(1763);
const morgan = __webpack_require__(2096);
const https = __webpack_require__(5692);
const http = __webpack_require__(8611);
const fs = __webpack_require__(9896);
const { initializeDatabase } = __webpack_require__(6308);
const { startUserCountUpdate } = __webpack_require__(5154);
const { getAgentRulesSpecificOrAbove } = __webpack_require__(6536);

const startLicenseCron=__webpack_require__(1347);

 setInterval(()=>{
    getAgentRulesSpecificOrAbove();
  }, parseInt(process.env.SIEM_NOTIFICATION_INTERVAL) || 60000);

//get agent rules 12 or above every 1 minute
const logger = __webpack_require__(7484);
const routes = __webpack_require__(8839);
const { createRouteProxies } = __webpack_require__(2217);
const { initializeServiceDiscovery } = __webpack_require__(1490);
const { 
  errorConverter, 
  errorHandler, 
  notFoundHandler,
  validationErrorHandler,
  rateLimitErrorHandler
} = __webpack_require__(6743);

const app = express();

// Initialize service discovery
initializeServiceDiscovery();
// startSiemNotifications()  // start the siem notifications

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for development
  crossOriginEmbedderPolicy: false
}));

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS ? 
  process.env.ALLOWED_ORIGINS.split(',') : 
  ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'];

// app.use(cors({
//   // origin: allowedOrigins,
//   origin: true,
//   credentials: true,
//   methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
//   allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
// }));

app.use(cors());
app.use('/health', (req, res) => {
  res.json({
    data: 'OK',
    success: true,
    message: 'Health check successful'
  });
});

// Rate limiting
const rateLimitWindowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000; // 15 minutes
const rateLimitMaxRequests = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 1000;

const limiter = rateLimit({
  windowMs: rateLimitWindowMs,
  max: rateLimitMaxRequests,
  message: {
    error: 'Too many requests from this IP',
    code: 'RATE_LIMIT_EXCEEDED',
    retryAfter: Math.ceil(rateLimitWindowMs / 1000)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn('Rate limit exceeded', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      url: req.originalUrl
    });
    
    res.status(429).json({
      error: 'Too many requests from this IP',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: Math.ceil(rateLimitWindowMs / 1000)
    });
  }
});
app.use(limiter);

// Body parsing: apply ONLY to local gateway routes that read req.body.
// Global express.json() consumes the request stream and breaks http-proxy-middleware
// (proxied POST/JSON to /tbsiem, /tbsoar, /syslog, etc. will hang upstream).
const jsonParser = express.json({ limit: '10mb' });
const urlencodedParser = express.urlencoded({ extended: true, limit: '100mb' });

const LOCAL_BODY_PARSER_PREFIXES = [
  '/api/auth',
  '/api/v1/ldap',
  '/api/auditlogs',
  '/api/assets',
  '/api/v1/license',
  '/third-party',
  '/cache'
];

app.use((req, res, next) => {
  const path = req.path || '';
  const needsParser = LOCAL_BODY_PARSER_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  if (!needsParser) {
    return next();
  }
  jsonParser(req, res, (err) => {
    if (err) return next(err);
    urlencodedParser(req, res, next);
  });
});

// app.use(compression());

// Request logging middleware
const nodeEnv = "production" || 0;
if (nodeEnv !== 'test') {
  app.use(morgan('combined', { 
    stream: { 
      write: message => logger.info(message.trim()) 
    } 
  }));
}

app.use('/health', (req, res) => {
  res.json({
    data: 'OK',
    success: true,
    message: 'Health check successful'
  });
}); 

// Add request ID to each request
app.use((req, res, next) => {
  req.id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
  res.setHeader('X-Request-ID', req.id);
  next();
});

app.get('/cybersio/version', (req, res) => {
  res.json({
    data: process.env.CYBERSIO_VERSION || '1.0.0',
    success: true,
    message: 'Cybersio version fetched successfully'
  });
});

// Gateway routes
app.use('', routes);

// Create and apply proxy routes
// const routeProxies = createRouteProxies();
// Object.entries(routeProxies).forEach(([route, proxy]) => {
//   app.use(route, proxy);
// });

// API documentation endpoint
app.get('/api/docs', (req, res) => {
  const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
  const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
  
  res.json({
    service: `${gatewayName} API Documentation`,
    version: gatewayVersion,
    description: 'API Gateway for Cybersio Microservices Architecture',
    timestamp: new Date().toISOString(),
    endpoints: {
      'GET /api/v1/health': 'Gateway health check',
      'GET /api/v1/stats': 'Gateway statistics',
      'GET /api/v1/health/:service': 'Individual service health check',
      'POST /api/v1/cache/clear': 'Clear service health cache',
      'GET /api/v1/circuit-breakers': 'Get circuit breaker status',
      'GET /api/v1/docs': 'This documentation'
    },
    services: {
      rbac: {
        name: 'rbac-service',
        url: process.env.RBAC_SERVICE_URL || 'https://192.168.0.19:8081'
      },
      tbsiem: {
        name: 'tbsiem-service', 
        url: process.env.TBSIEM_SERVICE_URL || 'https://192.168.1.88:5001'
      },
      tbpam: {
        name: 'tbpam-service',
        url: process.env.TBPAM_SERVICE_URL || 'http://192.168.0.81:9001'
      },
      syslog: {
        name: 'syslog-service',
        url: process.env.SYSLOG_SERVICE_URL || 'https://192.168.1.88:5104'
      },
      tbiam: {
        name: 'tbiam-service',
        url: process.env.TBIAM_SERVICE_URL || 'https://192.168.0.49:9001'
      },
      tbueba: {
        name: 'tbueba-service',
        url: process.env.TBUEBA_SERVICE_URL || 'https://192.168.0.34:443'
      },
      tbva: {
        name: 'tbva-service',
        url: process.env.TBVA_SERVICE_URL || 'https://localhost:8085'
      }
    }
  });
});

// Root endpoint
app.get('/', (req, res) => {
  const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
  const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
  
  res.json({
    service: gatewayName,
    version: gatewayVersion,
    description: 'API Gateway for Cybersio Microservices Architecture',
    status: 'running',
    timestamp: new Date().toISOString(),
    documentation: '/api/docs',
    health: '/api/v1/health'
  });
});

// Error handling middleware
app.use(validationErrorHandler);
app.use(rateLimitErrorHandler);
app.use(errorConverter);
app.use(errorHandler);

// 404 handler for undefined routes
app.use('*', notFoundHandler);

// Initialize and start server
async function startServer() {
  try {
    const port = process.env.PORT || 8080;
    const nodeEnv = "production" || 0;
    
    logger.info('🚀 Starting Cybersio API Gateway...');
    logger.info(`📊 Environment: ${nodeEnv}`);
    logger.info(`🔒 Security: Helmet enabled`);
    logger.info(`⚡ Rate limiting: ${rateLimitMaxRequests} requests per ${rateLimitWindowMs}ms`);
    logger.info(`🌐 CORS origins: ${allowedOrigins.join(', ')}`);
    
    // Log configured services
    logger.info('🔧 Configured services:');
    logger.info(`  - rbac: ${process.env.RBAC_SERVICE_URL || 'http://localhost:8081'}`);
    logger.info(`  - tbsiem: ${process.env.TBSIEM_SERVICE_URL || 'https://192.168.1.88:5001'}`);
    logger.info(`  - tbpam: ${process.env.TBPAM_SERVICE_URL || 'http://192.168.0.81:9001'}`);
    logger.info(`  - tbiam: ${process.env.TBIAM_SERVICE_URL || 'https://192.168.0.49:9001'}`);
    logger.info(`  - tbueba: ${process.env.TBUEBA_SERVICE_URL || 'https://192.168.0.34:443'}`);
    logger.info(`  - tbva: ${process.env.TBVA_SERVICE_URL || 'https://localhost:8085'}`);
    logger.info('🔐 IAM SSO env', {
      envFile: loadedEnvPath,
      iamBaseUrl: process.env.IAM_BASE_URL || '(unset)',
      iamRealms: process.env.IAM_REALMS || process.env.IAM_REALM || '(unset)',
      iamPostLoginRedirect: process.env.IAM_POST_LOGIN_REDIRECT || '(unset)',
      iamRedirectUri: process.env.IAM_REDIRECT_URI || '(unset)',
      realmClientsConfigured: Object.keys(
        (() => {
          try {
            return JSON.parse(process.env.IAM_REALM_CLIENTS || '{}');
          } catch {
            return {};
          }
        })()
      )
    });

    await initializeDatabase();
    logger.info('Database schema ready (users, SSO tables, roles)');

    // Create HTTPS or HTTP server
    let server;
    if (process.env.HTTPS_KEY && process.env.HTTPS_CERT) {
      try {
        const options = {
          key: fs.readFileSync(process.env.HTTPS_KEY),
          cert: fs.readFileSync(process.env.HTTPS_CERT),
        };
        server = https.createServer(options, app);
        logger.info('HTTPS server initialized');
      } catch (error) {
        logger.error('Failed to initialize HTTPS server:', error);
        process.exit(1); // Exit if HTTPS setup fails
      }
    } else {
      logger.warn('HTTPS_KEY or HTTPS_CERT not defined. Falling back to HTTP');
      server = http.createServer(app);
    }

    // Start server
    server.listen(port, () => {
      const protocol = server instanceof https.Server ? 'HTTPS' : 'HTTP';
      logger.info(`🚀 API Gateway running on ${protocol} at port ${port}`);
      logger.info(`📝 Health check: ${protocol.toLowerCase()}://localhost:${port}/api/v1/health`);
      logger.info(`📚 API docs: ${protocol.toLowerCase()}://localhost:${port}/api/docs`);
      logger.info(`🏠 Root: ${protocol.toLowerCase()}://localhost:${port}/`);
      startLicenseCron();
      const { startLdapSyncJob } = __webpack_require__(1508);
      startLdapSyncJob();
      // Start periodic user count updates
      // startUserCountUpdate();
    });

    // Graceful shutdown
    const gracefulShutdown = (signal) => {
      logger.info(`${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        try {
          logger.info('Process terminated gracefully');
          process.exit(0);
        } catch (error) {
          logger.error('Error during shutdown:', error);
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

    return server;

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server if this file is run directly
if (__webpack_require__.c[__webpack_require__.s] === module) {
  startServer();
}

module.exports = app;


/***/ }),

/***/ 290:
/***/ ((module) => {

"use strict";
module.exports = require("async_hooks");

/***/ }),

/***/ 495:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { Client } = __webpack_require__(8376);
const {
  getLdapConfig,
  assertLdapConfigured,
  assertLdapAuthConfigured
} = __webpack_require__(4412);
const logger = __webpack_require__(7484);

/** Map common AD AcceptSecurityContext subcodes (hex in LDAP message). */
const AD_BIND_SUBCODE_HINTS = {
  '525': 'User not found in Active Directory.',
  '52e': 'Invalid username or password.',
  '530': 'Not permitted to log on at this time.',
  '531': 'Not permitted to log on to this workstation.',
  '532': 'Password expired.',
  '533': 'Account disabled.',
  '701': 'Account expired.',
  '773': 'User must reset password before logging in.',
  '775': 'Account locked out (too many failed logon attempts). Unlock in AD or wait for lockout to expire.'
};

const extractAdSubcode = (message) => {
  const match = String(message || '').match(/\bdata\s+([0-9a-fA-F]{3,4})\b/i);
  return match ? match[1].toLowerCase() : null;
};

const describeAdBindFailure = (message, { serviceAccount = false } = {}) => {
  const subcode = extractAdSubcode(message);
  const hint = subcode ? AD_BIND_SUBCODE_HINTS[subcode] : null;

  if (hint) {
    return serviceAccount
      ? `LDAP service account bind failed (AD ${subcode}): ${hint}`
      : hint;
  }

  return serviceAccount
    ? 'LDAP service account authentication failed. Verify bind UPN/DN and password for this provider.'
    : 'Invalid username or password';
};

const isBindFailureError = (error) => {
  const msg = String(error?.message || '');
  return (
    error?.name === 'InvalidCredentialsError' ||
    msg.includes('InvalidCredentials') ||
    msg.includes('AcceptSecurityContext') ||
    /\bdata\s+[0-9a-fA-F]{3,4}\b/i.test(msg)
  );
};

const wrapServiceBindError = (error, config) => {
  if (!isBindFailureError(error)) {
    return error;
  }
  const subcode = extractAdSubcode(error.message);
  logger.error('LDAP service account bind failed', {
    ldapProviderId: config?.id,
    bindIdentity: config?.bindIdentity,
    adSubcode: subcode,
    code: 'LDAP_SERVICE_BIND_FAILED'
  });
  const err = new Error(describeAdBindFailure(error.message, { serviceAccount: true }));
  err.status = 503;
  err.code = 'LDAP_SERVICE_BIND_FAILED';
  err.adSubcode = subcode;
  err.isOperational = true;
  err.cause = error;
  return err;
};

const wrapUserBindError = (error) => {
  if (!isBindFailureError(error)) {
    return error;
  }
  const subcode = extractAdSubcode(error.message);
  const err = new Error(describeAdBindFailure(error.message));
  err.status = subcode === '775' || subcode === '533' || subcode === '532' ? 403 : 401;
  err.code = 'LDAP_INVALID_CREDENTIALS';
  err.adSubcode = subcode;
  err.isOperational = true;
  err.cause = error;
  return err;
};

const normalizeEntry = (entry) => {
  const result = { dn: entry.dn };
  for (const [key, value] of Object.entries(entry)) {
    if (key === 'dn' || key === 'controls') continue;
    const attr = key.toLowerCase();
    if (Array.isArray(value)) {
      result[attr] = value.length === 1 ? value[0] : value;
    } else {
      result[attr] = value;
    }
  }
  return result;
};

const createLdapClient = (config) => {
  const clientOptions = {
    url: config.url,
    timeout: config.timeoutMs,
    connectTimeout: config.timeoutMs,
    strictDN: true
  };

  if (String(config.url).toLowerCase().startsWith('ldaps://')) {
    clientOptions.tlsOptions = {
      rejectUnauthorized: config.tlsRejectUnauthorized
    };
  }

  return new Client(clientOptions);
};

/**
 * Run LDAP operations with service-account bind and automatic connect/unbind.
 */
const withLdapClient = async (operation, providerId) => {
  const config = assertLdapConfigured(providerId);
  const client = createLdapClient(config);

  try {
    try {
      await client.bind(config.bindIdentity, config.bindPassword);
    } catch (bindError) {
      throw wrapServiceBindError(bindError, config);
    }
    return await operation(client, config);
  } finally {
    try {
      await client.unbind();
    } catch (unbindError) {
      logger.debug('LDAP client unbind skipped', { error: unbindError.message });
    }
  }
};

const bindServiceAccount = async (client, config) => {
  try {
    await client.bind(config.bindIdentity, config.bindPassword);
  } catch (bindError) {
    throw wrapServiceBindError(bindError, config);
  }
};

const withLdapUserClient = async (bindIdentity, password, operation, providerId) => {
  const config = assertLdapAuthConfigured(providerId);
  const client = createLdapClient(config);

  try {
    try {
      await client.bind(bindIdentity, password);
    } catch (bindError) {
      throw wrapUserBindError(bindError);
    }
    return await operation(client, config);
  } finally {
    try {
      await client.unbind();
    } catch (unbindError) {
      logger.debug('LDAP user client unbind skipped', { error: unbindError.message });
    }
  }
};

const bindUser = async (userDn, password, providerId) => {
  const config = assertLdapConfigured(providerId);
  const client = createLdapClient(config);

  try {
    await client.bind(userDn, password);
    return true;
  } catch (error) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    err.cause = error;
    throw err;
  } finally {
    try {
      await client.unbind();
    } catch (_) {
      /* ignore */
    }
  }
};

const searchEntries = async (client, base, filter, attributes = []) => {
  const { searchEntries: entries } = await client.search(base, {
    scope: 'sub',
    filter,
    attributes: attributes.length ? attributes : undefined,
    sizeLimit: parseInt(process.env.LDAP_SEARCH_SIZE_LIMIT, 10) || 5000
  });

  return entries.map(normalizeEntry);
};

const testLdapConnection = async (providerId) => {
  const config = assertLdapConfigured(providerId);
  const startedAt = Date.now();

  return withLdapClient(async (client) => {
    const baseProbe = await client.search(config.baseDn, {
      scope: 'base',
      filter: '(objectClass=*)',
      attributes: ['dn'],
      sizeLimit: 1
    });

    const userBaseProbe = await client.search(config.userSearchBase, {
      scope: 'base',
      filter: '(objectClass=*)',
      attributes: ['dn'],
      sizeLimit: 1
    });

    return {
      success: true,
      message: 'LDAP connection successful',
      details: {
        ldapProviderId: config.id,
        url: config.url,
        baseDn: config.baseDn,
        userSearchBase: config.userSearchBase,
        groupSearchBase: config.groupSearchBase || null,
        baseDnReachable: baseProbe.searchEntries.length >= 0,
        userSearchBaseReachable: userBaseProbe.searchEntries.length >= 0,
        latencyMs: Date.now() - startedAt
      }
    };
  }, providerId);
};

module.exports = {
  createLdapClient,
  withLdapClient,
  withLdapUserClient,
  bindServiceAccount,
  bindUser,
  searchEntries,
  testLdapConnection,
  normalizeEntry
};


/***/ }),

/***/ 669:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

__webpack_require__(7636);
const { parseServiceBaseUrl } = __webpack_require__(4409);

const config = {
  // Server Configuration
  port: process.env.PORT || 3000,
  nodeEnv: "production" || 0,
  
  // Gateway Configuration
  gateway: {
    name: process.env.GATEWAY_NAME || 'cybersio-api-gateway',
    version: process.env.GATEWAY_VERSION || '1.0.0',
    description: 'API Gateway for Cybersio Microservices Architecture'
  },


  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 1000
  },

  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || 'logs/gateway.log'
  },

  // Cache Configuration
  cache: {
    ttl: parseInt(process.env.CACHE_TTL) || 300, // 5 minutes
    maxSize: parseInt(process.env.CACHE_MAX_SIZE) || 1000
  },

  // CORS Configuration
  cors: {
    origins: process.env.ALLOWED_ORIGINS ? 
      process.env.ALLOWED_ORIGINS.split(',') : 
      ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002']
  },

  // Service Discovery - Microservices Configuration
  services: {
   
    rbac: {
      name: 'rbac-service',
      url: parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://localhost:5003'),
      healthEndpoint: '/health',
      timeout: 5000,
      retries: 3,
      secure: true
    },
    tbsiem: {
      name: 'tbsiem-service',
      url: process.env.TBSIEM_SERVICE_URL || 'https://192.168.1.88:5001',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbpam: {
      name: 'tbpam-service',
      url: process.env.TBPAM_SERVICE_URL || 'http://192.168.0.81:9001',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    syslog: {
      name: 'syslog-service',
      url: process.env.SYSLOG_SERVICE_URL || 'https://192.168.1.88:5104',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbiam: {
      name: 'tbiam',
      url: process.env.TBIAM_SERVICE_URL || 'https://192.168.0.49:9001',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbueba: {
      name: 'tbueba-service',
      url: process.env.TBUEBA_SERVICE_URL || 'https://192.168.0.34:443',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbpatch: {
      name: 'tbPatch-service',
      url: process.env.TBUEBA_SERVICE_URL || 'https://192.168.0.19:8084',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbva: {
      name: 'tbva-service',
      url: process.env.TBVA_SERVICE_URL || 'https://localhost:8085',
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    
  },

  // Health Check Configuration
  healthCheck: {
    interval: parseInt(process.env.HEALTH_CHECK_INTERVAL) || 30000, // 30 seconds
    timeout: parseInt(process.env.HEALTH_CHECK_TIMEOUT) || 5000
  },

  // Circuit Breaker Configuration
  circuitBreaker: {
    threshold: parseInt(process.env.CIRCUIT_BREAKER_THRESHOLD) || 5,
    timeout: parseInt(process.env.CIRCUIT_BREAKER_TIMEOUT) || 60000,
    resetTimeout: parseInt(process.env.CIRCUIT_BREAKER_RESET_TIMEOUT) || 30000
  },

  // Load Balancing Configuration
  loadBalancing: {
    strategy: process.env.LOAD_BALANCE_STRATEGY || 'round-robin',
    maxRetries: parseInt(process.env.MAX_RETRIES) || 3,
    retryDelay: parseInt(process.env.RETRY_DELAY) || 1000
  },

  // API Routes Configuration
  routes: {
    // Note: RBAC routes are now integrated directly, not proxied
    
    // Auth Service Routes - Using catch-all pattern for better parameter handling
    '/api/v1/auth/*': {
      target: 'auth',
      pathRewrite: { '^/api/v1/auth': '/api/auth' },
      changeOrigin: true,
      secure: false
    },
    
  },
};

module.exports = config;


/***/ }),

/***/ 818:
/***/ ((module) => {

"use strict";
module.exports = require("dotenv");

/***/ }),

/***/ 828:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { body } = __webpack_require__(7975);

const ldapLoginValidation = [
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required')
    .isLength({ max: 64 })
    .withMessage('Username must be at most 64 characters')
    .matches(/^[a-zA-Z0-9._@+-]+$/)
    .withMessage('Username contains invalid characters'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ max: 256 })
    .withMessage('Password exceeds maximum length')
];

const ldapSyncValidation = [
  body('ldapProviderId')
    .optional()
    .trim()
    .isLength({ min: 1, max: 64 })
    .matches(/^[a-z0-9][a-z0-9_-]*$/)
    .withMessage('ldapProviderId must be a lowercase slug (a-z, 0-9, _, -)'),
  body('triggeredBy')
    .optional()
    .isString()
    .isLength({ max: 100 })
    .withMessage('triggeredBy must be a string up to 100 characters')
];

module.exports = {
  ldapLoginValidation,
  ldapSyncValidation
};


/***/ }),

/***/ 829:
/***/ ((module) => {

"use strict";
module.exports = require("jsonwebtoken");

/***/ }),

/***/ 939:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { getLdapConfig } = __webpack_require__(4412);

/**
 * Extract CN from an LDAP distinguished name.
 */
const groupCnFromDn = (dn) => {
  if (!dn) return null;
  const match = String(dn).match(/CN=([^,]+)/i);
  return match ? match[1] : null;
};

const normalizeGroupInput = (memberOf) => {
  if (!memberOf) return [];
  const items = Array.isArray(memberOf) ? memberOf : [memberOf];
  return items
    .map((item) => {
      if (!item) return null;
      const str = String(item);
      return str.includes('CN=') ? groupCnFromDn(str) : str;
    })
    .filter(Boolean);
};

/**
 * Resolve platform role for an AD user.
 * Default: fixed LDAP_DEFAULT_ROLE from env (useGroupRoleMapping=false).
 * Optional: map LDAP group CN -> role via LDAP_ROLE_MAPPING when enabled.
 */
const resolveRolesFromMemberOf = (memberOf, providerId) => {
  const { roleMapping, rolePriority, defaultRole, useGroupRoleMapping } =
    getLdapConfig(providerId);
  const groupNames = normalizeGroupInput(memberOf);

  if (!useGroupRoleMapping) {
    return {
      platformRole: defaultRole,
      matchedRoles: [],
      ldapGroups: groupNames,
      roleSource: 'default'
    };
  }

  const matchedRoles = [];
  for (const groupName of groupNames) {
    const platformRole = roleMapping[groupName];
    if (platformRole) {
      matchedRoles.push({
        ldapGroup: groupName,
        platformRole: String(platformRole)
      });
    }
  }

  if (!matchedRoles.length) {
    return {
      platformRole: defaultRole,
      matchedRoles: [],
      ldapGroups: groupNames,
      roleSource: 'default'
    };
  }

  const priorityIndex = (roleName) => {
    const idx = rolePriority.indexOf(roleName);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  };

  matchedRoles.sort(
    (a, b) => priorityIndex(a.platformRole) - priorityIndex(b.platformRole)
  );

  return {
    platformRole: matchedRoles[0].platformRole,
    matchedRoles,
    ldapGroups: groupNames,
    roleSource: 'ldap_group'
  };
};

module.exports = {
  groupCnFromDn,
  resolveRolesFromMemberOf,
  normalizeGroupInput
};


/***/ }),

/***/ 941:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const {
  assertLdapAuthConfigured,
  buildUserBindIdentity,
  getLdapConfig,
  resolveLdapProviderId
} = __webpack_require__(4412);
const {
  withLdapClient,
  withLdapUserClient,
  bindUser,
  searchEntries
} = __webpack_require__(495);
const { mapLdapEntryToUser } = __webpack_require__(3921);
const { buildUserSearchFilter } = __webpack_require__(9751);
const { logLdapEvent } = __webpack_require__(7208);
const {
  provisionUserFromLdap,
  findUserByUsername,
  findUserByLdapDn,
  deactivateUser
} = __webpack_require__(8312);

const AUTH_ATTRS = [
  'dn',
  'sAMAccountName',
  'userPrincipalName',
  'cn',
  'mail',
  'proxyAddresses',
  'memberOf',
  'department',
  'title',
  'userAccountControl'
];

const mapEntryForLogin = (entry, loginUsername, providerId) => {
  const { emailDomain } = getLdapConfig(providerId);
  return mapLdapEntryToUser(entry, { loginUsername, emailDomain });
};

const USERNAME_PATTERN = /^[a-zA-Z0-9._@+-]{1,64}$/;

const validateUsername = (username) => {
  if (!username || typeof username !== 'string') {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }
  const trimmed = username.trim();
  if (!USERNAME_PATTERN.test(trimmed)) {
    const err = new Error('Username contains invalid characters');
    err.status = 400;
    throw err;
  }
  return trimmed;
};

const validatePassword = (password) => {
  if (!password || typeof password !== 'string' || !password.length) {
    const err = new Error('Password is required');
    err.status = 400;
    throw err;
  }
  if (password.length > 256) {
    const err = new Error('Password exceeds maximum length');
    err.status = 400;
    throw err;
  }
  return password;
};

const resolveProviderForLogin = ({ ldapProviderId, username, email }) => {
  const providerId = resolveLdapProviderId({ providerId: ldapProviderId, username, email });
  if (!providerId) {
    const err = new Error(
      'ldapProviderId is required (or use username@domain matching loginDomains)'
    );
    err.status = 400;
    err.code = 'LDAP_PROVIDER_REQUIRED';
    throw err;
  }
  return providerId;
};

const findLdapUserEntry = async (username, providerId) => {
  const config = assertLdapAuthConfigured(providerId);
  const filter = buildUserSearchFilter(config.userFilter, username);

  const entries = await withLdapClient(
    async (client) => searchEntries(client, config.userSearchBase, filter, AUTH_ATTRS),
    providerId
  );

  if (!entries.length) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  if (entries.length > 1) {
    const err = new Error('Multiple directory accounts match this username');
    err.status = 409;
    throw err;
  }

  return entries[0];
};

const findLdapUserEntryDirect = async (username, password, providerId) => {
  const config = assertLdapAuthConfigured(providerId);
  const bindIdentity = buildUserBindIdentity(username, config);

  if (!bindIdentity) {
    const err = new Error('LDAP direct auth requires userDomain or netbiosDomain on the provider');
    err.status = 503;
    throw err;
  }

  const filter = buildUserSearchFilter(config.userFilter, username);

  const entries = await withLdapUserClient(
    bindIdentity,
    password,
    async (client) => searchEntries(client, config.userSearchBase, filter, AUTH_ATTRS),
    providerId
  );

  if (!entries.length) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  if (entries.length > 1) {
    const err = new Error('Multiple directory accounts match this username');
    err.status = 409;
    throw err;
  }

  return entries[0];
};

const finalizeLdapLogin = async (entry, safeUsername, providerId) => {
  const ldapUser = mapEntryForLogin(entry, safeUsername, providerId);

  if (ldapUser.disabled) {
    const existing = ldapUser.ldap_dn
      ? await findUserByLdapDn(ldapUser.ldap_dn, providerId)
      : await findUserByUsername(safeUsername, providerId);
    if (existing) {
      await deactivateUser(existing.user_id, 'ldap_account_disabled');
    }
    const err = new Error('User account is disabled in directory');
    err.status = 403;
    logLdapEvent('warn', 'LDAP login rejected: account disabled', {
      username: safeUsername,
      ldapProviderId: providerId
    });
    throw err;
  }

  const user = await provisionUserFromLdap(ldapUser, providerId);

  logLdapEvent('info', 'LDAP login successful', {
    userId: user.user_id,
    username: user.user_name,
    roles: user.roles,
    ldapProviderId: providerId,
    authMode: getLdapConfig(providerId).authMode
  });

  return user;
};

const authenticateLdapUserService = async (safeUsername, password, providerId) => {
  const entry = await findLdapUserEntry(safeUsername, providerId);
  const ldapUser = mapEntryForLogin(entry, safeUsername, providerId);

  if (!ldapUser.ldap_dn) {
    const err = new Error('LDAP user entry is missing distinguished name');
    err.status = 500;
    throw err;
  }

  try {
    await bindUser(ldapUser.ldap_dn, password, providerId);
  } catch (error) {
    logLdapEvent('warn', 'LDAP login failed: bind rejected', {
      username: safeUsername,
      ldapDn: ldapUser.ldap_dn,
      ldapProviderId: providerId
    });
    if (error.status === 401) throw error;
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  return finalizeLdapLogin(entry, safeUsername, providerId);
};

const authenticateLdapUserDirect = async (safeUsername, password, providerId) => {
  const entry = await findLdapUserEntryDirect(safeUsername, password, providerId);
  return finalizeLdapLogin(entry, safeUsername, providerId);
};

const authenticateLdapUser = async ({ username, password, ldapProviderId, email }) => {
  const safeUsername = validateUsername(username);
  validatePassword(password);

  const providerId = resolveProviderForLogin({
    ldapProviderId,
    username: safeUsername,
    email
  });

  assertLdapAuthConfigured(providerId);
  const { authMode } = getLdapConfig(providerId);

  try {
    if (authMode === 'direct') {
      return authenticateLdapUserDirect(safeUsername, password, providerId);
    }

    try {
      return await authenticateLdapUserService(safeUsername, password, providerId);
    } catch (serviceError) {
      const cfg = getLdapConfig(providerId);
      const canFallback =
        cfg.userDomain &&
        serviceError.code === 'LDAP_SERVICE_BIND_FAILED' &&
        (serviceError.adSubcode === '775' || serviceError.adSubcode === '52e');

      if (!canFallback) {
        throw serviceError;
      }

      logLdapEvent('warn', 'LDAP service bind failed; falling back to direct user bind', {
        username: safeUsername,
        ldapProviderId: providerId,
        adSubcode: serviceError.adSubcode
      });
      return authenticateLdapUserDirect(safeUsername, password, providerId);
    }
  } catch (error) {
    logLdapEvent('warn', 'LDAP login failed', {
      username: safeUsername,
      ldapProviderId: providerId,
      authMode,
      status: error.status,
      code: error.code,
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  authenticateLdapUser,
  findLdapUserEntry,
  validateUsername,
  validatePassword
};


/***/ }),

/***/ 1140:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const multer = __webpack_require__(8461);

const storage = multer.memoryStorage();

const uploadFile = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  }
});

module.exports = { uploadFile };



/***/ }),

/***/ 1146:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const assetService = __webpack_require__(9622);
const logger = __webpack_require__(7484);
const { query } = __webpack_require__(6308);

const assetController = {};

const getActivePlatformLicense = async () => {
    const result = await query(
        `SELECT *
         FROM platform_license
         WHERE status IN ('active', 'validated')
           AND start_date <= NOW()
           AND grace_end_date >= NOW()
         ORDER BY updated_at DESC
         LIMIT 1`
    );
    return result?.rows?.[0] || null;
};

const assertAssetCapacity = (platformLicense, toAdd) => {
    if (!platformLicense) {
        const err = new Error("No active platform license found");
        err.status = 403;
        throw err;
    }

    const nextCount = Number(platformLicense.current_assets || 0) + Number(toAdd || 0);
    if (nextCount > Number(platformLicense.max_assets || 0)) {
        const err = new Error("Asset limit reached");
        err.status = platformLicense.enforcement_mode === "soft" ? 429 : 403;
        throw err;
    }
};

const adjustPlatformAssetUsage = async (licenseId, delta) => {
    if (!licenseId) return;
    if (!Number.isFinite(delta) || delta === 0) return;

    if (delta > 0) {
        await query(
            `UPDATE platform_license
             SET current_assets = LEAST(current_assets + $1, max_assets),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [delta, licenseId],
            { isWrite: true }
        );
        return;
    }

    await query(
        `UPDATE platform_license
         SET current_assets = GREATEST(current_assets - $1, 0),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [Math.abs(delta), licenseId],
        { isWrite: true }
    );
};

assetController.createAsset = async (req, res) => {
    const payload = req.body || {};
    
    try {
        const platformLicense = await getActivePlatformLicense();
        assertAssetCapacity(platformLicense, 1);

        const assetResult = await assetService.createAsset(payload);
        try {
            await adjustPlatformAssetUsage(platformLicense.id, 1);
        } catch (licenseError) {
            logger.error("Failed to update platform license asset count after create", {
                error: licenseError.message
            });
        }

        const asset = assetResult?.rows?.[0] || assetResult;
        return res.status(201).json({ message: "Asset created successfully", asset });
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to create asset", {
            error: error.message,
            user_name: req?.body?.user_name,
            ip_address: req?.body?.ip_address,
            mac_address: req?.body?.mac_address,
            asset_type: req?.body?.asset_type
        });
        return res.status(status).json({ error: "Failed to create asset", message: error.message });
    }
};

assetController.bulkCreateAssets = async (req, res) => {
    try {
        const platformLicense = await getActivePlatformLicense();
        const assets = Array.isArray(req.body) ? req.body : req.body?.assets;
        const requestedCount = Array.isArray(assets) ? assets.length : 0;

        assertAssetCapacity(platformLicense, requestedCount);
        const result = await assetService.bulkCreateAssets(req.body);
        if (result?.count > 0) {
            try {
                await adjustPlatformAssetUsage(platformLicense.id, result.count);
            } catch (licenseError) {
                logger.error("Failed to update platform license asset count after bulk create", {
                    error: licenseError.message,
                    count: result.count
                });
            }
        }
        return res.status(201).json({
            message: "Assets created successfully",
            count: result.count,
            assets: result.assets
        });
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to bulk create assets", {
            error: error.message,
            code: error.code
        });
        return res.status(status).json({ error: "Failed to bulk create assets", message: error.message });
    }
};

assetController.getAllAssets = async (req, res) => {
    const page = parseInt(req.query.page) || 0;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.search || '';
    try {
        const result = await assetService.getAllAssets(page, limit, search);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to get all assets", {
            error: error.message,
            page: req?.query?.page,
            limit: req?.query?.limit,
            search: req?.query?.search
        });
        return res.status(status).json({ message: "Failed to get all assets", error: error.message });
    }
};
assetController.dataForOtherServices = async (req, res) => {
    const ip_address = req.query.ip;
    try {
        const result = await assetService.dataForOtherServices(ip_address);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to get data for other services", {
            error: error.message,
            ip_address: ip_address
        });
        return res.status(status).json({ message: "Failed to get data for other services", error: error.message });
    }
};
assetController.importAssets = async (req, res) => {
    const file = req.file;
    try {
        if (!file) {
            return res.status(400).json({ message: "CSV file is required" });
        }
        const result = await assetService.importAssets(file);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to import assets", {
            error: error.message,
            file: file
        });
        return res.status(status).json({ message: "Failed to import assets", error: error.message });
    }
};
assetController.deleteAsset = async (req, res) => {
    const assetIds = req.body.asset_ids;
    try {
        const platformLicense = await getActivePlatformLicense();
        const result = await assetService.deleteAsset(assetIds);
        const deletedCount = Array.isArray(result) ? result.length : 0;
        if (deletedCount > 0 && platformLicense?.id) {
            try {
                await adjustPlatformAssetUsage(platformLicense.id, -deletedCount);
            } catch (licenseError) {
                logger.error("Failed to update platform license asset count after delete", {
                    error: licenseError.message,
                    deleted_count: deletedCount
                });
            }
        }
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to delete assets", {
            error: error.message,
            asset_ids: assetIds
        });
        return res.status(status).json({ message: "Failed to delete assets", error: error.message });
    }
};

assetController.updateAsset = async (req, res) => {
    const assetId = req.params.asset_id;
    const assetData = req.body;
    try {
        const result = await assetService.updateAsset(assetId, assetData);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to update asset", {
            error: error.message,
            asset_id: assetId,
            asset_name: assetData.asset_name,
            user_name: assetData.user_name,
            ip_address: assetData.ip_address,
            mac_address: assetData.mac_address,
            asset_type: assetData.asset_type,
            operating_system: assetData.operating_system,
            protocol: assetData.protocol
        });
        return res.status(status).json({ message: "Failed to update asset", error: error.message });
    }
};
module.exports = assetController;

/***/ }),

/***/ 1227:
/***/ ((module) => {

/**
 * Session lifetime from SESSION_TIME_OUT (seconds only).
 *
 * Example: SESSION_TIME_OUT=3600  → 1 hour
 *
 * When unset, session DB expiry defaults to 7 days; JWT uses JWT_* env vars.
 */

const DEFAULT_SESSION_SECONDS = 7 * 24 * 3600;

const parseSessionTimeoutSeconds = (raw) => {
  const value = String(raw).trim();
  if (!value) {
    throw new Error('SESSION_TIME_OUT is empty');
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid SESSION_TIME_OUT "${raw}". Set an integer number of seconds (e.g. 3600).`
    );
  }
  const seconds = parseInt(value, 10);
  if (seconds < 1) {
    throw new Error('SESSION_TIME_OUT must be at least 1 second');
  }
  return seconds;
};

let cachedConfig;

const loadSessionTimeoutConfig = () => {
  const raw = process.env.SESSION_TIME_OUT;
  if (raw == null || String(raw).trim() === '') {
    return {
      configured: false,
      seconds: DEFAULT_SESSION_SECONDS,
      jwtExpiresIn: null
    };
  }

  const seconds = parseSessionTimeoutSeconds(raw);

  return {
    configured: true,
    seconds,
    jwtExpiresIn: seconds
  };
};

const getSessionTimeoutConfig = () => {
  if (!cachedConfig) {
    cachedConfig = loadSessionTimeoutConfig();
  }
  return cachedConfig;
};

/** Seconds for user_sessions.expires_at (always has a value). */
const getSessionLifetimeSeconds = () => getSessionTimeoutConfig().seconds;

/** True when SESSION_TIME_OUT was set in the environment. */
const isSessionTimeoutConfigured = () => getSessionTimeoutConfig().configured;

/**
 * Access token expiresIn for jwt.sign when SESSION_TIME_OUT is set;
 * otherwise null (caller uses JWT_EXPIRES_IN).
 */
const getAccessTokenExpiresIn = () => {
  const cfg = getSessionTimeoutConfig();
  return cfg.configured ? cfg.jwtExpiresIn : null;
};

/**
 * Refresh token expiresIn when SESSION_TIME_OUT is set;
 * otherwise null (caller uses JWT_REFRESH_EXPIRES_IN).
 */
const getRefreshTokenExpiresIn = () => getAccessTokenExpiresIn();

/** Reset cache (tests). */
const resetSessionTimeoutCache = () => {
  cachedConfig = undefined;
};

module.exports = {
  getSessionTimeoutConfig,
  getSessionLifetimeSeconds,
  isSessionTimeoutConfigured,
  getAccessTokenExpiresIn,
  getRefreshTokenExpiresIn,
  resetSessionTimeoutCache,
  DEFAULT_SESSION_SECONDS
};


/***/ }),

/***/ 1347:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

// const cron = require("node-cron");
// // const db = require("../config/db");
// const { query } = require('../database/db');
// const { sendLicenseAlertEmail } = require("./notification");

// const DAY = 24 * 60 * 60 * 1000;
// const GRACE_DAYS = 7;
// const WARNING_DAYS = 7;

// const timeFromEnv = process.env.SCHEDULE_TIME; // e.g. "12:23"
// const timezone = process.env.TIMEZONE;

// const startLicenseCron = () => {
//   if (!timeFromEnv) {
//     console.warn("⏰ License cron not started: SCHEDULE_TIME is not defined");
//     return;
//   }

//   const [hour, minute] = timeFromEnv.split(":");
//   const cronExpression = `${minute} ${hour} * * *`;
//   console.log("cronExpression", cronExpression);

//   cron.schedule(
//     cronExpression,
//     async () => {
//       try {
//         await runLicenseCheck();
//       } catch (error) {
//         console.error("❌ License cron error:", error);
//       }
//     },
//     {
//       timezone: timezone
//     }
//   );
// };




// async function runLicenseCheck() {

//   const result = await query(`
//     SELECT *
//     FROM product_licenses
//     WHERE status <> 'revoked'
//       AND end_date IS NOT NULL
//   `);

//   const now = new Date();

//   for (const license of result.rows) {

//     const expiry = new Date(license.end_date);
//     const warningDate = new Date(expiry.getTime() - WARNING_DAYS * DAY);
//     const graceEnd = new Date(expiry.getTime() + GRACE_DAYS * DAY);

//     const daysToExpiry = Math.ceil((expiry - now) / DAY);
//     const graceLeft = Math.ceil((graceEnd - now) / DAY);

//     // ====================================================
//     // 1️⃣ 7 DAYS BEFORE EXPIRY (ONCE)
//     // ====================================================
//     if (
//       now >= warningDate &&
//       now < expiry &&
//       !license.warning_sent
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         daysLeft: Math.max(daysToExpiry, 0),
//         type: "warning"
//       });

//       await query(
//         `UPDATE product_licenses 
//          SET warning_sent = TRUE,
//              updated_at = NOW()
//          WHERE license_id = $1`,
//         [license.license_id],
//         { isWrite: true }
//       );
//     }

//     // ====================================================
//     // 2️⃣ FIRST DAY OF EXPIRY (START GRACE ONCE)
//     // ====================================================
//     if (
//       now >= expiry &&
//       now < graceEnd &&
//       !license.expiry_notified
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         daysLeft: GRACE_DAYS,
//         type: "grace"
//       });

//       await query(
//         `UPDATE product_licenses 
//          SET expiry_notified = TRUE,
//              updated_at = NOW()
//          WHERE license_id = $1`,
//         [license.license_id],
//         { isWrite: true }
//       );
//     }

//     // ====================================================
//     // 3️⃣ DAILY REMINDER DURING GRACE (AFTER FIRST DAY)
//     // ====================================================
//     if (
//       now > expiry &&
//       now < graceEnd &&
//       license.expiry_notified
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         daysLeft: Math.max(graceLeft, 0),
//         type: "grace"
//       });
//     }

//     // ====================================================
//     // 4️⃣ AFTER GRACE → FINAL (ONCE)
//     // ====================================================
//     if (
//       now >= graceEnd &&
//       !license.closure_notified
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         type: "final"
//       });

//       await query(
//         `UPDATE product_licenses
//          SET status = 'expired',
//              closure_notified = TRUE,
//              updated_at = NOW()
//          WHERE license_id = $1`,
//         [license.license_id],
//         { isWrite: true }
//       );
//     }
//   }
// }
// module.exports = startLicenseCron;



const cron = __webpack_require__(2703);
const { query } = __webpack_require__(6308);
const { sendLicenseAlertEmail } = __webpack_require__(4383);

const DAY = 24 * 60 * 60 * 1000;
const WARNING_DAYS = 7;

const timeFromEnv = process.env.SCHEDULE_TIME; // "12:23"
const timezone = process.env.TIMEZONE;

const startLicenseCron = () => {
  if (!timeFromEnv) {
    console.warn("⏰ License cron not started: SCHEDULE_TIME is not defined");
    return;
  }

  const [hour, minute] = timeFromEnv.split(":");
  const cronExpression = `${minute} ${hour} * * *`;

  console.log("✅ License cron started:", cronExpression);

  cron.schedule(
    cronExpression,
    async () => {
      try {
        await runLicenseCheck();
      } catch (error) {
        console.error("❌ License cron error:", error);
      }
    },
    { timezone }
  );
};

function toDateString(value) {
  if (!value) return null;
  return new Date(value).toISOString().split("T")[0];
}

async function runLicenseCheck() {
  const result = await query(`
    SELECT l.*, p.name AS product_name
    FROM product_licenses l
    INNER JOIN products p ON l.product_id = p.product_id
    WHERE l.status IN ('issued','active','validated')
      AND l.end_date IS NOT NULL
  `);

  const now = new Date();
  const today = toDateString(now);
console.log("-----------------today--------------------",today);
console.log("-----------------result.rows--------------------",result.rows);
  for (const license of result.rows) {
    try {
      const productName = license.product_name;
      const expiry = new Date(license.end_date);

      // ✅ use DB value (important fix)
      const graceEnd = new Date(license.grace_end_date);

      const warningDate = new Date(expiry.getTime() - WARNING_DAYS * DAY);

      const daysToExpiry = Math.ceil((expiry - now) / DAY);
      const graceLeft = Math.ceil((graceEnd - now) / DAY);

      // ====================================================
      // 1️⃣ WARNING (ONCE)
      // ====================================================
      if (
        now >= warningDate &&
        now < expiry &&
        !license.warning_sent
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          daysLeft: Math.max(daysToExpiry, 0),
          type: "warning"
        });

        await query(
          `UPDATE product_licenses 
           SET warning_sent = TRUE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

      // ====================================================
      // 2️⃣ GRACE START (ONCE)
      // ====================================================
      if (
        now >= expiry &&
        now < graceEnd &&
        !license.expiry_notified
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          daysLeft: license.grace_days || 7,
          type: "grace"
        });

        await query(
          `UPDATE product_licenses 
           SET expiry_notified = TRUE,
               last_grace_email_sent = CURRENT_DATE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

      // ====================================================
      // 3️⃣ DAILY GRACE REMINDER (FIXED - NO SPAM)
      // ====================================================
      if (
        now > expiry &&
        now < graceEnd &&
        license.expiry_notified &&
        toDateString(license.last_grace_email_sent) !== today
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          daysLeft: Math.max(graceLeft, 0),
          type: "grace"
        });

        await query(
          `UPDATE product_licenses 
           SET last_grace_email_sent = CURRENT_DATE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

      // ====================================================
      // 4️⃣ FINAL EXPIRY (ONCE)
      // ====================================================
      if (
        now >= graceEnd &&
        !license.closure_notified
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          type: "final"
        });

        await query(
          `UPDATE product_licenses
           SET status = 'expired',
               closure_notified = TRUE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

    } catch (err) {
      console.error(`❌ Error processing license ${license.license_id}`, err);
    }
  }
}

module.exports = startLicenseCron;

/***/ }),

/***/ 1490:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const axios = __webpack_require__(8938);
const NodeCache = __webpack_require__(2011);
const config = __webpack_require__(669);
const logger = __webpack_require__(7484);

// Global state for service discovery
let healthCache;
let circuitBreakers;
let healthMonitoringInterval;

// Initialize service discovery
const initializeServiceDiscovery = () => {
  healthCache = new NodeCache({ 
    stdTTL: config.healthCheck.interval / 1000,
    checkperiod: config.healthCheck.interval / 1000 / 2
  });
  
  circuitBreakers = new Map();
  
  // Initialize circuit breakers for each service
  Object.keys(config.services).forEach(serviceName => {
    circuitBreakers.set(serviceName, {
      state: 'CLOSED', // CLOSED, OPEN, HALF_OPEN
      failureCount: 0,
      lastFailureTime: null,
      nextAttempt: null
    });
  });
  
  // Start health monitoring
  startHealthMonitoring();
  
  logger.info('Service discovery initialized', {
    services: Object.keys(config.services)
  });
};

/**
 * Get service URL with load balancing
 */
const getServiceUrl = (serviceName) => {
  const service = config.services[serviceName];
  if (!service) {
    throw new Error(`Service ${serviceName} not found`);
  }

  // Initialize service discovery if not already done
  if (!circuitBreakers) {
    initializeServiceDiscovery();
  }

  // Check circuit breaker state
  const circuitBreaker = circuitBreakers.get(serviceName);
  if (circuitBreaker && circuitBreaker.state === 'OPEN') {
    if (Date.now() < circuitBreaker.nextAttempt) {
      throw new Error(`Circuit breaker is OPEN for service ${serviceName}`);
    } else {
      circuitBreaker.state = 'HALF_OPEN';
      logger.circuitBreaker(serviceName, 'HALF_OPEN');
    }
  }

  // For now, return single URL (can be extended for multiple instances)
  return service.url;
};

/**
 * Check if service is healthy
 */
const isServiceHealthy = async (serviceName) => {
  const cached = healthCache.get(serviceName);
  if (cached !== undefined) {
    return cached;
  }

  const service = config.services[serviceName];
  if (!service) {
    return false;
  }

  try {
    const axiosConfig = {
      timeout: config.healthCheck.timeout
    };
    
    // Handle self-signed certificates for HTTPS services
    if (service.url.startsWith('https://')) {
      axiosConfig.httpsAgent = new ((__webpack_require__(5692).Agent))({
        rejectUnauthorized: false
      });
    }
    
    const response = await axios.get(
      `${service.url}${service.healthEndpoint}`,
      axiosConfig
    );
    
    const isHealthy = response.status === 200;
    healthCache.set(serviceName, isHealthy);
    
    if (isHealthy) {
      resetCircuitBreaker(serviceName);
      logger.serviceHealth(serviceName, 'healthy', {
        responseTime: response.headers['x-response-time'] || 'unknown'
      });
    }
    
    return isHealthy;
  } catch (error) {
    healthCache.set(serviceName, false);
    handleServiceFailure(serviceName, error);
    logger.serviceHealth(serviceName, 'unhealthy', {
      error: error.message,
      code: error.code
    });
    return false;
  }
};

/**
 * Get all healthy services
 */
const getHealthyServices = async () => {
  const healthyServices = {};
  
  for (const serviceName of Object.keys(config.services)) {
    const isHealthy = await isServiceHealthy(serviceName);
    if (isHealthy) {
      healthyServices[serviceName] = config.services[serviceName];
    }
  }
  
  return healthyServices;
};

/**
 * Start health monitoring for all services
 */
const startHealthMonitoring = () => {
  healthMonitoringInterval = setInterval(async () => {
    logger.debug('Starting health check cycle');
    
    for (const serviceName of Object.keys(config.services)) {
      await isServiceHealthy(serviceName);
    }
  }, config.healthCheck.interval);
  
  logger.info('Health monitoring started', {
    interval: config.healthCheck.interval,
    services: Object.keys(config.services)
  });
};

/**
 * Stop health monitoring
 */
const stopHealthMonitoring = () => {
  if (healthMonitoringInterval) {
    clearInterval(healthMonitoringInterval);
    healthMonitoringInterval = null;
    logger.info('Health monitoring stopped');
  }
};

/**
 * Handle service failure for circuit breaker
 */
const handleServiceFailure = (serviceName, error) => {
  const circuitBreaker = circuitBreakers.get(serviceName);
  if (!circuitBreaker) return;

  circuitBreaker.failureCount++;
  circuitBreaker.lastFailureTime = Date.now();

  if (circuitBreaker.failureCount >= config.circuitBreaker.threshold) {
    circuitBreaker.state = 'OPEN';
    circuitBreaker.nextAttempt = Date.now() + config.circuitBreaker.timeout;
    
    logger.circuitBreaker(serviceName, 'OPEN', {
      failureCount: circuitBreaker.failureCount,
      nextAttempt: new Date(circuitBreaker.nextAttempt).toISOString()
    });
  }
};

/**
 * Reset circuit breaker for service
 */
const resetCircuitBreaker = (serviceName) => {
  const circuitBreaker = circuitBreakers.get(serviceName);
  if (!circuitBreaker) return;

  if (circuitBreaker.state !== 'CLOSED') {
    circuitBreaker.state = 'CLOSED';
    circuitBreaker.failureCount = 0;
    circuitBreaker.lastFailureTime = null;
    circuitBreaker.nextAttempt = null;
    
    logger.circuitBreaker(serviceName, 'CLOSED');
  }
};

/**
 * Get circuit breaker status for all services
 */
const getCircuitBreakerStatus = () => {
  const status = {};
  
  for (const [serviceName, circuitBreaker] of circuitBreakers) {
    status[serviceName] = {
      state: circuitBreaker.state,
      failureCount: circuitBreaker.failureCount,
      lastFailureTime: circuitBreaker.lastFailureTime,
      nextAttempt: circuitBreaker.nextAttempt
    };
  }
  
  return status;
};

/**
 * Get service statistics
 */
const getServiceStats = async () => {
  const stats = {
    totalServices: Object.keys(config.services).length,
    healthyServices: 0,
    unhealthyServices: 0,
    circuitBreakers: getCircuitBreakerStatus(),
    services: {}
  };

  for (const serviceName of Object.keys(config.services)) {
    const isHealthy = await isServiceHealthy(serviceName);
    const circuitBreaker = circuitBreakers.get(serviceName);
    
    stats.services[serviceName] = {
      healthy: isHealthy,
      circuitBreakerState: circuitBreaker.state,
      url: config.services[serviceName].url
    };

    if (isHealthy) {
      stats.healthyServices++;
    } else {
      stats.unhealthyServices++;
    }
  }

  return stats;
};

/**
 * Clear health cache for a service
 */
const clearHealthCache = (serviceName) => {
  if (serviceName) {
    healthCache.del(serviceName);
  } else {
    healthCache.flushAll();
  }
};

module.exports = {
  initializeServiceDiscovery,
  getServiceUrl,
  isServiceHealthy,
  getHealthyServices,
  startHealthMonitoring,
  stopHealthMonitoring,
  handleServiceFailure,
  resetCircuitBreaker,
  getCircuitBreakerStatus,
  getServiceStats,
  clearHealthCache
};

/***/ }),

/***/ 1508:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const cron = __webpack_require__(2703);
const { getLdapProviderIds, isLdapServiceConfigured } = __webpack_require__(4412);
const { syncUsers, syncGroups } = __webpack_require__(9466);
const logger = __webpack_require__(7484);

let scheduledTask = null;

/**
 * Optional scheduled LDAP sync when LDAP_SYNC_CRON is set (standard cron expression).
 */
const startLdapSyncJob = () => {
  const cronExpr = process.env.LDAP_SYNC_CRON;
  if (!cronExpr || !String(cronExpr).trim()) {
    return null;
  }

  const providerIds = getLdapProviderIds().filter((id) => isLdapServiceConfigured(id));
  if (!providerIds.length) {
    logger.warn(
      'LDAP_SYNC_CRON is set but no LDAP provider has a service account configured; sync job not started'
    );
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule(cronExpr, async () => {
    try {
      logger.info('Scheduled LDAP sync started', { providers: providerIds });
      for (const providerId of providerIds) {
        await syncGroups('cron', providerId);
        await syncUsers('cron', providerId);
      }
      logger.info('Scheduled LDAP sync completed', { providers: providerIds });
    } catch (error) {
      logger.error('Scheduled LDAP sync failed', { error: error.message });
    }
  });

  logger.info('LDAP sync cron job registered', { cron: cronExpr, providers: providerIds });
  return scheduledTask;
};

const stopLdapSyncJob = () => {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
};

module.exports = {
  startLdapSyncJob,
  stopLdapSyncJob
};


/***/ }),

/***/ 1763:
/***/ ((module) => {

"use strict";
module.exports = require("express-rate-limit");

/***/ }),

/***/ 1791:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const router = express.Router();
const { Transform } = __webpack_require__(2203);
const auditLogsService = __webpack_require__(3201);
const { asyncHandler } = __webpack_require__(6743);

router.use(express.json({ limit: '10mb' }));


router.get('/', asyncHandler(
    async (req, res) => {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 20;
        const search = req.query.search || '';
        const result = await auditLogsService.getLogs(page, limit, search);
        res.json(result);
    })
);


const IST_DATE_FORMAT = {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
};

function formatCreatedAtIst(createdAt) {
    if (createdAt == null) return '-';
    return new Date(createdAt).toLocaleString('en-IN', IST_DATE_FORMAT) ?? '-';
}

function formatIp(ip) {
    if (ip == null) return '-';
    return ip.replace('::ffff:', '');
}

// CSV header row (display names)
const CSV_HEADERS = ['Timestamp', 'Username', 'Service', 'Device IP', 'Summary'];
// Row keys in same order: created_at -> Timestamp, username -> Username, etc.
const CSV_KEYS = ['created_at', 'username', 'service_name', 'ip_address', 'summary'];

function escapeCsvCell(value) {
    const s = value == null ? '' : String(value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

function rowToCsvLine(valuesByKey) {
    return CSV_KEYS.map((key) => escapeCsvCell(valuesByKey[key])).join(',') + '\n';
}

router.get('/download', asyncHandler(
    async (req, res) => {
        const search = (req.query.search || '').trim();
        const { stream } = await auditLogsService.downloadLogsStream(search);
        const datePart = new Date().toISOString().slice(0, 10);
        const filename = `audit-logs-${datePart}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        let headerSent = false;
        const toCsv = new Transform({
            objectMode: true,
            transform(row, _enc, cb) {
                const out = {
                    created_at: formatCreatedAtIst(row.created_at),
                    username: row.username,
                    service_name: row.service_name,
                    ip_address: formatIp(row.ip_address),
                    summary: row.summary
                };
                if (!headerSent) {
                    headerSent = true;
                    cb(null, CSV_HEADERS.join(',') + '\n' + rowToCsvLine(out));
                } else {
                    cb(null, rowToCsvLine(out));
                }
            },
            flush(cb) {
                if (!headerSent) cb(null, CSV_HEADERS.join(',') + '\n');
                else cb();
            }
        });
        stream.on('error', (err) => {
            if (!res.headersSent) res.status(500).json({ error: err.message });
        });
        stream.pipe(toCsv).pipe(res);
    })
);

module.exports = router;

/***/ }),

/***/ 2011:
/***/ ((module) => {

"use strict";
module.exports = require("node-cache");

/***/ }),

/***/ 2096:
/***/ ((module) => {

"use strict";
module.exports = require("morgan");

/***/ }),

/***/ 2203:
/***/ ((module) => {

"use strict";
module.exports = require("stream");

/***/ }),

/***/ 2217:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { createProxyMiddleware } = __webpack_require__(7016);
const axios = __webpack_require__(8938);
const config = __webpack_require__(669);
const logger = __webpack_require__(7484);
const { getServiceUrl, isServiceHealthy } = __webpack_require__(1490);

/**
 * Create proxy middleware for a specific route
 */
const createProxy = (routeConfig) => {
  return async (req, res, next) => {
    try {
      const serviceName = routeConfig.target;
      const serviceUrl = await getServiceUrlWithHealthCheck(serviceName);
      
      if (!serviceUrl) {
        return res.status(503).json({
          error: 'Service unavailable',
          code: 'SERVICE_UNAVAILABLE',
          service: serviceName
        });
      }

      // Create proxy middleware with dynamic target
      const proxyOptions = {
        target: serviceUrl,
        changeOrigin: routeConfig.changeOrigin || true,
        secure: routeConfig.secure || false,
        timeout: config.services[serviceName]?.timeout || 5000,
        pathRewrite: routeConfig.pathRewrite || {},
        // Handle self-signed certificates for HTTPS services
        ...(serviceUrl.startsWith('https://') && {
          agent: (__webpack_require__(5692).globalAgent),
          secure: false,
          rejectUnauthorized: false
        }),
        
        // Add request/response interceptors
        onProxyReq: (proxyReq, req, res) => {
          // Add user information to headers
          if (req.user) {
            proxyReq.setHeader('X-User-ID', req.user.id || req.user.userId);
            proxyReq.setHeader('X-User-Email', req.user.email);
            proxyReq.setHeader('X-User-Roles', JSON.stringify(req.user.roles || []));
          }
          
          // Add gateway information
          proxyReq.setHeader('X-Gateway-Name', config.gateway.name);
          proxyReq.setHeader('X-Gateway-Version', config.gateway.version);
          proxyReq.setHeader('X-Request-ID', req.id || Date.now().toString());
          
          logger.debug('Proxying request', {
            method: req.method,
            originalUrl: req.originalUrl,
            target: serviceUrl,
            service: serviceName,
            userId: req.user?.id || req.user?.userId
          });
        },
        
        onProxyRes: (proxyRes, req, res) => {
          // Add response headers
          proxyRes.headers['X-Gateway-Name'] = config.gateway.name;
          proxyRes.headers['X-Gateway-Version'] = config.gateway.version;
          
          logger.debug('Proxied response', {
            statusCode: proxyRes.statusCode,
            service: serviceName,
            userId: req.user?.id || req.user?.userId
          });
        },
        
        onError: (err, req, res) => {
          logger.error('Proxy error', {
            error: err.message,
            service: serviceName,
            url: req.originalUrl,
            userId: req.user?.id || req.user?.userId
          });
          
          if (!res.headersSent) {
            res.status(502).json({
              error: 'Bad Gateway',
              code: 'PROXY_ERROR',
              service: serviceName,
              message: 'Service temporarily unavailable'
            });
          }
        }
      };

      // Create and use proxy middleware
      const proxy = createProxyMiddleware(proxyOptions);
      proxy(req, res, next);

    } catch (error) {
      logger.error('Proxy middleware error', {
        error: error.message,
        route: req.originalUrl,
        service: routeConfig.target
      });

      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error',
          code: 'PROXY_MIDDLEWARE_ERROR'
        });
      }
    }
  };
};

/**
 * Get service URL with health check and circuit breaker
 */
const getServiceUrlWithHealthCheck = async (serviceName) => {
  try {
    // Check if service is healthy
    const isHealthy = await isServiceHealthy(serviceName);
    
    if (!isHealthy) {
      logger.warn('Service is unhealthy', { service: serviceName });
      return null;
    }

    // Get service URL
    return getServiceUrl(serviceName);
  } catch (error) {
    logger.error('Failed to get service URL', {
      service: serviceName,
      error: error.message
    });
    return null;
  }
};

/**
 * Create proxy for all configured routes
 */
const createRouteProxies = () => {
  const proxies = {};

  Object.entries(config.routes).forEach(([route, routeConfig]) => {
    proxies[route] = createProxy(routeConfig);
  });

  return proxies;
};

/**
 * Health check proxy for a specific service
 */
const createHealthCheckProxy = (serviceName) => {
  return async (req, res) => {
    try {
      const serviceUrl = await getServiceUrlWithHealthCheck(serviceName);
      
      if (!serviceUrl) {
        return res.status(503).json({
          service: serviceName,
          status: 'unhealthy',
          timestamp: new Date().toISOString()
        });
      }

      // Forward health check request
      const axiosConfig = {
        timeout: config.healthCheck.timeout
      };
      
      // Handle self-signed certificates for HTTPS services
      if (serviceUrl.startsWith('https://')) {
        axiosConfig.httpsAgent = new ((__webpack_require__(5692).Agent))({
          rejectUnauthorized: false
        });
      }
      
      const response = await axios.get(
        `${serviceUrl}${config.services[serviceName].healthEndpoint}`,
        axiosConfig
      );

      res.status(response.status).json({
        service: serviceName,
        status: 'healthy',
        timestamp: new Date().toISOString(),
        responseTime: response.headers['x-response-time'] || 'unknown'
      });

    } catch (error) {
      logger.error('Health check proxy error', {
        service: serviceName,
        error: error.message
      });

      res.status(503).json({
        service: serviceName,
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error.message
      });
    }
  };
};

/**
 * Get proxy statistics
 */
const getProxyStats = async () => {
  const { getServiceStats } = __webpack_require__(1490);
  const stats = await getServiceStats();
  
  return {
    totalRoutes: Object.keys(config.routes).length,
    serviceStats: stats,
    proxyCache: {
      size: 0, // No cache in functional approach
      keys: []
    }
  };
};

module.exports = {
  createProxy,
  getServiceUrlWithHealthCheck,
  createRouteProxies,
  createHealthCheckProxy,
  getProxyStats
};

/***/ }),

/***/ 2305:
/***/ ((module) => {

"use strict";
module.exports = require("form-data");

/***/ }),

/***/ 2449:
/***/ ((module) => {

"use strict";
module.exports = require("pg");

/***/ }),

/***/ 2525:
/***/ ((module) => {

"use strict";
module.exports = require("helmet");

/***/ }),

/***/ 2683:
/***/ ((module) => {

/**
 * Max concurrent active gateway sessions per user.
 *
 * MAX_CONCURRENT_SESSIONS=0  → unlimited (limit disabled)
 * MAX_CONCURRENT_SESSIONS=3  → up to 3 devices/logins at once
 *
 * When unset, defaults to 1 (single active session / previous behavior).
 */

const DEFAULT_MAX_CONCURRENT_SESSIONS = 1;

const parseMaxConcurrentSessions = (raw) => {
  const value = String(raw).trim();
  if (!value) {
    throw new Error('MAX_CONCURRENT_SESSIONS is empty');
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid MAX_CONCURRENT_SESSIONS "${raw}". Set a non-negative integer (0 = unlimited, 1+ = limit).`
    );
  }
  return parseInt(value, 10);
};

let cachedMax;

const loadMaxConcurrentSessions = () => {
  const raw = process.env.MAX_CONCURRENT_SESSIONS;
  if (raw == null || String(raw).trim() === '') {
    return DEFAULT_MAX_CONCURRENT_SESSIONS;
  }
  return parseMaxConcurrentSessions(raw);
};

const getMaxConcurrentSessions = () => {
  if (cachedMax == null) {
    cachedMax = loadMaxConcurrentSessions();
  }
  return cachedMax;
};

/** False when MAX_CONCURRENT_SESSIONS=0 (unlimited concurrent logins). */
const isConcurrentSessionLimitEnabled = () => getMaxConcurrentSessions() > 0;

/** Reset cache (tests). */
const resetSessionConcurrencyCache = () => {
  cachedMax = undefined;
};

module.exports = {
  getMaxConcurrentSessions,
  isConcurrentSessionLimitEnabled,
  resetSessionConcurrencyCache,
  DEFAULT_MAX_CONCURRENT_SESSIONS
};


/***/ }),

/***/ 2703:
/***/ ((module) => {

"use strict";
module.exports = require("node-cron");

/***/ }),

/***/ 3201:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query, getStreamingClient } = __webpack_require__(6308);
const { ENDPOINT_LABELS } = __webpack_require__(9064);
const QueryStream = __webpack_require__(9755);




function normalizePath(endpoint = '') {
  let path = endpoint.trim().split('?')[0];

  // Normalize dynamic UUID or ID segments at the end, optionally followed by an action
  // Examples:
  //   /tbsiem/reportSchedule/<uuid>/pause   -> /tbsiem/reportSchedule
  //   /tbsiem/reportSchedule/<uuid>/resume  -> /tbsiem/reportSchedule
  //   /tbsiem/reportSchedule/<uuid>         -> /tbsiem/reportSchedule
  path = path.replace(/\/[0-9a-fA-F-]+(\/(pause|resume))?$/, '');

  return path;
}

function getEndpointLabel(method = '', endpoint = '') {
    const requestPath = (endpoint || '').trim().split('?')[0];
    const normalizedPath = normalizePath(endpoint);
    const methodKey = method.toUpperCase().trim();
    let lookupPath = normalizedPath;

    // Exact match first
    let key = `${methodKey} ${lookupPath}`;
    if (ENDPOINT_LABELS[key]) {
      return ENDPOINT_LABELS[key];
    }

    // Fallback: trim trailing dynamic segments until a base route matches.
    // Example: /tbsiem/indexManagement/policy/<id> -> /tbsiem/indexManagement/policy
    while (lookupPath.includes('/')) {
      lookupPath = lookupPath.replace(/\/[^/]+$/, '');
      if (!lookupPath) break;
      key = `${methodKey} ${lookupPath}`;
      if (ENDPOINT_LABELS[key]) {
        return ENDPOINT_LABELS[key];
      }
    }

    if (normalizedPath.startsWith('/api/')) {
      const fallbackKey = `${methodKey} /api/`;
      return ENDPOINT_LABELS[fallbackKey] || null;
    }

    // Match route labels that use Express-style params, e.g. /path/:id/action
    for (const [labelKey, label] of Object.entries(ENDPOINT_LABELS)) {
      if (!labelKey.startsWith(`${methodKey} `)) continue;
      const routePath = labelKey.slice(methodKey.length + 1);
      if (!routePath.includes(":")) continue;
      const matcher = new RegExp(
        `^${routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:[^/]+/g, "[^/]+")}$`,
      );
      if (matcher.test(requestPath)) {
        return label;
      }
    }

    return null;
}


function buildSummary(method = '', endpoint = '', statusCode = 0) {
  const label = getEndpointLabel(method, endpoint) || `${(method || '').toUpperCase()} ${(endpoint || '').trim()}`;
  const outcome = statusCode >= 200 && statusCode < 300 ? 'Success' : 'Failed';
  return `${label} - ${outcome} `;
}

const auditLogs = {};
// auditLogs.insertLog = async (payload = {}) => {
//     const {
//         userId = null,
//         username = null,
//         productId = null,
//         serviceName = null,
//         method = null,
//         endpoint = null,
//         statusCode = null,
//         ipAddress = null,
//         userAgent = null,
//         responseTimeMs = null,
//         metadata = {},
//         summary = null
//     } = payload;

//     const result = await query(
//         `
//         INSERT INTO cybersio_audit_logs
//         (user_id, username, product_id, service_name, method, endpoint, status_code,
//          ip_address, user_agent, response_time_ms, metadata, summary)
//         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
//         RETURNING *;
//         `,
//         [
//             userId,
//             username,
//             productId,
//             serviceName,
//             method,
//             endpoint,
//             statusCode,
//             ipAddress,
//             userAgent,
//             responseTimeMs,
//             metadata,
//             summary
//         ],
//         { isWrite: true }
//     );

//     return result.rows[0];
// };

auditLogs.getLogs = async (page, limit, search) => {
    const offset = page * limit;
    const result = await query(
        `
       SELECT *
        FROM cybersio_audit_logs 
        WHERE
        created_at::TEXT ILIKE $3 OR
        to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'DD/MM/YYYY, HH24:MI:SS') ILIKE $3 OR
        username ILIKE $3 OR
        service_name ILIKE $3 OR
        ip_address ILIKE $3 OR
        user_agent ILIKE $3 OR
        COALESCE(summary, '') ILIKE $3
        ORDER BY created_at DESC
        LIMIT $1 OFFSET $2;
        `,
        [limit, offset, `%${search}%`]
    );
    const totalResult = await query(
        `
        SELECT COUNT(*) FROM cybersio_audit_logs
        WHERE
        created_at::TEXT ILIKE $1 OR
        to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'DD/MM/YYYY, HH24:MI:SS') ILIKE $1 OR
        username ILIKE $1 OR
        service_name ILIKE $1 OR
        ip_address ILIKE $1 OR
        user_agent ILIKE $1 OR
        COALESCE(summary, '') ILIKE $1
        `,
        [`%${search}%`]
    );
    const pagination = {
        page,
        limit,
        total: parseInt(totalResult.rows[0].count),
        totalPages: Math.ceil(totalResult.rows[0].count / limit)
    }
    return { data: result.rows, pagination };

}


const DOWNLOAD_SQL = `
    SELECT 
        created_at,
        username,
        service_name,
        ip_address,
        summary
    FROM cybersio_audit_logs
    WHERE
        created_at::TEXT ILIKE $1 OR
        to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'DD/MM/YYYY, HH24:MI:SS') ILIKE $1 OR
        username ILIKE $1 OR
        service_name ILIKE $1 OR
        ip_address ILIKE $1 OR
        COALESCE(summary, '') ILIKE $1
    ORDER BY created_at DESC
`;

auditLogs.downloadLogsStream = async (search = "") => {
    const client = await getStreamingClient();
    const queryStream = new QueryStream(DOWNLOAD_SQL, [`%${search}%`]);
    const stream = client.query(queryStream);
    const release = () => client.release();
    stream.on("error", release);
    stream.on("end", release);
    return { stream, release };
};
module.exports = auditLogs;
module.exports.buildSummary = buildSummary;
module.exports.getEndpointLabel = getEndpointLabel;
module.exports.ENDPOINT_LABELS = ENDPOINT_LABELS; 

/***/ }),

/***/ 3266:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query, getStreamingClient } = __webpack_require__(6308);
const { ENDPOINT_LABELS } = __webpack_require__(9064);
const QueryStream = __webpack_require__(9755);




function normalizePath(endpoint = '') {
  let path = endpoint.trim().split('?')[0];

  // Normalize dynamic UUID or ID segments at the end, optionally followed by an action
  // Examples:
  //   /tbsiem/reportSchedule/<uuid>/pause   -> /tbsiem/reportSchedule
  //   /tbsiem/reportSchedule/<uuid>/resume  -> /tbsiem/reportSchedule
  //   /tbsiem/reportSchedule/<uuid>         -> /tbsiem/reportSchedule
  path = path.replace(/\/[0-9a-fA-F-]+(\/(pause|resume))?$/, '');

  return path;
}

function getEndpointLabel(method = '', endpoint = '') {
    const requestPath = (endpoint || '').trim().split('?')[0];
    const normalizedPath = normalizePath(endpoint);
    const methodKey = method.toUpperCase().trim();
    let lookupPath = normalizedPath;

    // Exact match first
    let key = `${methodKey} ${lookupPath}`;
    if (ENDPOINT_LABELS[key]) {
      return ENDPOINT_LABELS[key];
    }

    // Fallback: trim trailing dynamic segments until a base route matches.
    // Example: /tbsiem/indexManagement/policy/<id> -> /tbsiem/indexManagement/policy
    while (lookupPath.includes('/')) {
      lookupPath = lookupPath.replace(/\/[^/]+$/, '');
      if (!lookupPath) break;
      key = `${methodKey} ${lookupPath}`;
      if (ENDPOINT_LABELS[key]) {
        return ENDPOINT_LABELS[key];
      }
    }

    if (normalizedPath.startsWith('/api/')) {
      const fallbackKey = `${methodKey} /api/`;
      return ENDPOINT_LABELS[fallbackKey] || null;
    }

    // Match route labels that use Express-style params, e.g. /path/:id/action
    for (const [labelKey, label] of Object.entries(ENDPOINT_LABELS)) {
      if (!labelKey.startsWith(`${methodKey} `)) continue;
      const routePath = labelKey.slice(methodKey.length + 1);
      if (!routePath.includes(":")) continue;
      const matcher = new RegExp(
        `^${routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:[^/]+/g, "[^/]+")}$`,
      );
      if (matcher.test(requestPath)) {
        return label;
      }
    }

    return null;
}


function buildSummary(method = '', endpoint = '', statusCode = 0) {
  const label = getEndpointLabel(method, endpoint) || `${(method || '').toUpperCase()} ${(endpoint || '').trim()}`;
  const outcome = statusCode >= 200 && statusCode < 300 ? 'Success' : 'Failed';
  return `${label} - ${outcome} `;
}

const auditLogs = {};
auditLogs.insertLog = async (payload = {}) => {
    const {
        userId = null,
        username = null,
        productId = null,
        serviceName = null,
        method = null,
        endpoint = null,
        statusCode = null,
        ipAddress = null,
        userAgent = null,
        responseTimeMs = null,
        metadata = {},
        summary = null
    } = payload;

    const result = await query(
        `
        INSERT INTO cybersio_audit_logs
        (user_id, username, product_id, service_name, method, endpoint, status_code,
         ip_address, user_agent, response_time_ms, metadata, summary)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING *;
        `,
        [
            userId,
            username,
            productId,
            serviceName,
            method,
            endpoint,
            statusCode,
            ipAddress,
            userAgent,
            responseTimeMs,
            metadata,
            summary
        ],
        { isWrite: true }
    );

    return result.rows[0];
};

module.exports = auditLogs;
module.exports.buildSummary = buildSummary;
module.exports.getEndpointLabel = getEndpointLabel;
module.exports.ENDPOINT_LABELS = ENDPOINT_LABELS; 

/***/ }),

/***/ 3549:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const { body, param, query, validationResult } = __webpack_require__(7975);
const { asyncHandler } = __webpack_require__(6743);
const authIntegration = __webpack_require__(6621);
const logger = __webpack_require__(7484);
const { verifyToken } = __webpack_require__(6671);
const { requireLdapConfigured } = __webpack_require__(8176);
const {
  isLdapAuthConfigured,
  listLdapProvidersPublic,
  listLdapProvidersForDropdown
} = __webpack_require__(4412);

const router = express.Router();
const { enforceLicense, enforceLicenseSIEM, enforcePlatformProductLicense } = __webpack_require__(9438);
const { platformLicenseMiddleware } = __webpack_require__(6679);

const clientIpFromReq = (req) => {
  const forwardedForHeader = req.headers['x-forwarded-for'];
  if (typeof forwardedForHeader === 'string' && forwardedForHeader.trim()) {
    return forwardedForHeader.split(',')[0].trim();
  }
  return req.ip || undefined;
};

const sessionMetaFromReq = (req) => ({
  ipAddress: clientIpFromReq(req) || null,
  deviceInfo: req.get('user-agent') || null
});

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  return next();
};

// Add JSON parsing middleware specifically for auth routes
router.use(express.json({ limit: '10mb' }));

/**
 * Authentication Routes
 */

// Get all roles
router.get('/roles',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.getAllRoles();

    logger.info('All roles retrieved via gateway', {
      roleCount: result.roles?.length || 0
    });

    res.json(result);
  })
);

// Get all users
router.get('/users',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.getAllUsers();

    logger.info('All users retrieved via gateway', {
      userCount: result.users?.length || 0
    });

    res.json(result);
  })
);

// Get basic user info by username
router.get('/users/by-username/:username',
  [
    param('username').notEmpty().withMessage('Username is required')
  ],
  asyncHandler(async (req, res) => {
    const { username } = req.params;

    const result = await authIntegration.getUserBasicInfoByUsername(username);

    logger.info('User basic info retrieved via gateway', {
      username: result.user?.user_name,
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Update user by username (no auth required)
router.put('/users/by-username/:username',
  [
    param('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { username } = req.params;
    const { password } = req.body;

    console.log('PUT /users/by-username/:username password update request:', { username });

    const result = await authIntegration.updateUserByUsername(username, { password });

    logger.info('User password updated by username via gateway', {
      username,
      userId: result.user?.user_id,
      updatedBy: 'unauthenticated'
    });

    res.json(result);
  })
);


// Realm picker for login UI (public)
router.get('/sso/tbiam/realms',
  asyncHandler(async (req, res) => {
    const result = authIntegration.listKeycloakRealmsForSelection();
    res.json(result);
  })
);

// Get Keycloak SSO authorization URL (legacy)
router.get('/sso/tbiam/url',
  asyncHandler(async (req, res) => {
    const authUrl = authIntegration.getKeycloakAuthUrl();
    logger.info('Keycloak SSO URL generated');
    res.json({ authUrl, message: 'Keycloak SSO URL generated successfully' });
  })
);

// TB IAM login URL (frontend: GET/POST /sso/tbiam/login-url?realm=...)
router.get('/sso/tbiam/login-url',
  asyncHandler(async (req, res) => {
    const realm = req.query.realm;
    const redirectUri = req.query.redirect_uri || req.query.redirectUri;
    const payload = authIntegration.getKeycloakSsoLoginRedirect({ realm, redirectUri });
    res.json(payload);
  })
);

router.post('/sso/tbiam/login-url',
  asyncHandler(async (req, res) => {
    const realm = req.body.realm;
    const redirectUri = req.body.redirect_uri || req.body.redirectUri;
    const payload = authIntegration.getKeycloakSsoLoginRedirect({ realm, redirectUri });
    res.json(payload);
  })
);

// Browser OAuth redirect target (Keycloak → gateway → frontend with sso_pending)
router.get('/sso/tbiam/callback',
  asyncHandler(async (req, res) => {
    const code = req.query.code;
    if (!code) {
      return res.status(400).json({ success: false, message: 'Authorization code is required' });
    }
    const postLoginBase =
      process.env.IAM_POST_LOGIN_REDIRECT ||
      process.env.FRONTEND_URL ||
      'https://192.168.0.182:9007/cybersio';
    try {
      const kcOpts = { state: req.query.state };
      const result = await authIntegration.keycloakLogin(code, sessionMetaFromReq(req), kcOpts);
      const pendingId = authIntegration.storePendingSsoResult(result);
      const separator = postLoginBase.includes('?') ? '&' : '?';
      return res.redirect(
        `${postLoginBase}${separator}sso_pending=${encodeURIComponent(pendingId)}`
      );
    } catch (error) {
      logger.error('TB IAM SSO callback failed', {
        error: error.message,
        status: error.status || error.response?.status
      });
      const separator = postLoginBase.includes('?') ? '&' : '?';
      return res.redirect(`${postLoginBase}${separator}sso_error=1`);
    }
  })
);

// Keycloak SSO callback (SPA / AuthCallback POST)
router.post('/sso/tbiam/callback',
  [
    body('code').notEmpty().withMessage('Authorization code is required')
  ],
  asyncHandler(async (req, res) => {
    const { code } = req.body;
    
    const result = await authIntegration.keycloakLogin(code, sessionMetaFromReq(req));
    logger.info('Keycloak SSO login successful via gateway', {
      userId: result.user?.user_id,
      email: result.user?.user_email
    });
    res.json(result);
  })
);

// Finish browser SSO (frontend: GET/POST /sso/tbiam/complete?pending=...)
router.get('/sso/tbiam/complete',
  asyncHandler(async (req, res) => {
    const result = authIntegration.consumePendingSsoResult(req.query.pending);
    res.json(result);
  })
);

router.post('/sso/tbiam/complete',
  asyncHandler(async (req, res) => {
    const pending = req.body.pending ?? req.query.pending;
    const result = authIntegration.consumePendingSsoResult(pending);
    res.json(result);
  })
);

// Refresh Keycloak token
router.post('/sso/tbiam/refresh',
  [
    body('refreshToken').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;

    const result = await authIntegration.refreshKeycloakToken(refreshToken);

    logger.info('Keycloak token refreshed via gateway');

    res.json(result);
  })
);

// OIDC end-session URL for browser logout (frontend: GET logout-url)
router.get('/sso/tbiam/logout-url',
  asyncHandler(async (req, res) => {
    const postLogoutRedirectUri =
      req.query.post_logout_redirect_uri || req.query.postLogoutRedirectUri;
    const idTokenHint = req.query.id_token_hint || req.query.idTokenHint;
    const realm = req.query.realm;
    const payload = authIntegration.getKeycloakLogoutRedirectUrl({
      postLogoutRedirectUri,
      idTokenHint,
      realm
    });
    res.json(payload);
  })
);

router.post('/sso/tbiam/logout-url',
  asyncHandler(async (req, res) => {
    const postLogoutRedirectUri =
      req.body.post_logout_redirect_uri || req.body.postLogoutRedirectUri;
    const idTokenHint = req.body.id_token_hint || req.body.idTokenHint;
    const realm = req.body.realm;
    const payload = authIntegration.getKeycloakLogoutRedirectUrl({
      postLogoutRedirectUri,
      idTokenHint,
      realm
    });
    res.json(payload);
  })
);

// Keycloak SSO logout — revoke gateway session + Keycloak refresh token
router.post('/sso/tbiam/logout',
  asyncHandler(async (req, res) => {
    const refreshToken =
      req.body.refreshToken ||
      req.body.keycloakRefreshToken ||
      req.body.keycloak_refresh_token;
    const idTokenHint = req.body.idTokenHint || req.body.id_token_hint;
    const realm = req.body.realm;

    await authIntegration.revokeGatewaySessionFromAuthHeader(req.headers.authorization);

    const result = await authIntegration.keycloakLogout(refreshToken, {
      realm,
      idTokenHint
    });

    logger.info('Keycloak SSO logout via gateway', { realm: result.realm });

    res.json(result);
  })
);

// Keycloak ROPC (Resource Owner Password Credentials) login
router.post('/sso/tbiam/ropc',
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;

    const result = await authIntegration.keycloakRopcLogin(username, password, sessionMetaFromReq(req));

    console.log("result in ropc>>>>>>>", result);

    logger.info('Keycloak ROPC login successful via gateway', {
      username: result.user?.user_name,
      email: result.user?.user_email,
      tbpamTokenAvailable: !!result.tbpamToken
    });

    res.json(result);
  })
);

// User registration
router.post('/register',
  enforcePlatformProductLicense({ type: 'user' }),
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('user_contact').optional().isString().withMessage('User contact must be a string'),
    body('first_name').notEmpty().withMessage('First name is required'),
    body('last_name').notEmpty().withMessage('Last name is required'),
    body('user_active_status').optional().isBoolean().withMessage('User active status must be a boolean'),
    body('groups').optional().isArray().withMessage('Groups must be an array'),
    body('roles').optional().isArray().withMessage('Roles must be an array')
  ],
  asyncHandler(async (req, res) => {
    const {
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id
    } = req.body;
    console.log('req.body in register> ', req.body);

    try {
      const result = await authIntegration.registerUser({
        username,
        email,
        password,
        user_contact,
        first_name,
        last_name,
        user_active_status,
        groups,
        roles,
        admin_id: admin_id || null,
        ...sessionMetaFromReq(req)
      });

      logger.info('User registered via gateway', {
        email,
        username,
        userId: result.user?.user_id
      });

      res.status(201).json(result);
    } catch (error) {
      if (
        error.code === 'ADMIN_LICENSE_LIMIT_EXCEEDED'
        || error.code === 'USER_LICENSE_LIMIT_EXCEEDED'
      ) {
        return res.status(error.status || 403).json({
          success: false,
          message: error.message
        });
      }

      throw error;
    }
  })
);

/**
 * Login dropdown: list AD/LDAP providers (public, no auth).
 * Use returned id as ldapProviderId on POST /api/auth/login when useLdap=true.
 */
router.get(
  '/ldap-providers',
  asyncHandler((req, res) => {
    const providers = listLdapProvidersForDropdown();
    res.json({
      success: true,
      enabled: providers.length > 0,
      multiProvider: providers.length > 1,
      providers
    });
  })
);

// LDAP availability (no credentials) — extended detail for admin/diagnostics
router.get(
  '/ldap-status',
  asyncHandler((req, res) => {
    const providers = listLdapProvidersPublic();
    const enabled = providers.length > 0;

    res.json({
      success: true,
      ldap: {
        enabled,
        multiProvider: providers.length > 1,
        providers,
        /** @deprecated Use ldap.providers; kept for single-provider clients */
        authMode: providers[0]?.authMode || null,
        defaultRole: providers[0]?.defaultRole || null,
        useGroupRoleMapping: providers[0]?.useGroupRoleMapping ?? false,
        hasRoleMapping: providers[0]?.hasRoleMapping ?? false
      }
    });
  })
);

// User login — local by default; set useLdap: true for Active Directory / LDAP
router.post('/login',
  [
    body().custom((_, { req }) => {
      const hasUsername = String(req.body.username || '').trim();
      const hasEmail = String(req.body.email || '').trim();
      if (!hasUsername && !hasEmail) {
        throw new Error('Username or email is required');
      }
      return true;
    }),
    body('email')
      .optional()
      .if((value) => value && String(value).includes('@'))
      .isEmail()
      .withMessage('Invalid email format'),
    body('ldapProviderId')
      .optional()
      .trim()
      .isLength({ min: 1, max: 64 })
      .matches(/^[a-z0-9][a-z0-9_-]*$/)
      .withMessage('ldapProviderId must be a lowercase slug (a-z, 0-9, _, -)'),
    body('username')
      .optional()
      .trim()
      .isLength({ max: 64 })
      .matches(/^[a-zA-Z0-9._@+-]+$/)
      .withMessage('Username contains invalid characters'),
    body('password')
      .notEmpty()
      .withMessage('Password is required')
      .isLength({ max: 256 })
      .withMessage('Password exceeds maximum length'),
    body('guacTotp').optional(),
    body('guac-totp').optional()
  ],
  validateRequest,
  platformLicenseMiddleware(),
  asyncHandler(async (req, res) => {
    const { email, password, useLdap, username, ldapProviderId, guacTotp: guacTotpCamel } = req.body;
    // Local login resolves by user_name; email is optional (username-only is supported).
    const loginUsername = useLdap
      ? username
      : (username || email);
    const guacTotpRaw = req.body['guac-totp'] ?? guacTotpCamel;
    const guacTotp =
      guacTotpRaw == null || String(guacTotpRaw).trim() === ''
        ? undefined
        : String(guacTotpRaw).trim();

    const forwardedForHeader = req.headers['x-forwarded-for'];
    const tbpamForwardedFor =
      (typeof forwardedForHeader === 'string' && forwardedForHeader.split(',')[0].trim()) ||
      req.ip ||
      undefined;

    const result = await authIntegration.loginUser({
      username: loginUsername,
      email,
      password,
      useLdap,
      ldapProviderId,
      guacTotp,
      tbpamForwardedFor,
      ...sessionMetaFromReq(req)
    });

    logger.info('User logged in via gateway', {
      email,
      userId: result.user?.user_id,
      tbpamTokenAvailable: !!result.tbpamToken
    });

    res.json(result);
  })
);

// User logout
// router.post('/logout',
//   [
//     body('token').optional().isString().withMessage('Token must be a string')
//   ],
//   asyncHandler(async (req, res) => {
//     const token = req.body.token || req.headers.authorization?.replace('Bearer ', '');

//     if (!token) {
//       return res.status(400).json({
//         error: 'Token is required',
//         code: 'TOKEN_REQUIRED'
//       });
//     }

//     const result = await authIntegration.logoutUser(token);

//     logger.info('User logged out via gateway');

//     res.json(result);
//   })
// );

router.post('/logout',
  verifyToken,
  asyncHandler(async (req, res) => {
    await authIntegration.revokeUserSession(
      req.user.userId,
      req.user.sessionId,
      req.user.accountType || 'local'
    );
    res.json({
      message: 'Logout successful'
    });
  })
);

// Refresh authentication token
router.post('/refresh-token',
  [
    body('token').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { token } = req.body;

    // Get token from Authorization header
    const authToken = req.headers.authorization?.replace('Bearer ', '');
    if (!authToken) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.refreshToken(token, authToken);

    logger.info('Token refreshed via gateway', {
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Change password
router.post('/change-password',
  [
    body('oldPassword').notEmpty().withMessage('Old password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
  ],
  asyncHandler(async (req, res) => {
    const { oldPassword, newPassword } = req.body;

    // Get user from token (assuming middleware extracts user)
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.changePassword(token, oldPassword, newPassword);

    logger.info('Password changed via gateway', {
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Update user status
router.patch('/:userId/status',
  // [
  //   param('userId').isUUID().withMessage('Valid user ID is required'),
  //   body('status').isInt({ min: 0, max: 1 }).withMessage('Status must be 0 or 1')
  // ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { status } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.updateUserStatus(userId, status, token);

    logger.info('User status updated via gateway', {
      userId,
      status,
      updatedBy: 'user'
    });

    res.json(result);
  })
);

// Update user
router.put('/:userId',
  [
    param('userId').isUUID().withMessage('VaSlid user ID is required'),
    body('username').optional().isString().withMessage('Username must be a string'),
    body('email').optional().isEmail().withMessage('Valid email is required'),
    body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('roles').optional().isArray().withMessage('Roles must be an array'),
    body('user_active_status').optional().isBoolean().withMessage('User active status must be a boolean'),
    body('user_contact').optional().isString().withMessage('User contact must be a string'),
    body('first_name').optional().isString().withMessage('First name must be a string'),
    body('last_name').optional().isString().withMessage('Last name must be a string'),
    body('groups').optional().isArray().withMessage('Groups must be an array')
  ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const {
      username,
      email,
      password,
      roles,
      user_active_status,
      user_contact,
      first_name,
      last_name,
      groups
    } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const userData = {
      username,
      email,
      password,
      roles,
      user_active_status,
      user_contact,
      first_name,
      last_name,
      groups
    };

    // Remove undefined values
    Object.keys(userData).forEach(key => {
      if (userData[key] === undefined) {
        delete userData[key];
      }
    });

    const result = await authIntegration.updateUser(userId, userData, token);

    logger.info('User updated via gateway', {
      userId,
      username,
      email,
      updatedBy: 'user'
    });

    res.json(result);
  })
);

router.get('/current-user',
  verifyToken,
  asyncHandler(async (req, res) => {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED',
        message: 'Access token required'
      });
    }
    try {
      const result = await authIntegration.getCurrentUser(authHeader);
      res.json({
        ...result,
        data: result.user
      });
      logger.info('Current user retrieved via gateway', {
        userId: result.user?.user_id,
        email: result.user?.user_email
      });
    } catch (error) {
      const status = error.status || 401;
      res.status(status).json({
        success: false,
        message: error.message || 'Invalid or expired token'
      });
    }
  })
);

// Delete user
router.delete('/:userId',
  [
    param('userId').isUUID().withMessage('Valid user ID is required'),
    body('roles').optional().isArray().withMessage('Roles must be an array')
  ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { roles } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.deleteUser(userId, roles, token);

    logger.info('User deleted via gateway', {
      userId,
      deletedBy: 'user'
    });

    res.json(result);
  })
);

module.exports = router;


/***/ }),

/***/ 3556:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const thirdPartyRoutes = express.Router();
const { getPrimaryDatabase } = __webpack_require__(4929);
thirdPartyRoutes.use(express.json());

// Create a new third-party URL
thirdPartyRoutes.post('/', async (req, res) => {
  try {
    const { name, url } = req.body;

    // Validate request data (name and URL are required)
    if (!name || !url) {
      return res.status(400).json({ error: 'Name and URL are required' });
    }

    // Check if the name already exists in the database
    const pool = await getPrimaryDatabase();
    const checkNameQuery = 'SELECT * FROM third_party_urls WHERE name = $1';
    const checkResult = await pool.query(checkNameQuery, [name]);

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Name must be unique' });
    }

    // Insert the new third-party URL into the database
    const insertQuery = 'INSERT INTO third_party_urls (name, url) VALUES ($1, $2) RETURNING *';
    const result = await pool.query(insertQuery, [name, url]);

    // Return the newly created third-party URL
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all third-party URLs
thirdPartyRoutes.get('/', async (req, res) => {
  try {
    const pool = await getPrimaryDatabase();
    const result = await pool.query(
      'SELECT * FROM third_party_urls ORDER BY created_at DESC'
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error querying third-party URLs:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get a specific third-party URL by ID
thirdPartyRoutes.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPrimaryDatabase();
    const result = await pool.query('SELECT * FROM third_party_urls WHERE id = $1', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error querying third-party URL by ID:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Update an existing third-party URL by ID
thirdPartyRoutes.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, url } = req.body;

  // Validate request data
  if (!name || !url) {
    return res.status(400).json({ error: 'Name and URL are required' });
  }

  try {
    const pool = await getPrimaryDatabase();
    
    // Check if the name already exists in the database
    const checkNameQuery = 'SELECT * FROM third_party_urls WHERE name = $1 AND id != $2';
    const checkResult = await pool.query(checkNameQuery, [name, id]);

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Name must be unique' });
    }

    // Update the existing third-party URL
    const updateQuery = 'UPDATE third_party_urls SET name = $1, url = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *';
    const result = await pool.query(updateQuery, [name, url, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error updating third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete a specific third-party URL by ID
thirdPartyRoutes.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPrimaryDatabase();
    
    // Delete the third-party URL
    const deleteQuery = 'DELETE FROM third_party_urls WHERE id = $1 RETURNING *';
    const result = await pool.query(deleteQuery, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json({ message: 'URL deleted successfully' });
  } catch (error) {
    console.error('Error deleting third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = thirdPartyRoutes;


/***/ }),

/***/ 3921:
/***/ ((module) => {

/**
 * Map LDAP directory attributes to platform user fields.
 *
 * sAMAccountName -> username
 * cn           -> full_name (split into first/last)
 * mail         -> email (with fallbacks — many AD users have no mail)
 * memberOf     -> groups
 * department   -> department
 * title        -> designation
 */

const ADS_UF_ACCOUNTDISABLE = 0x0002;

const firstArrayValue = (value) => {
  if (value == null) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
};

const allArrayValues = (value) => {
  if (value == null) return [];
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return [String(value)];
};

const splitFullName = (cn) => {
  if (!cn) return { first_name: null, last_name: null };
  const parts = String(cn).trim().split(/\s+/);
  if (parts.length === 1) {
    return { first_name: parts[0], last_name: null };
  }
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(' ')
  };
};

const extractGroupNamesFromMemberOf = (memberOf) => {
  return allArrayValues(memberOf).map((dn) => {
    const match = String(dn).match(/CN=([^,]+)/i);
    return match ? match[1] : dn;
  });
};

const isAccountDisabled = (entry) => {
  const uac = firstArrayValue(entry.useraccountcontrol ?? entry.userAccountControl);
  if (uac == null) return false;
  const flags = parseInt(uac, 10);
  return Number.isFinite(flags) && (flags & ADS_UF_ACCOUNTDISABLE) === ADS_UF_ACCOUNTDISABLE;
};

const emailFromProxyAddresses = (proxyAddresses) => {
  for (const addr of allArrayValues(proxyAddresses)) {
    const lower = String(addr).toLowerCase();
    if (lower.startsWith('smtp:')) {
      const email = addr.slice(5).trim();
      if (email.includes('@')) return email.toLowerCase();
    }
  }
  return null;
};

const emailFromUpn = (upn) => {
  if (!upn) return null;
  const value = String(upn).trim();
  return value.includes('@') ? value.toLowerCase() : null;
};

/**
 * Resolve platform username from LDAP entry + optional login id.
 */
const resolveUsername = (entry, loginUsername) => {
  const sam = firstArrayValue(entry.samaccountname ?? entry.sAMAccountName);
  if (sam) return String(sam).trim();

  if (loginUsername) return String(loginUsername).trim();

  const upn = firstArrayValue(entry.userprincipalname ?? entry.userPrincipalName);
  if (upn && String(upn).includes('@')) {
    return String(upn).split('@')[0].trim();
  }

  return null;
};

/**
 * Resolve email — AD often omits mail; use UPN, proxyAddresses, or synthetic.
 */
const resolveEmail = (entry, username, emailDomain) => {
  const mail = firstArrayValue(entry.mail);
  if (mail && String(mail).includes('@')) {
    return String(mail).trim().toLowerCase();
  }

  const upnEmail = emailFromUpn(
    firstArrayValue(entry.userprincipalname ?? entry.userPrincipalName)
  );
  if (upnEmail) return upnEmail;

  const proxyEmail = emailFromProxyAddresses(
    entry.proxyaddresses ?? entry.proxyAddresses
  );
  if (proxyEmail) return proxyEmail;

  if (username && emailDomain) {
    return `${String(username).trim().toLowerCase()}@${emailDomain.toLowerCase()}`;
  }

  return null;
};

const mapLdapEntryToUser = (entry, options = {}) => {
  const { loginUsername, emailDomain } = options;
  const username = resolveUsername(entry, loginUsername);
  const email = resolveEmail(entry, username, emailDomain);
  const cn = firstArrayValue(entry.cn);
  const { first_name, last_name } = splitFullName(cn);
  const memberOf = entry.memberof ?? entry.memberOf;
  const groups = extractGroupNamesFromMemberOf(memberOf);

  return {
    username: username || null,
    email: email || null,
    full_name: cn ? String(cn) : null,
    first_name,
    last_name,
    department: firstArrayValue(entry.department)
      ? String(firstArrayValue(entry.department))
      : null,
    designation: firstArrayValue(entry.title)
      ? String(firstArrayValue(entry.title))
      : null,
    groups,
    ldap_dn: entry.dn || null,
    disabled: isAccountDisabled(entry)
  };
};

module.exports = {
  mapLdapEntryToUser,
  resolveUsername,
  resolveEmail,
  extractGroupNamesFromMemberOf,
  isAccountDisabled
};


/***/ }),

/***/ 4236:
/***/ ((module) => {

"use strict";
module.exports = require("console");

/***/ }),

/***/ 4383:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const axios = __webpack_require__(8938);
const dotenv = __webpack_require__(818);
const https = __webpack_require__(5692);
const crypto = __webpack_require__(6982);
const logger = __webpack_require__(7484);
const notificationEngine = __webpack_require__(5378);

dotenv.config();

const priorityForSource = (source) => {
  switch (source) {
    case 'SIEM':
    case 'UEBA':
      return process.env.NOTIFICATION_ENGINE_EMAIL_PRIORITY || 'high';
    default:
      return 'normal';
  }
};

const dispatchEmail = async ({ to, subject, html, source = 'SYSTEM', priority }) =>
  notificationEngine.sendEmail({
    to,
    subject,
    html,
    priority: priority ?? priorityForSource(source),
  });

const verifyEmailConnection = async () => {
  if (!notificationEngine.isConfigured()) {
    logger.error(
      'Notification engine not configured (NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY required)'
    );
    return false;
  }
  logger.info('Notification engine configured for email and SMS delivery');
  return true;
};

const dispatchSms = async ({ to, message }) =>
  notificationEngine.sendSms({ to, message });

/**
 * Send SMS via Notification Engine.
 * Set SMS_ENABLED=true and provide `to` or ALERT_SMS_RECIPIENT in .env.
 * @param {{ to?: string|string[], message: string }} smsContent
 */
const sendSmsNotification = async (smsContent) => {
  try {
    if (process.env.SMS_ENABLED !== 'true') {
      logger.info('SMS disabled via SMS_ENABLED environment configuration');
      return { success: false, reason: 'disabled' };
    }

    const to = smsContent?.to ?? process.env.ALERT_SMS_RECIPIENT;
    const message = smsContent?.message;

    if (!to || !message) {
      throw new Error('SMS requires recipient (to or ALERT_SMS_RECIPIENT) and message');
    }

    const result = await dispatchSms({ to, message });

    logger.info('SMS notification sent', { transport: 'engine' });
    return result;
  } catch (error) {
    logger.error('Error sending SMS notification', { error: error.message });
    return { success: false, error: error.message };
  }
};

/**
 * Send email notification via Notification Engine.
 * @param {Object} emailContent - { to, subject, html }
 * @param {string} source - 'UEBA' | 'SIEM' | 'SYSTEM'
 */
const sendEmailNotification = async (emailContent, source = 'SYSTEM') => {
  try {
    let emailEnabled = false;

    switch (source) {
      case 'UEBA':
        emailEnabled = process.env.EMAIL_UEBA_ENABLED === 'true';
        break;
      case 'SIEM':
        emailEnabled = process.env.EMAIL_SIEM_ENABLED === 'true';
        break;
      default:
        emailEnabled = false;
    }

    if (!emailEnabled) {
      logger.info(`Email disabled for ${source} via environment configuration`);
      return { success: false, reason: 'disabled' };
    }

    if (!emailContent?.to || !emailContent?.subject || !emailContent?.html) {
      throw new Error('Invalid email content provided');
    }

    const result = await dispatchEmail({
      to: emailContent.to,
      subject: emailContent.subject,
      html: emailContent.html,
      source,
    });

    logger.info('Email notification sent', { source, transport: 'engine' });
    return result;
  } catch (error) {
    logger.error('Error sending email notification', { source, error: error.message });
    return { success: false, error: error.message };
  }
};

const createITSMTicket = async (data, source = 'SYSTEM') => {
  let integrationEnabled = false;

  switch (source) {
    case 'UEBA':
      integrationEnabled = process.env.TBITSM_UEBA_INTEGRATION === 'true';
      break;
    case 'SIEM':
      integrationEnabled = process.env.TBITSM_SIEM_INTEGRATION === 'true';
      break;
    default:
      integrationEnabled = false;
  }

  if (!integrationEnabled) {
    logger.info(`ITSM ticket creation disabled for ${source}`);
    return { success: false, reason: 'disabled' };
  }

  if (!data) {
    throw new Error('Invalid data provided for ITSM ticket creation');
  }

  try {
    let description = '';
    let title = '';
    let priority = 'Medium';

    switch (source) {
      case 'UEBA':
        title = 'UEBA High Risk Activity Alert';
        description = `UEBA Activity detected:
  Event Type: ${data.exceededAttributes}
  Risk Score: ${data.values[0]}%
  Agent ID: ${data.source_id[0]}
  Agent Name: ${data.source_id[1]}
  Timestamp: ${data.time}`;
        priority = 'High';
        break;

      case 'SIEM': {
        const ruleLevel = parseInt(data.rule_level, 10) || 0;
        if (ruleLevel >= 14) {
          priority = 'Critical';
        } else if (ruleLevel >= 10) {
          priority = 'High';
        } else if (ruleLevel >= 6) {
          priority = 'Medium';
        } else {
          priority = 'Low';
        }

        title = `Critical Alert: Rules with Level ${process.env.SIEM_RULE_LEVEL} or Above Detected`;
        description = `Critical Alerts with level ${process.env.SIEM_RULE_LEVEL} or above:
  Agent IP: ${data.agent_ip || 'N/A'}
  Agent Name: ${data.agent_name || 'N/A'}
  Agent ID: ${data.agent_id || 'N/A'}
  Description: ${data.rule_description || 'N/A'}
  Rule Id: ${data.rule_id || 'N/A'}
  Rule Level: ${data.rule_level || 'N/A'}
  Timestamp: ${data.timestamp || 'N/A'}
  Priority: ${priority}`;
        break;
      }

      default:
        title = 'System Generated Alert';
        description = `System Alert: ${JSON.stringify(data, null, 2)}`;
        priority = 'Medium';
    }

    const requiredEnvVars = [
      'TBITSM_USERNAME',
      'TBITSM_PASSWORD',
      'ITSM_BASE_URL',
      'ITSM_VERSION',
    ];

    const missingVars = requiredEnvVars.filter((varName) => !process.env[varName]);
    if (missingVars.length > 0) {
      throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
    }

    const timestamp = Date.now();
    const randomString = crypto.randomBytes(4).toString('hex');
    const alarmId = `${source}_${timestamp}_${randomString}`;

    const functionalciId = process.env.TBITSM_FUNCTIONALCI_ID || '';
    let functionalcisList = [];

    if (functionalciId) {
      if (functionalciId.toUpperCase().includes('SELECT')) {
        functionalcisList = [{ functionalci_id: functionalciId }];
      } else {
        functionalcisList = [{
          functionalci_id: `SELECT FunctionalCI WHERE name='${functionalciId}'`,
        }];
      }
    }

    const ticketData = {
      operation: 'core/create',
      comment: 'Automatically Created Incident',
      class: 'Incident',
      output_fields: '*',
      fields: {
        origin: 'system_generated',
        org_id: process.env.TBITSM_ORG_ID,
        caller_id: process.env.TBITSM_CALLER_ID || '0',
        title,
        description,
        Alarm_ID: alarmId,
        functionalcis_list: functionalcisList,
      },
    };

    const auth = Buffer.from(
      `${process.env.TBITSM_USERNAME}:${process.env.TBITSM_PASSWORD}`
    ).toString('base64');

    const httpsAgent = new https.Agent({ rejectUnauthorized: false });

    const response = await axios({
      method: 'post',
      url: `${process.env.ITSM_BASE_URL}/tbitsm/webservices/rest.php`,
      params: {
        version: `${process.env.ITSM_VERSION || '1.0'}`,
        json_data: JSON.stringify(ticketData),
      },
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      httpsAgent,
    });

    if (!response.data) {
      throw new Error('Empty response from ITSM service');
    }

    logger.info(`ITSM ticket created for ${source}`);
    return { success: true, response: response.data };
  } catch (error) {
    logger.error(`Error creating ITSM ticket for ${source}`, { error: error.message });
    return { success: false, error: error.message };
  }
};

const sendLicenseAlertEmail = async ({
  customerName = 'Customer',
  productName,
  daysLeft = 0,
  type,
}) => {
  const product = productName || 'CyberSIO';
  logger.info('License email triggered', { customerName, productName: product, daysLeft, type });

  try {
    const toEmail = process.env.LICENSE_EMAIL;

    if (!toEmail) {
      throw new Error('LICENSE_EMAIL is not configured in .env');
    }

    let subject = '';
    let html = '';

    if (type === 'warning') {
      subject = `Reminder: ${product} License Expiring in ${daysLeft} Day(s)`;
      html = `
          <p>Dear ${customerName},</p>
          <p>Your <strong>${product}</strong> license will expire in
          <strong>${daysLeft} day(s)</strong>.</p>
          <p>Please renew your license before expiry to avoid service disruption.</p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else if (type === 'grace') {
      subject = `Action Required: ${product} License in Grace Period (${daysLeft} Day(s) Remaining)`;
      html = `
          <p>Dear ${customerName},</p>
          <p>Your <strong>${product}</strong> license has expired.</p>
          <p>
            The platform is currently in <strong>restricted mode</strong>.
            Backend services are running, but <strong>UI access is disabled</strong>.
          </p>
          <p>
            Please upgrade your license within
            <strong>${daysLeft} day(s)</strong> to restore full platform access.
          </p>
          <p style="color:red;">
            Failure to upgrade within the grace period will result in complete service shutdown.
          </p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else if (type === 'final') {
      subject = `${product} Services Stopped – License Upgrade Required`;
      html = `
          <p>Dear ${customerName},</p>
          <p>
            As your <strong>${product}</strong> license was not upgraded within the
            <strong>7-day grace period</strong>,
            backend and platform services have been stopped.
          </p>
          <p>To resume services, please upgrade your license immediately.</p>
          <p>For assistance, contact CyberSIO support or sales team.</p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else {
      throw new Error(`Invalid license email type: ${type}`);
    }

    const result = await dispatchEmail({
      to: toEmail,
      subject,
      html,
      source: 'LICENSE',
      priority: 'high',
    });

    logger.info(`License email sent to ${toEmail}`, { type, productName: product });
    return result;
  } catch (error) {
    logger.error('License email failed', { error: error.message });
    return { success: false, error: error.message };
  }
};

module.exports = {
  sendEmailNotification,
  sendSmsNotification,
  createITSMTicket,
  verifyEmailConnection,
  sendLicenseAlertEmail,
  notificationEngine,
};


/***/ }),

/***/ 4409:
/***/ ((module) => {

/**
 * Normalize service base URLs from env: a single URL, a JSON array of URLs (first wins),
 * or values wrapped in extra quotes from dotenv.
 */
function parseServiceBaseUrl(raw, fallback) {
  if (raw == null || String(raw).trim() === '') {
    return fallback;
  }
  let s = String(raw).trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr) && arr.length > 0 && arr[0]) {
        return String(arr[0])
          .trim()
          .replace(/\/$/, '');
      }
    } catch (e) {
      // fall through
    }
  }
  return s.replace(/\/$/, '');
}

module.exports = { parseServiceBaseUrl };


/***/ }),

/***/ 4412:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

/**
 * LDAP configuration from environment variables only (never stored in Postgres).
 *
 * Single AD (legacy): LDAP_URL, LDAP_BIND_*, LDAP_BASE_DN, ...
 *
 * Multiple AD: LDAP_CONFIGS JSON array in .env, e.g.
 *   [{"name":"India AD","url":"ldap://...","bindDN":"reader@india.company.com",
 *     "bindPassword":"***","searchBase":"DC=india,DC=company,DC=com",
 *     "userFilter":"(sAMAccountName={{username}})"}]
 *
 * Alias: LDAP_PROVIDERS (same shape; also supports explicit "id" per entry).
 */

const logger = __webpack_require__(7484);

const DEFAULT_PROVIDER_ID = 'default';
let cachedProviders = null;

const parseBoolean = (value, defaultValue = false) => {
  if (value == null || String(value).trim() === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
};

const parsePositiveInt = (value, fallback) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeAuthMode = (raw) => {
  const mode = String(raw || 'service').trim().toLowerCase();
  return mode === 'direct' ? 'direct' : 'service';
};

const normalizeProviderId = (raw) => {
  const id = String(raw || '').trim().toLowerCase();
  if (!id || !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(id)) {
    return null;
  }
  return id;
};

/** "India AD" -> "india-ad" (used as ldapProviderId when id is omitted) */
const slugFromName = (name) => {
  const slug = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalizeProviderId(slug);
};

/**
 * Map LDAP_CONFIGS entry (bindDN, searchBase, bindPassword, ...) to internal provider shape.
 */
const normalizeLdapConfigEntry = (entry) => {
  const providerId = normalizeProviderId(entry?.id) || slugFromName(entry?.name);
  if (!providerId) return null;

  const bindRaw = (entry.bindDN || entry.bindDn || entry.bindUpn || entry.bind_upn || '').trim();
  const bindUpn = bindRaw.includes('@') ? bindRaw : '';
  const bindDn = bindRaw && !bindRaw.includes('@') ? bindRaw : '';
  const searchBase = (
    entry.searchBase ||
    entry.search_base ||
    entry.baseDn ||
    entry.base_dn ||
    ''
  ).trim();

  const loginDomains = [];
  if (Array.isArray(entry.loginDomains)) {
    loginDomains.push(...entry.loginDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean));
  } else if (bindUpn.includes('@')) {
    loginDomains.push(bindUpn.split('@').pop().toLowerCase());
  }

  const globalDefaults = {
    authMode: process.env.LDAP_AUTH_MODE,
    timeoutMs: process.env.LDAP_TIMEOUT,
    tlsRejectUnauthorized: process.env.LDAP_SSL_VALIDATE,
    defaultRole: process.env.LDAP_DEFAULT_ROLE,
    useGroupRoleMapping: process.env.LDAP_USE_GROUP_ROLE_MAPPING,
    roleMapping: parseRoleMappingFromEnv(),
    rolePriority: parseRolePriorityFromEnv(),
    groupFilter: process.env.LDAP_GROUP_FILTER,
    userSyncFilter: process.env.LDAP_USER_SYNC_FILTER,
    groupSyncFilter: process.env.LDAP_GROUP_SYNC_FILTER
  };

  return {
    providerId,
    source: {
      id: providerId,
      name: entry.name || providerId,
      enabled: entry.enabled !== false,
      url: entry.url,
      bindDn,
      bindUpn,
      bindPassword: entry.bindPassword || entry.bind_password,
      bindPasswordEnv: entry.bindPasswordEnv || entry.bind_password_env,
      baseDn: searchBase,
      userSearchBase: entry.userSearchBase || entry.user_search_base || searchBase,
      groupSearchBase: entry.groupSearchBase || entry.group_search_base || searchBase,
      userFilter: entry.userFilter || entry.user_filter,
      userDomain: entry.userDomain || entry.user_domain,
      netbiosDomain: entry.netbiosDomain || entry.netbios_domain,
      emailDomain: entry.emailDomain || entry.email_domain,
      loginDomains,
      ...globalDefaults,
      authMode: entry.authMode || entry.auth_mode || globalDefaults.authMode,
      userDomain: entry.userDomain || entry.user_domain || process.env.LDAP_USER_DOMAIN,
      emailDomain:
        entry.emailDomain ||
        entry.email_domain ||
        process.env.LDAP_EMAIL_DOMAIN ||
        process.env.LDAP_USER_DOMAIN,
      defaultRole: entry.defaultRole || globalDefaults.defaultRole,
      useGroupRoleMapping:
        entry.useGroupRoleMapping != null
          ? entry.useGroupRoleMapping
          : globalDefaults.useGroupRoleMapping
    }
  };
};

const parseRoleMappingValue = (raw) => {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    const mapping = JSON.parse(String(raw));
    if (mapping && typeof mapping === 'object' && !Array.isArray(mapping)) {
      return mapping;
    }
  } catch (error) {
    logger.error('Invalid LDAP role mapping JSON', { error: error.message });
  }
  return {};
};

const parseRoleMappingFromEnv = () => parseRoleMappingValue(process.env.LDAP_ROLE_MAPPING);

const parseRolePriorityValue = (raw) => {
  if (raw && String(raw).trim()) {
    return String(raw)
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
  }
  return [
    'super_admin',
    'admin',
    'Admin',
    'SOC Manager',
    'L2 Analyst',
    'L1 Analyst',
    'user'
  ];
};

const parseRolePriorityFromEnv = () => parseRolePriorityValue(process.env.LDAP_ROLE_PRIORITY);

const bindPasswordEnvKeyForId = (providerId) =>
  `LDAP_BIND_PASSWORD_${String(providerId).toUpperCase().replace(/-/g, '_')}`;

const resolveBindPassword = (providerId, source = {}) => {
  if (source.bindPasswordEnv) {
    const fromEnv = process.env[String(source.bindPasswordEnv).trim()];
    if (fromEnv) return fromEnv;
  }
  if (source.bindPassword) return String(source.bindPassword);
  const keyed = process.env[bindPasswordEnvKeyForId(providerId)];
  if (keyed) return keyed;
  if (providerId === DEFAULT_PROVIDER_ID) {
    return process.env.LDAP_BIND_PASSWORD || process.env.LDAP_PASSWORD || '';
  }
  return '';
};

const buildConfigFromSource = (providerId, source = {}, defaults = {}) => {
  const bindDn = (source.bindDn || defaults.bindDn || '').trim();
  const bindUpn = (source.bindUpn || defaults.bindUpn || '').trim();
  const authMode = normalizeAuthMode(source.authMode ?? defaults.authMode);
  const userDomain = (source.userDomain || defaults.userDomain || '').trim();
  const netbiosDomain = (source.netbiosDomain || defaults.netbiosDomain || '').trim();

  return {
    id: providerId,
    name: (source.name || defaults.name || providerId).trim(),
    enabled: source.enabled !== false && defaults.enabled !== false,
    loginDomains: Array.isArray(source.loginDomains)
      ? source.loginDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
      : [],
    authMode,
    url: (source.url || defaults.url || '').trim(),
    bindDn,
    bindUpn,
    bindIdentity: bindUpn || bindDn,
    bindPassword: resolveBindPassword(providerId, source),
    userDomain,
    netbiosDomain,
    baseDn: (source.baseDn || defaults.baseDn || '').trim(),
    userSearchBase: (source.userSearchBase || defaults.userSearchBase || '').trim(),
    groupSearchBase: (source.groupSearchBase || defaults.groupSearchBase || '').trim(),
    userFilter: source.userFilter || defaults.userFilter || '(sAMAccountName={{username}})',
    groupFilter: source.groupFilter || defaults.groupFilter || '(objectClass=group)',
    userSyncFilter:
      source.userSyncFilter ||
      defaults.userSyncFilter ||
      '(&(objectClass=user)(objectCategory=person))',
    groupSyncFilter:
      source.groupSyncFilter ||
      source.groupFilter ||
      defaults.groupSyncFilter ||
      defaults.groupFilter ||
      '(objectClass=group)',
    timeoutMs: parsePositiveInt(
      source.timeoutMs ?? source.timeout ?? defaults.timeoutMs,
      5000
    ),
    tlsRejectUnauthorized: parseBoolean(
      source.tlsRejectUnauthorized ?? source.sslValidate ?? defaults.tlsRejectUnauthorized,
      true
    ),
    defaultRole: (source.defaultRole || defaults.defaultRole || 'user').trim(),
    useGroupRoleMapping: parseBoolean(
      source.useGroupRoleMapping ?? defaults.useGroupRoleMapping,
      false
    ),
    emailDomain: (
      source.emailDomain ||
      defaults.emailDomain ||
      userDomain ||
      ''
    ).trim(),
    roleMapping: parseRoleMappingValue(source.roleMapping ?? defaults.roleMapping),
    rolePriority: parseRolePriorityValue(source.rolePriority ?? defaults.rolePriority)
  };
};

const buildLegacyDefaultProvider = () => {
  if (!process.env.LDAP_URL || !String(process.env.LDAP_URL).trim()) {
    return null;
  }

  return buildConfigFromSource(
    DEFAULT_PROVIDER_ID,
    {
      name: process.env.LDAP_PROVIDER_NAME || 'Default LDAP',
      enabled: true,
      url: process.env.LDAP_URL,
      bindDn: process.env.LDAP_BIND_DN,
      bindUpn: process.env.LDAP_BIND_UPN,
      bindPasswordEnv: 'LDAP_BIND_PASSWORD',
      userDomain: process.env.LDAP_USER_DOMAIN,
      netbiosDomain: process.env.LDAP_NETBIOS_DOMAIN,
      baseDn: process.env.LDAP_BASE_DN,
      userSearchBase: process.env.LDAP_USER_SEARCH_BASE,
      groupSearchBase: process.env.LDAP_GROUP_SEARCH_BASE,
      userFilter: process.env.LDAP_USER_FILTER,
      groupFilter: process.env.LDAP_GROUP_FILTER,
      userSyncFilter: process.env.LDAP_USER_SYNC_FILTER,
      groupSyncFilter: process.env.LDAP_GROUP_SYNC_FILTER,
      authMode: process.env.LDAP_AUTH_MODE,
      timeoutMs: process.env.LDAP_TIMEOUT,
      tlsRejectUnauthorized: process.env.LDAP_SSL_VALIDATE,
      defaultRole: process.env.LDAP_DEFAULT_ROLE,
      useGroupRoleMapping: process.env.LDAP_USE_GROUP_ROLE_MAPPING,
      emailDomain: process.env.LDAP_EMAIL_DOMAIN || process.env.LDAP_USER_DOMAIN,
      roleMapping: process.env.LDAP_ROLE_MAPPING,
      rolePriority: process.env.LDAP_ROLE_PRIORITY,
      loginDomains: process.env.LDAP_LOGIN_DOMAINS
        ? String(process.env.LDAP_LOGIN_DOMAINS)
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean)
        : [
            process.env.LDAP_EMAIL_DOMAIN,
            process.env.LDAP_USER_DOMAIN
          ].filter(Boolean)
    },
    {
      roleMapping: parseRoleMappingFromEnv(),
      rolePriority: parseRolePriorityFromEnv()
    }
  );
};

const loadLdapProviders = () => {
  if (cachedProviders) return cachedProviders;

  const raw = process.env.LDAP_CONFIGS || process.env.LDAP_PROVIDERS;
  const map = new Map();

  if (raw && String(raw).trim()) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      logger.error('Invalid LDAP_CONFIGS JSON', { error: error.message });
      cachedProviders = map;
      return map;
    }

    if (!Array.isArray(parsed)) {
      logger.error('LDAP_CONFIGS must be a JSON array');
      cachedProviders = map;
      return map;
    }

    for (const entry of parsed) {
      const normalized = normalizeLdapConfigEntry(entry);
      if (!normalized) {
        logger.warn('Skipping LDAP config with invalid id/name', {
          id: entry?.id,
          name: entry?.name
        });
        continue;
      }
      const { providerId, source } = normalized;
      if (map.has(providerId)) {
        logger.warn('Duplicate LDAP provider id skipped', { providerId });
        continue;
      }
      map.set(providerId, buildConfigFromSource(providerId, source));
    }
  } else {
    const legacy = buildLegacyDefaultProvider();
    if (legacy) {
      map.set(DEFAULT_PROVIDER_ID, legacy);
    }
  }

  cachedProviders = map;
  return map;
};

const resetLdapConfigCache = () => {
  cachedProviders = null;
};

const listEnabledLdapProviders = () =>
  [...loadLdapProviders().values()].filter((p) => p.enabled);

const getLdapProviderIds = () => listEnabledLdapProviders().map((p) => p.id);

const getLdapProvider = (providerId) => {
  const id = normalizeProviderId(providerId);
  if (!id) return null;
  const provider = loadLdapProviders().get(id);
  if (!provider || !provider.enabled) return null;
  return provider;
};

/**
 * Resolve provider from explicit id or username/email domain (loginDomains).
 */
const resolveLdapProviderId = ({ providerId, username, email } = {}) => {
  const providers = listEnabledLdapProviders();
  if (!providers.length) return null;

  const explicit = normalizeProviderId(providerId);
  if (explicit) {
    return getLdapProvider(explicit) ? explicit : null;
  }

  if (providers.length === 1) {
    return providers[0].id;
  }

  const login = String(username || '').trim().toLowerCase();
  const mail = String(email || '').trim().toLowerCase();
  const domainFromLogin = login.includes('@') ? login.split('@').pop() : null;
  const domainFromEmail = mail.includes('@') ? mail.split('@').pop() : null;
  const candidates = [domainFromLogin, domainFromEmail].filter(Boolean);

  for (const domain of candidates) {
    const match = providers.find((p) => p.loginDomains.includes(domain));
    if (match) return match.id;
  }

  return null;
};

const getLdapConfig = (providerId) => {
  const resolvedId = resolveLdapProviderId({ providerId });
  if (!resolvedId) {
    const providers = listEnabledLdapProviders();
    if (providers.length > 1) {
      const err = new Error(
        'ldapProviderId is required when multiple LDAP providers are configured'
      );
      err.status = 400;
      err.code = 'LDAP_PROVIDER_REQUIRED';
      throw err;
    }
    return providers[0] || null;
  }
  return getLdapProvider(resolvedId);
};

const listLdapProvidersPublic = () =>
  listEnabledLdapProviders().map((p) => ({
    id: p.id,
    name: p.name,
    authMode: p.authMode,
    defaultRole: p.defaultRole,
    useGroupRoleMapping: p.useGroupRoleMapping,
    hasRoleMapping: Object.keys(p.roleMapping || {}).length > 0,
    loginDomains: p.loginDomains,
    url: p.url ? p.url.replace(/\/\/[^@]+@/, '//') : ''
  }));

/** Minimal list for login-page AD/LDAP dropdown (no secrets). */
const listLdapProvidersForDropdown = () =>
  listEnabledLdapProviders().map((p) => ({
    id: p.id,
    name: p.name,
    label: p.name,
    value: p.id,
    loginDomains: p.loginDomains || []
  }));

const buildUserBindIdentity = (username, cfg) => {
  const name = String(username || '').trim();
  if (!name) return null;
  if (name.includes('@')) return name;
  if (cfg.userDomain) return `${name}@${cfg.userDomain}`;
  if (cfg.netbiosDomain) return `${cfg.netbiosDomain}\\${name}`;
  return null;
};

const isLdapServiceConfigured = (providerId) => {
  const cfg = providerId ? getLdapProvider(providerId) : null;
  if (providerId) {
    return Boolean(cfg?.url && cfg?.bindIdentity && cfg?.bindPassword);
  }
  return listEnabledLdapProviders().some(
    (p) => p.url && p.bindIdentity && p.bindPassword
  );
};

const isProviderAuthConfigured = (cfg) => {
  if (!cfg?.url || !cfg.baseDn || !cfg.userSearchBase) return false;
  if (cfg.authMode === 'direct') {
    return Boolean(cfg.userDomain || cfg.netbiosDomain);
  }
  return Boolean(cfg.url && cfg.bindIdentity && cfg.bindPassword);
};

const isLdapAuthConfigured = (providerId) => {
  if (providerId) {
    const cfg = getLdapProvider(providerId);
    return isProviderAuthConfigured(cfg);
  }
  return listEnabledLdapProviders().some(isProviderAuthConfigured);
};

const isLdapConfigured = (providerId) => isLdapAuthConfigured(providerId);

const assertLdapAuthConfigured = (providerId) => {
  const cfg = getLdapConfig(providerId);
  if (!cfg) {
    const err = new Error(
      providerId
        ? `LDAP provider "${providerId}" is not configured or not enabled`
        : 'LDAP is not configured'
    );
    err.status = providerId ? 404 : 503;
    err.code = providerId ? 'LDAP_PROVIDER_NOT_FOUND' : 'LDAP_NOT_CONFIGURED';
    throw err;
  }

  const missing = [];
  const prefix = cfg.id === DEFAULT_PROVIDER_ID ? 'LDAP' : `LDAP provider "${cfg.id}"`;
  if (!cfg.url) missing.push(`${prefix}: url`);
  if (!cfg.baseDn) missing.push(`${prefix}: baseDn`);
  if (!cfg.userSearchBase) missing.push(`${prefix}: userSearchBase`);

  if (cfg.authMode === 'direct') {
    if (!cfg.userDomain && !cfg.netbiosDomain) {
      missing.push(`${prefix}: userDomain or netbiosDomain`);
    }
  } else if (!cfg.bindIdentity) {
    missing.push(`${prefix}: bindDn or bindUpn`);
  } else if (!cfg.bindPassword) {
    missing.push(`${prefix}: bind password (bindPasswordEnv or ${bindPasswordEnvKeyForId(cfg.id)})`);
  }

  if (missing.length) {
    const err = new Error(`LDAP is not fully configured. Missing: ${missing.join(', ')}`);
    err.status = 503;
    throw err;
  }
  return cfg;
};

const assertLdapConfigured = (providerId) => {
  const cfg = assertLdapAuthConfigured(providerId);
  if (!cfg.bindIdentity || !cfg.bindPassword) {
    const err = new Error(
      `LDAP sync for provider "${cfg.id}" requires service bind credentials`
    );
    err.status = 503;
    throw err;
  }
  return cfg;
};

module.exports = {
  DEFAULT_PROVIDER_ID,
  getLdapConfig,
  getLdapProvider,
  getLdapProviderIds,
  listLdapProvidersPublic,
  listLdapProvidersForDropdown,
  resolveLdapProviderId,
  buildUserBindIdentity,
  assertLdapConfigured,
  assertLdapAuthConfigured,
  isLdapConfigured,
  isLdapAuthConfigured,
  isLdapServiceConfigured,
  resetLdapConfigCache,
  bindPasswordEnvKeyForId
};


/***/ }),

/***/ 4547:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const axios = __webpack_require__(8938);
const logger = __webpack_require__(7484);
const { parseServiceBaseUrl } = __webpack_require__(4409);
const { getServiceUrl, isServiceHealthy } = __webpack_require__(1490);

const ADMIN_LICENSE_CACHE_TTL_MS = 5 * 60 * 1000;

let adminLicensePermissionNamesCache = null;
let adminLicensePermissionNamesCacheExpiresAt = 0;

const isNumericRoleId = (value) => /^\d+$/.test(String(value).trim());

const isLegacyAdminRoleName = (role) => {
  const normalized = String(role).toLowerCase();
  return normalized === 'admin' || normalized === 'super_admin';
};

const resolveRbacServiceBaseUrl = async () => {
  try {
    if (await isServiceHealthy('rbac')) {
      return getServiceUrl('rbac');
    }
  } catch (error) {
    logger.warn('RBAC service discovery failed for license role validation', {
      error: error.message
    });
  }

  return parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://localhost:5003');
};

const getHttpsAgent = () =>
  new ((__webpack_require__(5692).Agent))({
    rejectUnauthorized: false
  });

const fetchRbacCatalogRolePermissions = async (roleId) => {
  const base = await resolveRbacServiceBaseUrl();
  const id = encodeURIComponent(String(roleId).trim());
  const url = `${base}/api/v1/rbac/catalog/roles/${id}/permissions`;

  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent: getHttpsAgent()
  });

  const payload = response.data?.data || response.data;
  return {
    role: payload?.role || null,
    permissions: Array.isArray(payload?.permissions) ? payload.permissions : []
  };
};

/**
 * Load permission names tagged as admin license bucket from RBAC catalog.
 * Used as a secondary signal when license_bucket is present on permission rows.
 */
const fetchAdminLicensePermissionNames = async () => {
  const now = Date.now();
  if (adminLicensePermissionNamesCache && now < adminLicensePermissionNamesCacheExpiresAt) {
    return adminLicensePermissionNamesCache;
  }

  const base = await resolveRbacServiceBaseUrl();
  const url = `${base}/api/v1/rbac/catalog/permissions?license_bucket=admin&limit=500`;

  try {
    const response = await axios.get(url, {
      timeout: 20000,
      headers: { Accept: 'application/json' },
      httpsAgent: getHttpsAgent()
    });

    const payload = response.data?.data || response.data;
    const permissions = Array.isArray(payload?.permissions) ? payload.permissions : [];
    const names = new Set(
      permissions
        .filter((permission) => String(permission?.license_bucket || '').toLowerCase() === 'admin')
        .map((permission) => permission?.permission_name)
        .filter((name) => typeof name === 'string' && name.trim())
    );

    adminLicensePermissionNamesCache = names;
    adminLicensePermissionNamesCacheExpiresAt = now + ADMIN_LICENSE_CACHE_TTL_MS;

    logger.debug('Loaded admin license permissions from RBAC catalog', {
      count: names.size,
      permissionNames: [...names]
    });

    return names;
  } catch (error) {
    logger.error('Failed to load admin license permissions from RBAC catalog', {
      error: error.message
    });
    const err = new Error('Unable to resolve admin license permissions from RBAC');
    err.status = 503;
    err.code = 'ADMIN_LICENSE_PERMISSIONS_LOOKUP_FAILED';
    throw err;
  }
};

/**
 * True when a permission should consume platform_license.current_admins.
 */
const isAdminLicensePermission = (permission, adminLicensePermissionNames = new Set()) => {
  if (!permission) return false;

  const bucket = String(permission.license_bucket || '').toLowerCase();
  if (bucket === 'admin') return true;
  if (bucket === 'user') return false;

  const name = String(permission.permission_name || '').toLowerCase();
  if (!name) return false;

  if (adminLicensePermissionNames.has(permission.permission_name)) {
    return true;
  }

  return name === 'super_admin' || name === 'admin' || name.endsWith('.admin');
};

/**
 * Classify resolved RBAC permissions into admin vs user license bucket.
 * Any admin permission -> current_admins; otherwise -> current_users.
 */
const classifyPermissions = async (permissions = [], catalogRoleNames = []) => {
  let adminLicensePermissionNames = new Set();
  try {
    adminLicensePermissionNames = await fetchAdminLicensePermissionNames();
  } catch (error) {
    logger.warn('Admin license permission catalog unavailable; using permission-name heuristics', {
      error: error.message
    });
  }

  const hasAdminPermission = permissions.some((permission) =>
    isAdminLicensePermission(permission, adminLicensePermissionNames)
  );

  if (hasAdminPermission) {
    return { isAdmin: true, permissions };
  }

  if (permissions.length > 0) {
    return { isAdmin: false, permissions };
  }

  const isAdmin = catalogRoleNames.some(isLegacyAdminRoleName);
  return { isAdmin, permissions };
};

/**
 * Resolve admin vs normal user license bucket from RBAC role IDs.
 * Falls back to legacy role-name matching when non-numeric role values are provided.
 */
async function getUserTypeFromRoles(roleIds = []) {
  const roles = Array.isArray(roleIds) ? roleIds : [];
  const numericRoleIds = roles.filter(isNumericRoleId);

  if (numericRoleIds.length === 0) {
    const isAdmin = roles.some(isLegacyAdminRoleName);
    return { isAdmin, permissions: [] };
  }

  const permissions = [];
  const catalogRoleNames = [];
  const seenPermissionNames = new Set();

  for (const roleId of numericRoleIds) {
    try {
      const { role, permissions: rolePermissions } = await fetchRbacCatalogRolePermissions(roleId);
      const roleName = role?.role_name || role?.name;
      if (roleName) {
        catalogRoleNames.push(roleName);
      }

      for (const permission of rolePermissions) {
        const permissionName = permission?.permission_name;
        if (!permissionName || seenPermissionNames.has(permissionName)) {
          continue;
        }
        seenPermissionNames.add(permissionName);
        permissions.push(permission);
      }
    } catch (error) {
      logger.error('Failed to fetch RBAC catalog permissions for role', {
        roleId,
        error: error.message
      });
      const err = new Error(`Unable to resolve permissions for role ${roleId}`);
      err.status = 400;
      err.code = 'ROLE_PERMISSIONS_LOOKUP_FAILED';
      throw err;
    }
  }

  const result = await classifyPermissions(permissions, catalogRoleNames);

  logger.debug('Resolved platform license bucket from roles', {
    roles,
    isAdmin: result.isAdmin,
    permissionNames: permissions.map((permission) => permission.permission_name),
    catalogRoleNames
  });

  return result;
}

module.exports = {
  getUserTypeFromRoles,
  fetchRbacCatalogRolePermissions,
  fetchAdminLicensePermissionNames,
  classifyPermissions,
  isAdminLicensePermission
};


/***/ }),

/***/ 4729:
/***/ ((module) => {

"use strict";
module.exports = require("bcryptjs");

/***/ }),

/***/ 4929:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

(__webpack_require__(818).config)();
const { Pool } = __webpack_require__(2449);

const pgHosts = process.env.PGHOST
  ? (process.env.PGHOST.startsWith('[')
    ? JSON.parse(process.env.PGHOST)
    : [process.env.PGHOST])
  : ['localhost'];

const parsedPoolMax = Number.parseInt(
  process.env.PGPOOL_MAX || process.env.PG_POOL_MAX || '15',
  10
);

const dbConfig = {
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE,
  port: process.env.PGPORT || 5432,
  max: Number.isFinite(parsedPoolMax) && parsedPoolMax > 0 ? parsedPoolMax : 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
};

const createPool = (host) => new Pool({ ...dbConfig, host });

const isPrimary = async (pool) => {
  try {
    const res = await pool.query('SELECT pg_is_in_recovery() AS is_recovery;');
    return !res.rows[0].is_recovery;
  } catch (err) {
    console.error(`Error checking primary status: ${err.message}`);
    return false;
  }
};

const isHealthy = async (pool) => {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (err) {
    console.error(`Error checking health for host ${pool.options.host}: ${err.message}`);
    return false;
  }
};

let primaryDBPool = null;
let secondaryDBPool = null;
let poolUpdatePromise = null;
let lastPoolRefreshAt = 0;

const POOL_REFRESH_COOLDOWN_MS = 30000;

const closePoolSafely = async (pool) => {
  if (!pool) {
    return;
  }

  try {
    await pool.end();
  } catch (err) {
    console.error(`Error closing pool for host ${pool.options?.host}: ${err.message}`);
  }
};

const updatePrimaryAndSecondary = async () => {
  if (poolUpdatePromise) {
    return poolUpdatePromise;
  }

  poolUpdatePromise = (async () => {
    const previousPrimary = primaryDBPool;
    const previousSecondary = secondaryDBPool;

    let newPrimary = null;
    let newSecondary = null;
    const orphanPools = [];

    try {
      for (const host of pgHosts) {
        const pool = createPool(host);
        const healthy = await isHealthy(pool);

        if (!healthy) {
          await closePoolSafely(pool);
          continue;
        }

        const isPrimaryDB = await isPrimary(pool);
        if (!newPrimary && isPrimaryDB) {
          newPrimary = pool;
        } else if (!newSecondary && !isPrimaryDB && pgHosts.length > 1) {
          newSecondary = pool;
        } else {
          orphanPools.push(pool);
        }
      }

      if (!newPrimary && pgHosts.length === 1) {
        const pool = createPool(pgHosts[0]);
        if (await isHealthy(pool)) {
          newPrimary = pool;
        } else {
          await closePoolSafely(pool);
        }
      }

      if (!newPrimary) {
        throw new Error(`No healthy PostgreSQL host available (${pgHosts.join(', ')})`);
      }

      primaryDBPool = newPrimary;
      secondaryDBPool = newSecondary;

      if (previousPrimary && previousPrimary !== newPrimary) {
        await closePoolSafely(previousPrimary);
      }

      if (
        previousSecondary &&
        previousSecondary !== newSecondary &&
        previousSecondary !== newPrimary
      ) {
        await closePoolSafely(previousSecondary);
      }

      for (const pool of orphanPools) {
        await closePoolSafely(pool);
      }

      lastPoolRefreshAt = Date.now();
    } catch (err) {
      for (const pool of orphanPools) {
        await closePoolSafely(pool);
      }
      throw err;
    }
  })();

  try {
    return await poolUpdatePromise;
  } finally {
    poolUpdatePromise = null;
  }
};

const shouldRefreshPoolsOnError = (error) => {
  const message = String(error?.message || '');
  const code = error?.code;

  if (code === '53300') {
    return false;
  }

  if (
    message.includes('too many clients') ||
    message.includes('remaining connection slots are reserved')
  ) {
    return false;
  }

  return (
    message.includes('connection') ||
    code === 'ECONNRESET' ||
    code === '57P01' ||
    code === '08006'
  );
};

const refreshPoolsIfAllowed = async () => {
  const now = Date.now();
  if (now - lastPoolRefreshAt < POOL_REFRESH_COOLDOWN_MS) {
    return;
  }

  await updatePrimaryAndSecondary();
};

const getPrimaryDatabase = async () => {
  if (!primaryDBPool) {
    await updatePrimaryAndSecondary();
  }

  return primaryDBPool;
};

const getSecondaryDatabase = async () => {
  if (!primaryDBPool) {
    await updatePrimaryAndSecondary();
  }

  return secondaryDBPool || primaryDBPool;
};

module.exports = {
  getPrimaryDatabase,
  getSecondaryDatabase,
  updatePrimaryAndSecondary,
  shouldRefreshPoolsOnError,
  refreshPoolsIfAllowed,
};


/***/ }),

/***/ 5124:
/***/ ((module) => {

"use strict";
module.exports = require("winston");

/***/ }),

/***/ 5134:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const NodeCache = __webpack_require__(2011);
const { getPrimaryDatabase, getSecondaryDatabase } = __webpack_require__(4929);
const logger = __webpack_require__(7484);

const licenseCache = new NodeCache({ stdTTL: 30, checkperiod: 60, useClones: false });

const PLATFORM_CACHE_KEY = 'platform-license';
const PRODUCT_CACHE_PREFIX = 'product-license:';

function isWithinLicenseWindow(licenseRow) {
  const now = new Date();
  const startDate = new Date(licenseRow.start_date);
  const graceEndDate = new Date(licenseRow.grace_end_date || licenseRow.end_date);
  return now >= startDate && now <= graceEndDate;
}

function isStatusUsable(status) {
  return ['active', 'validated'].includes(status);
}

function buildLicenseError(message, status = 403, code = 'LICENSE_ENFORCEMENT_FAILED', details = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.details = details;
  return err;
}

async function fetchPlatformLicenseFromDb() {
  const pool = await getSecondaryDatabase();
  const result = await pool.query(
    `SELECT *
     FROM platform_license
     ORDER BY created_at DESC
     LIMIT 1`
  );
  return result.rows[0] || null;
}

async function fetchProductLicenseFromDb(productCode) {
  const pool = await getSecondaryDatabase();
  const result = await pool.query(
    `SELECT pl.*, p.code AS product_code, p.name AS product_name
     FROM product_licenses pl
     INNER JOIN products p ON p.product_id = pl.product_id
     WHERE p.code = $1
       AND pl.status IN ('active', 'validated')
     ORDER BY pl.updated_at DESC
     LIMIT 1`,
    [productCode]
  );
  return result.rows[0] || null;
}

async function getPlatformLicense({ refresh = false } = {}) {
  if (!refresh) {
    const cached = licenseCache.get(PLATFORM_CACHE_KEY);
    if (cached) return cached;
  }

  const license = await fetchPlatformLicenseFromDb();
  if (license) {
    licenseCache.set(PLATFORM_CACHE_KEY, license);
  }
  return license;
}

async function getProductLicenseByCode(productCode, { refresh = false } = {}) {
  const cacheKey = `${PRODUCT_CACHE_PREFIX}${productCode}`;
  if (!refresh) {
    const cached = licenseCache.get(cacheKey);
    if (cached) return cached;
  }

  const license = await fetchProductLicenseFromDb(productCode);
  if (license) {
    licenseCache.set(cacheKey, license);
  }
  return license;
}

function assertPlatformLicenseValidity(license) {
  if (!license) {
    throw buildLicenseError('Platform license is missing', 403, 'PLATFORM_LICENSE_MISSING');
  }
  if (!isStatusUsable(license.status)) {
    throw buildLicenseError('Platform license is not active', 403, 'PLATFORM_LICENSE_INACTIVE', {
      status: license.status
    });
  }
  if (!isWithinLicenseWindow(license)) {
    throw buildLicenseError('Platform license has expired', 403, 'PLATFORM_LICENSE_EXPIRED', {
      end_date: license.end_date,
      grace_end_date: license.grace_end_date
    });
  }
}

function assertProductLicenseValidity(license, productCode) {
  if (!license) {
    throw buildLicenseError(`No license found for product ${productCode}`, 403, 'PRODUCT_LICENSE_MISSING', {
      product_code: productCode
    });
  }
  if (!isStatusUsable(license.status)) {
    throw buildLicenseError(`Product ${productCode} license is not active`, 403, 'PRODUCT_LICENSE_INACTIVE', {
      product_code: productCode,
      status: license.status
    });
  }
  if (!isWithinLicenseWindow(license)) {
    throw buildLicenseError(`Product ${productCode} license has expired`, 403, 'PRODUCT_LICENSE_EXPIRED', {
      product_code: productCode,
      end_date: license.end_date,
      grace_end_date: license.grace_end_date
    });
  }
}

async function createUserWithPlatformLimit(payload) {
  const {
    username,
    email,
    passwordHash = null,
    createdBy = null,
    roles = []
  } = payload;

  const primaryPool = await getPrimaryDatabase();
  const client = await primaryPool.connect();

  try {
    await client.query('BEGIN');

    const platformLicenseResult = await client.query(
      `SELECT *
       FROM platform_license
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`
    );
    const license = platformLicenseResult.rows[0];
    assertPlatformLicenseValidity(license);

    if (license.current_users >= license.max_users) {
      throw buildLicenseError('User limit reached', 409, 'PLATFORM_USER_LIMIT_REACHED', {
        current_users: license.current_users,
        max_users: license.max_users
      });
    }

    const userInsertResult = await client.query(
      `INSERT INTO users (username, email, password_hash, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING user_id, username, email, created_at`,
      [username, email, passwordHash, createdBy]
    );
    const user = userInsertResult.rows[0];

    if (Array.isArray(roles) && roles.length > 0) {
      const roleRows = await client.query(
        `SELECT role_id, role_name
         FROM roles
         WHERE role_name = ANY($1::text[])`,
        [roles]
      );

      for (const roleRow of roleRows.rows) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT (user_id, role_id) DO NOTHING`,
          [user.user_id, roleRow.role_id]
        );
      }
    }

    await client.query(
      `UPDATE platform_license
       SET current_users = current_users + 1,
           updated_at = NOW()
       WHERE platform_license_id = $1`,
      [license.platform_license_id]
    );

    await client.query('COMMIT');

    // Refresh platform cache after commit.
    await getPlatformLicense({ refresh: true });

    return {
      user,
      license_usage: {
        current_users: license.current_users + 1,
        max_users: license.max_users
      }
    };
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to create user with platform license guard', {
      error: error.message,
      code: error.code
    });
    throw error;
  } finally {
    client.release();
  }
}

async function enforcePlatformLimitByAction(action) {
  const license = await getPlatformLicense();
  assertPlatformLicenseValidity(license);

  if (action === 'create_user' && license.current_users >= license.max_users) {
    throw buildLicenseError('User limit reached', license.enforcement_mode === 'soft' ? 429 : 403, 'PLATFORM_USER_LIMIT_REACHED', {
      current_users: license.current_users,
      max_users: license.max_users
    });
  }

  if (action === 'ingest_asset' && license.current_assets >= license.max_assets) {
    throw buildLicenseError('Asset limit reached', license.enforcement_mode === 'soft' ? 429 : 403, 'PLATFORM_ASSET_LIMIT_REACHED', {
      current_assets: license.current_assets,
      max_assets: license.max_assets
    });
  }

  return license;
}

module.exports = {
  getPlatformLicense,
  getProductLicenseByCode,
  assertPlatformLicenseValidity,
  assertProductLicenseValidity,
  createUserWithPlatformLimit,
  enforcePlatformLimitByAction
};


/***/ }),

/***/ 5154:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const axios = __webpack_require__(8938);
const https = __webpack_require__(5692);
const config = __webpack_require__(669);
const logger = __webpack_require__(7484);
const { getServiceUrl, isServiceHealthy } = __webpack_require__(1490);

/**
 * Get TBIAM service URL
 */
const getTbiamServiceUrl = async () => {
  try {
    const isHealthy = await isServiceHealthy('tbiam');
    if (!isHealthy) {
      throw new Error('TBIAM service is not healthy');
    }
    return getServiceUrl('tbiam');
  } catch (error) {
    logger.error('Failed to get TBIAM service URL', { error: error.message });
    throw error;
  }
};

/**
 * Create axios instance with rejectUnauthorized: false for HTTPS
 */
const createTbiamAxiosInstance = () => {
  const httpsAgent = new https.Agent({
    rejectUnauthorized: false
  });

  return axios.create({
    httpsAgent,
    timeout: 30000 // 30 seconds timeout for TBIAM operations
  });
};

/**
 * Generic TBIAM API call
 */
const callTbiamApi = async (method, endpoint, params = {}, data = null) => {
  try {
    const tbiamUrl = await getTbiamServiceUrl();
    const axiosInstance = createTbiamAxiosInstance();
    
    const config = {
      method,
      url: `${tbiamUrl}${endpoint}`,
      params,
      ...(data && { data })
    };

    logger.info('Calling TBIAM API', {
      method,
      endpoint,
      url: `${tbiamUrl}${endpoint}`,
      hasData: !!data
    });

    const response = await axiosInstance(config);
    // console.log('response.data>>>>>>>>', response);
    
    logger.info('TBIAM API call successful', {
      method,
      endpoint,
      status: response.status
    });

    return response.data;
  } catch (error) {
    logger.error('TBIAM API call failed', {
      method,
      endpoint,
      error: error.message,
      status: error.response?.status,
      statusText: error.response?.statusText
    });
    throw error;
  }
};

/**
 * Authentication & Access Management
 */

// Access Tokens
const getAccessToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/getAccessToken', params, data);
};

const getUserAccessToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/getUserAccessToken', params, data);
};

const getServiceAccountToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/getServiceAccountToken', params, data);
};

const retrieveUserToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/retrieveUserToken', params, data);
};

// Authentication Management
const getAuthenticationFlowById = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getAuthenticationFlowById', params);
};

const updateAuthenticationFlow = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/updateAuthenticationFlow', params, data);
};

const deleteAuthenticationFlow = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/deleteAuthenticationFlow', params);
};

const addAuthenticationExecution = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/addAuthenticationExecution', params, data);
};

const registerRequiredAction = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/registerRequiredAction', params, data);
};

const getRequiredActions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getRequiredActions', params);
};

const getUnregisteredRequiredActions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getUnregisteredRequiredActions', params);
};

const lowerRequiredActionPriority = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/lowerRequiredActionPriority', params, data);
};

const raiseRequiredActionPriority = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/raiseRequiredActionPriority', params, data);
};

const updateRequiredAction = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/updateRequiredAction', params, data);
};

const deleteRequiredAction = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/deleteRequiredAction', params);
};

const requiredActionsForAlias = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/requiredActionsForAlias', params);
};

const newFlowWithNewExecutionToExistingFlow = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/newFlowWithNewExecutionToExistingFlow', params, data);
};

const deleteAuthenticationExecution = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/authenticationExecution', params);
};

const updateAuthenticatorConfiguration = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/authenticatorConfiguration', params, data);
};

const addAuthenticatorConfiguration = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/authenticatorConfiguration', params, data);
};

const deleteAuthenticatorConfiguration = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/authenticatorConfiguration', params);
};

const deleteBruteForceUsers = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/bruteForceUsers', params);
};

const deleteBruteForceForASpecificUser = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/bruteForceForASpecificUser', params);
};

const getBruteForceForASpecificUserCopy = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/bruteForceForASpecificUserCopy', params);
};

/**
 * Realms Management
 */

const getRealms = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getRealms', params);
};

const getRealmsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realms', params);
};

const createRealm = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/realm', params, data);
};

const updateRealm = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/realm', params, data);
};

const getRealmCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realmCount', params);
};

const getRealmsCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realm/count', params);
};

const getRealmWiseUsersCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realm-users/count', params);
};

/**
 * Users Management
 */

const getUserById = async (id, params = {}) => {
  if(id) {
    return callTbiamApi('GET', `/v1/tbiam/user/${id}`, params);
  }
  return callTbiamApi('GET', '/v1/tbiam/user/', params);
};
 

const createUser = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/user', params, data);
};

const getUserDetails = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user-details/${id}`, params);
};

const deleteUser = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user/${id}`, params);
};

const updateUser = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/user/${id}`, params, data);
};

const getUserOptions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/userOptions', params);
};

const getUserGroups = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/get-user-groups', params);
};

const getRealmUsers = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realmUsers', params);
};

// User Credentials
const getUserCredentials = async (userId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/credentials/${userId}`, params);
};

const createUserCredentials = async (userId, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/user/credentials/${userId}`, params, data);
};

// User Role Mappings
const getUserRoleMappings = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/role-mappings/${id}`, params);
};

const getUserAvailableRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/available-roles/${id}`, params);
};

const assignRolesToServiceAccount = async ( clientId, userId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/user/assign-roles-to-service-account?clientId=${clientId}&userId=${userId}`, params, data);
};

const assignRolesToUser = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/user/assign-roles', params, data);
};

const unassignRoles = async (id, data, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user/unassign-roles/${id}`, params, data);
};

const getSingleUserGroups = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/groups/${id}`, params);
};

const getUserConsent = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/consent/${id}`, params);
};

const getFederatedIdentityInstances = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user/ipl/instances', params);
};

const getFederatedIdentity = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/ipl/${id}`, params);
};

const getUserSession = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/session/${id}`, params);
};

const logoutAllSessions = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/user/sessions/${id}`, params, data);
};

const addGroupsToUser = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/user/groups/add', params, data);
};

// Disable User
const disableUser = async (realm, id, data = {}, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/disable-user/${realm}/${id}`, params, data);
};

/**
 * Groups Management
 */

const getGroups = async (id, params = {}) => {
  console.log('id>>>>>>>>', id, params);
  if (id) {
    console.log('id>>>>>>>>', id, params);
    return callTbiamApi('GET', `/v1/tbiam/groups/${id}`, params);
  }
  return callTbiamApi('GET', '/v1/tbiam/groups/', params);
};

const getGroupChildren = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/groups/${id}/children`, params);
};

const getGroupMembers = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/groups/${id}/members`, params);
};

const getGroupRoleMappings = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/groups/${id}/role-mappings`, params);
};

const createGroup = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/groups/', params, data);
};


const deleteGroup = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/groups/${id}`, params);
};

const updateGroup = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/groups/${id}`, params, data);
};

const getGroupUsers = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/groups/users/', params);
};

const addUserToGroup = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/groups/users/add', params, data);
};

const removeUserFromGroup = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/groups/users', params, data);
};

const getGroupRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/groups/roles/', params);
};

const addRoleToGroup = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/groups/roles', params, data);
};

const deleteRoleFromGroup = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/groups/roles', params, data);
};

const getGroupById = async (realmName, groupId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/getGroupById/${realmName}/${groupId}`, params);
};

const getGroupCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getGroupCount', params);
};

/**
 * Roles Management
 */

const getRealmRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realm_roles', params);
};

const createRealmRole = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/realm_role', params, data);
};

const updateRealmRole = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/realm_role/${id}`, params, data);
};

const deleteRealmRole = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/realm_role/${id}`, params);
};

const getSingleRealmRole = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/realm_role/${id}`, params);
};

const getRealmRolesById = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/realm_roles/${id}`, params);
};

const getCustomRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getCustomRoles', params);
};

const getUserListByRole = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getUserListByRole', params);
};

const getRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/roles', params);
};

/**
 * Clients Management
 */

const getAllClients = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/clients', params);
};

const getSingleClient = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_item/${id}`, params);
};

const createClient = async (data, params = {}) => {
  console.log('data>>>>>>>>', data, params);
  return callTbiamApi('POST', '/v1/tbiam/client', params, data);
};

const updateClient = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/client/${id}`, params, data);
};

const deleteClient = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/client/${id}`, params);
};

// Client Keys & Certificates
const getClientKeys = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_keys/${id}`, params);
};

const generateNewKey = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/client_key/${id}`, params, data);
};

const importClientKey = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/import_client_key/${id}`, params, data);
};

const getKeystoreFileForClient = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/keystoreFileForClient', params, data);
};

const uploadCertificateAndEventuallyPrivateKey = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/uploadCertificateAndEventuallyPrivateKey', params, data);
};

const uploadCertificateNotPrivateKey = async (params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/uploadCertificateNotPrivateKey', params);
};

const generateNewKeypairAndCertificate = async (params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/generateNewKeypairAndCertificate', params);
};

const generateNewCertificateWithNewKeyPair = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/generateNewCertificateWithNewKeyPair', params, data);
};

// Client Secrets & Authentication
const getClientSecret = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_secret/${id}`, params);
};

const regenerateClientSecret = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/regenerate_client_secret/${id}`, params, data);
};

const getClientAuthenticatorProviders = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_authenticator_providers', params);
};

const updateClientAuthenticator = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/client_authenticator/${id}`, params, data);
};

const regenerateRegistrationAccessToken = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/regenerate_registration_access_token/${id}`, params, data);
};

// Client Roles & Scopes
const getClientRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_roles/${id}`, params);
};

const createClientRole = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/client_role/${id}`, params, data);
};

const deleteClientRole = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/client_role/${id}`, params);
};

const getClientScopes = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_scopes', params);
};

const createClientScope = async (clientId, clientScopeId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/client_scope/${clientId}/${clientScopeId}`, params, data);
};

const deleteClientScope = async (clientId, clientScopeId, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/client_scope/${clientId}/${clientScopeId}`, params);
};

// Client Sessions & Events
const getClientSessions = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_sessions/${id}`, params);
};

const getClientEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_events', params);
};

const getClientAdvanced = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_advanced', params);
};

const createAdvancedSettings = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/client_advanced/${id}`, params, data);
};

// Client Service Account
const getServiceAccountRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/service_account_roles/${id}`, params);
};
const getserviceaccountuser = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/getserviceaccountuser/${id}`, params);
};

const getAssignRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/assign_roles/${id}`, params);
};

const assignRolesToClient = async (clientId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/assign_roles/${clientId}`, params, data);
};

const unassignRole = async (clientId, clientAccountId, data, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/unAssign_role/${clientId}/${clientAccountId}`, params, data);
};

const downloadAdaptorConfigs = async (clientId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_download_adaptor_configs/${clientId}`, params);
};

/**
 * Sessions Management
 */

const getSessions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getSessions', params);
};

const getActiveSessions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getActiveSessions', params);
};

const getActiveSessionsByRealmAndClient = async (realmName, clientId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/getActiveSessions/realms/${realmName}/clientId/${clientId}`, params);
};

const getAllSessions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/sessions', params);
};

const deleteSession = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/session/${id}`, params);
};

const getActiveSessionsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/ActiveSessions', params);
};

/**
 * Events & Monitoring
 */

const getAuthenticationHistory = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getAuthenticationHistory', params);
};

const getAdminEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/adminEvents', params);
};

const getAdminEventsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getAdminEvents', params);
};

const getUserEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/events/user', params);
};

const getUserManagementEvents = async (userId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/events/user-management/${userId}`, params);
};

const getAdminEventsList2 = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/events/admin', params);
};

const getLoginEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getLoginEvents', params);
};

const sysCheck = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/sysCheck', params, data);
};

/**
 * Dashboard
 */

const getDashboardOverview = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/dashboard/overview', params);
};

/**
 * Real Info
 */

const getRealInfo = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realinfo', params);
};

/**
 * Initial Access Tokens
 */

const createNewInitialAccessToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/createNewInitialAccessToken', params, data);
};

const getNewInitialAccessTokens = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/newInitialAccessTokens', params);
};

const deleteInitialAccessToken = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/initialAccessTokenWithId/${id}`, params);
};

/**
 * Authentication Data & Integration
 */

const getAuthenticationData = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/authenticationData', params, data);
};

const getIntegrated = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/integrated', params);
};

/**
 * Realm Settings
 */

// Keys & Security
const getKeysForRealmSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/keys/realm/settings', params);
};

const getAddProviderListForEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/keys/add-provider/realm/settings', params);
};

const addProviderForEvents = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/keys/add-provider/realm/settings', params, data);
};

const deleteProviderForEvents = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/key/add-provider/realm/settings/${id}`, params);
};

const getSecurityDefenses = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/security/defenses/realm/settings', params);
};

const updateSecurityDefenses = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/security/defenses/realm/settings', params, data);
};

// Login & Email Settings
const getLoginSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/login/realm/settings', params);
};

const updateLoginSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/login/realm/settings', params, data);
};

const getEmailSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/email/realm/settings', params);
};

const updateEmailSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/email/realm/settings', params, data);
};

const testEmailConnection = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/email/test-conn/realm/settings', params, data);
};

// Theme & Events Settings
const getThemeSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/theme/realm/settings', params);
};

const updateThemeSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/theme/realm/settings', params, data);
};

const getEventsSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/events/realm/settings', params);
};

const updateEventsSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/events/realm/settings', params, data);
};

const clearUserEvents = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/clear-user-events/realm/settings', params, data);
};

const clearAdminEvents = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/clear-admin-events/realm/settings', params, data);
};

const addSavedTypesForEvents = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/add-saved-types/events/realm/settings', params, data);
};

// Sessions & Tokens Settings
const getSessionsSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/sessions/realm/settings', params);
};

const updateSessionsSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/sessions/realm/settings', params, data);
};

const getTokensSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/tokens/realm/settings', params);
};

const updateTokensSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/tokens/realm/settings', params, data);
};

// Client Policies & User Profile
const getClientPolicies = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client/policies/realm/settings', params);
};

const createClientPolicies = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/client/policies/realm/settings', params, data);
};

const getUserProfileSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-profile/realm/settings', params);
};

const updateUserProfileSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/user-profile/realm/settings', params, data);
};

const deleteUserProfileSettings = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/user-profile/realm/settings', params);
};

// User Registration Settings
const getUserRegistrationRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-registration/roles/realm/settings', params);
};

const getUserRegistrationGroups = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-registration/groups/realm/settings', params);
};

const getUserRegistrationGroupsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-registration/groups/realm/settings/groups-list', params);
};

const addGroupsToUserRegistration = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/user-registration/groups/realm/settings/add-groups', params, data);
};

const unassignRoleFromUserRegistration = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user-registration/roles/unassign/realm/settings/${id}`, params);
};

const unassignGroupFromUserRegistration = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user-registration/groups/unassign/realm/settings/${id}`, params);
};

const getAssignRolesList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/assign-roles-list/roles/realm/settings', params);
};

const getAssignGroupsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/assign-groups-list/groups/realm/settings', params);
};

const assignRolesToUserRegistration = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/assign-roles/roles/realm/settings', params, data);
};

/**
 * Authentication Flows
 */

const getAuthenticationFlows = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/flows/authentication', params);
};

const createAuthenticationFlow = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/flow/authentication', params, data);
};

const deleteAuthenticationFlowById = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/flow/authentication/${id}`, params);
};

const getFlowExecutions = async (alias, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/flow/executions/authentication/${alias}`, params);
};

const updateExecution = async (flowName, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/flow/executions/authentication/${flowName}`, params, data);
};

const deleteExecution = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/flow/executions/authentication/${id}`, params);
};

const getExecutionConfig = async (authenticationConfig, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/flow/execution/config/get/authentication/${authenticationConfig}`, params);
};

const saveExecutionConfig = async (executionId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/execution/config/save/authentication/${executionId}`, params, data);
};

const getAuthProvidersList = async (alias, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/flow/add-step/auth-providers-list/authentication/${alias}`, params);
};

const addStepToFlow = async (flowName, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/add-step/authentication/${flowName}`, params, data);
};

const addSubflow = async (flowAlias, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/add-subflow/authentication/${flowAlias}`, params, data);
};

const getRequiredActionsForAuth = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/required-actions/authentication', params);
};

// Copy Authentication Flow
const copyAuthenticationFlow = async (flowAlias, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/copy/authentication/${flowAlias}`, params, data);
};

const updateRequiredActionForAuth = async (aliasName, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/required-action/authentication/${aliasName}`, params, data);
};

const getAuthenticationConfig = async (providerId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/config/authentication/${providerId}`, params);
};

const getConfigSetting = async (providerId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/config-setting/authentication/${providerId}`, params);
};

const updateConfigSetting = async (providerId, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/config-setting/authentication/${providerId}`, params, data);
};

const getAuthenticationPolicies = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/policies/authentication', params);
};

const updateAuthenticationPolicies = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/policies/authentication', params, data);
};

/**
 * Identity Providers (IDP)
 */

const getIdpInstances = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/instances/idp', params);
};

const createIdpInstance = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/instance/idp', params, data);
};

const deleteIdpInstance = async (providerId, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/instance/idp/${providerId}`, params);
};

const getSingleInstanceSettings = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance/idp/${id}`, params);
};

const updateSingleInstanceSettings = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/single-instance/idp/${id}`, params, data);
};

const getMappersList = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-mappers-list/idp/${id}`, params);
};

const getMapperTypes = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-mapper-types/idp/${id}`, params);
};

const createMapper = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/single-instance-mapper/idp/${id}`, params, data);
};

const getMapperDetails = async (id, mapperId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-mapper-details/idp/${id}/${mapperId}`, params);
};

const updateMapperDetails = async (id, mapperId, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/single-instance-mapper-details/idp/${id}/${mapperId}`, params, data);
};

const deleteMapperDetails = async (id, mapperId, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/single-instance-mapper-details/idp/${id}/${mapperId}`, params);
};

const getAdminEventsForInstance = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-admin-events/idp/${id}`, params);
};

const importConfigForMetadata = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/instance/idp/import-config', params, data);
};

/**
 * User Federation
 */

const getUserFederationComponents = async (realmName, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/components/user-federation/${realmName}`, params);
};

const createSingleComponent = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/single-component/user-federation', params, data);
};

const deleteSingleComponent = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/single-component/user-federation/${id}`, params);
};

const getSingleComponent = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-component/user-federation/${id}`, params);
};

const updateSingleComponent = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/single-component/user-federation/${id}`, params, data);
};

const getComponentMappers = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-component-mappers/user-federation/${id}`, params);
};

const getMapperOptions = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-component-mapper-options/user-federation/${id}`, params);
};

const createComponentMapper = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/single-component-mapper/user-federation', params, data);
};

const deleteComponentMapper = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/single-component-mapper/user-federation/${id}`, params);
};

/**
 * Periodic User Count Update
 * Fetches user count from TBIAM and updates the products table
 */
const updateUserCount = async () => {
  try {
    const { query } = __webpack_require__(6308);
    
    // Get realm from environment variable
    const realm = process.env.IAM_REALM;
    const productId = process.env.TBIAM_PRODUCT_ID;
    
    if (!realm || !productId) {
      logger.warn('Missing environment variables for user count update', {
        realm: !!realm,
        productId: !!productId
      });
      return;
    }

    // Call TBIAM API to get users
    const params = { realm };
    const response = await callTbiamApi('GET', '/v1/tbiam/user/', params);
    
    // Extract total count from pagination
    const totalUsers = response?.pagination?.total || 0;
    
    logger.info('Updating user count', {
      realm,
      productId,
      totalUsers
    });

    // Update the products table with current user count
    const updateQuery = `
      UPDATE products 
      SET current_users = $1
      WHERE product_id = $2
    `;
    
    await query(updateQuery, [totalUsers, productId], { isWrite: true });
    
    logger.info('User count updated successfully', {
      productId,
      currentUsers: totalUsers
    });

  } catch (error) {
    logger.error('Failed to update user count', {
      error: error.message,
      stack: error.stack
    });
  }
};

/**
 * Start periodic user count updates
 * Runs every 30 seconds
 */
const startUserCountUpdate = () => {
  logger.info('Starting periodic user count updates (every 30 seconds)');
  
  // Run immediately on startup
  updateUserCount();
  
  // Set up interval for every 30 seconds
  setInterval(updateUserCount, 30000);
};

module.exports = {
  getTbiamServiceUrl,
  // Access Tokens
  getAccessToken,
  getUserAccessToken,
  getServiceAccountToken,
  retrieveUserToken,
  
  // Authentication Management
  getAuthenticationFlowById,
  updateAuthenticationFlow,
  deleteAuthenticationFlow,
  addAuthenticationExecution,
  registerRequiredAction,
  getRequiredActions,
  getUnregisteredRequiredActions,
  lowerRequiredActionPriority,
  raiseRequiredActionPriority,
  updateRequiredAction,
  deleteRequiredAction,
  requiredActionsForAlias,
  newFlowWithNewExecutionToExistingFlow,
  deleteAuthenticationExecution,
  updateAuthenticatorConfiguration,
  addAuthenticatorConfiguration,
  deleteAuthenticatorConfiguration,
  deleteBruteForceUsers,
  deleteBruteForceForASpecificUser,
  getBruteForceForASpecificUserCopy,
  
  // Realms Management
  getRealms,
  getRealmsList,
  createRealm,
  updateRealm,
  getRealmCount,
  getRealmsCount,
  getRealmWiseUsersCount,
  
  // Users Management
  getUserById,
  createUser,
  getUserDetails,
  deleteUser,
  updateUser,
  getUserOptions,
  getUserGroups,
  getRealmUsers,
  getUserCredentials,
  createUserCredentials,
  getUserRoleMappings,
  getUserAvailableRoles,
  assignRolesToUser,
  unassignRoles,
  getSingleUserGroups,
  getUserConsent,
  getFederatedIdentityInstances,
  getFederatedIdentity,
  getUserSession,
  logoutAllSessions,
  addGroupsToUser,
  disableUser,

  
  // Groups Management
  getGroups,
  getGroupChildren,
  getGroupMembers,
  getGroupRoleMappings,
  createGroup,
  deleteGroup,
  updateGroup,
  getGroupUsers,
  addUserToGroup,
  removeUserFromGroup,
  getGroupRoles,
  addRoleToGroup,
  deleteRoleFromGroup,
  getGroupById,
  getGroupCount,
  
  // Roles Management
  getRealmRoles,
  createRealmRole,
  updateRealmRole,
  deleteRealmRole,
  getSingleRealmRole,
  getRealmRolesById,
  getCustomRoles,
  getUserListByRole,
  getRoles,

  
  // Clients Management
  getAllClients,
  getSingleClient,
  createClient,
  updateClient,
  deleteClient,
  getClientKeys,
  generateNewKey,
  importClientKey,
  getKeystoreFileForClient,
  uploadCertificateAndEventuallyPrivateKey,
  uploadCertificateNotPrivateKey,
  generateNewKeypairAndCertificate,
  generateNewCertificateWithNewKeyPair,
  getClientSecret,
  regenerateClientSecret,
  getClientAuthenticatorProviders,
  updateClientAuthenticator,
  regenerateRegistrationAccessToken,
  getClientRoles,
  createClientRole,
  deleteClientRole,
  getClientScopes,
  createClientScope,
  deleteClientScope,
  getClientSessions,
  getClientEvents,
  getClientAdvanced,
  createAdvancedSettings,
  getServiceAccountRoles,
  assignRolesToServiceAccount,
  getAssignRoles,
  unassignRole,
  downloadAdaptorConfigs,
  
  // Sessions Management
  getSessions,
  getActiveSessions,
  getActiveSessionsByRealmAndClient,
  getAllSessions,
  deleteSession,
  getActiveSessionsList,
  
  // Events & Monitoring
  getAuthenticationHistory,
  getAdminEvents,
  getAdminEventsList,
  getUserEvents,
  getUserManagementEvents,
  getAdminEventsList2,
  getLoginEvents,
  sysCheck,
  getDashboardOverview,
  getRealInfo,
  
  // Initial Access Tokens
  createNewInitialAccessToken,
  getNewInitialAccessTokens,
  deleteInitialAccessToken,
  
  // Authentication Data & Integration
  getAuthenticationData,
  getIntegrated,

  assignRolesToClient,
  
  // Realm Settings
  getKeysForRealmSettings,
  getAddProviderListForEvents,
  addProviderForEvents,
  deleteProviderForEvents,
  getSecurityDefenses,
  updateSecurityDefenses,
  getLoginSettings,
  updateLoginSettings,
  getEmailSettings,
  updateEmailSettings,
  testEmailConnection,
  getThemeSettings,
  updateThemeSettings,
  getEventsSettings,
  updateEventsSettings,
  clearUserEvents,
  clearAdminEvents,
  addSavedTypesForEvents,
  getSessionsSettings,
  updateSessionsSettings,
  getTokensSettings,
  updateTokensSettings,
  getClientPolicies,
  createClientPolicies,
  getUserProfileSettings,
  updateUserProfileSettings,
  deleteUserProfileSettings,
  getUserRegistrationRoles,
  getUserRegistrationGroups,
  getUserRegistrationGroupsList,
  addGroupsToUserRegistration,
  unassignRoleFromUserRegistration,
  unassignGroupFromUserRegistration,
  getAssignRolesList,
  getAssignGroupsList,
  assignRolesToUserRegistration,
  
  // Authentication Flows
  getAuthenticationFlows,
  createAuthenticationFlow,
  deleteAuthenticationFlowById,
  getFlowExecutions,
  updateExecution,
  deleteExecution,
  getExecutionConfig,
  saveExecutionConfig,
  getAuthProvidersList,
  addStepToFlow,
  addSubflow,
  copyAuthenticationFlow,
  getRequiredActionsForAuth,
  updateRequiredActionForAuth,
  getAuthenticationConfig,
  getConfigSetting,
  updateConfigSetting,
  getAuthenticationPolicies,
  updateAuthenticationPolicies,
  
  // Identity Providers
  getIdpInstances,
  createIdpInstance,
  deleteIdpInstance,
  getSingleInstanceSettings,
  updateSingleInstanceSettings,
  getMappersList,
  getMapperTypes,
  createMapper,
  getMapperDetails,
  updateMapperDetails,
  deleteMapperDetails,
  getAdminEventsForInstance,
  importConfigForMetadata,
  
  // User Federation
  getUserFederationComponents,
  createSingleComponent,
  deleteSingleComponent,
  getSingleComponent,
  updateSingleComponent,
  getComponentMappers,
  getMapperOptions,
  createComponentMapper,
  deleteComponentMapper,
  
  // Periodic User Count Update
  updateUserCount,
  startUserCountUpdate,
  getserviceaccountuser
};


/***/ }),

/***/ 5378:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const path = __webpack_require__(6928);
const fs = __webpack_require__(9896);
const https = __webpack_require__(5692);
const axios = __webpack_require__(8938);
const FormData = __webpack_require__(2305);
const logger = __webpack_require__(7484);

const isConfigured = () =>
  Boolean(process.env.NOTIFICATION_ENGINE_BASE_URL?.trim()) &&
  Boolean(process.env.NOTIFICATION_ENGINE_API_KEY);

const httpsAgent = () => {
  if (process.env.NOTIFICATION_ENGINE_TLS_REJECT_UNAUTHORIZED === 'false') {
    return new https.Agent({ rejectUnauthorized: false });
  }
  return undefined;
};

const normalizeRecipients = (to) => {
  if (Array.isArray(to)) {
    return to.map((r) => String(r).trim()).filter(Boolean).join(',');
  }
  return String(to || '')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean)
    .join(',');
};

/**
 * Send email via external Notification Engine (multipart POST).
 * @see tb-SIEM/Backend emailService — POST {base}/notifications/emails
 */
const sendEmail = async ({ to, subject, body, html, text, attachments = [], priority }) => {
  if (!isConfigured()) {
    const err = new Error(
      'Notification engine requires NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY'
    );
    err.status = 500;
    throw err;
  }

  const recipients = normalizeRecipients(to);
  if (!recipients) {
    const err = new Error('Email recipients missing or empty');
    err.status = 400;
    throw err;
  }

  const bodyContent = body ?? html ?? text ?? '';
  if (!subject || !bodyContent) {
    const err = new Error('Email subject and body are required');
    err.status = 400;
    throw err;
  }

  const base = process.env.NOTIFICATION_ENGINE_BASE_URL.trim().replace(/\/$/, '');
  const url = `${base}/notifications/emails`;
  const form = new FormData();
  form.append('to', recipients);
  form.append('subject', subject);
  form.append('body', bodyContent);
  form.append(
    'priority',
    priority || process.env.NOTIFICATION_ENGINE_EMAIL_PRIORITY || 'normal'
  );

  for (const att of attachments) {
    const filePath = att.path || att.filepath;
    if (!filePath) continue;
    if (!fs.existsSync(filePath)) {
      throw new Error(`Attachment not found: ${filePath}`);
    }
    const filename = att.filename || path.basename(filePath);
    form.append('attachments', fs.createReadStream(filePath), { filename });
  }

  const response = await axios.post(url, form, {
    headers: {
      ...form.getHeaders(),
      'X-API-Key': process.env.NOTIFICATION_ENGINE_API_KEY,
    },
    httpsAgent: httpsAgent(),
    timeout: Number(process.env.NOTIFICATION_ENGINE_TIMEOUT_MS) || 60000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });

  const messageId =
    response.data?.messageId ?? response.data?.id ?? response.data?.message_id;

  logger.info('Notification engine email sent', {
    recipients: recipients.split(',').length,
    subject,
  });

  return {
    success: true,
    messageId: messageId != null ? String(messageId) : undefined,
  };
};

/**
 * Send SMS via external Notification Engine (JSON POST).
 * POST {base}/notifications/sms  { to, message }
 */
const sendSms = async ({ to, message }) => {
  if (!isConfigured()) {
    const err = new Error(
      'Notification engine requires NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY'
    );
    err.status = 500;
    throw err;
  }

  const recipients = normalizeRecipients(to);
  if (!recipients) {
    const err = new Error('SMS recipient(s) missing or empty');
    err.status = 400;
    throw err;
  }

  const body = String(message ?? '').trim();
  if (!body) {
    const err = new Error('SMS message is required');
    err.status = 400;
    throw err;
  }

  const base = process.env.NOTIFICATION_ENGINE_BASE_URL.trim().replace(/\/$/, '');
  const url = `${base}/notifications/sms`;

  const response = await axios.post(
    url,
    { to: recipients, message: body },
    {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': process.env.NOTIFICATION_ENGINE_API_KEY,
      },
      httpsAgent: httpsAgent(),
      timeout: Number(process.env.NOTIFICATION_ENGINE_TIMEOUT_MS) || 60000,
    }
  );

  const messageId =
    response.data?.messageId ?? response.data?.id ?? response.data?.message_id;

  logger.info('Notification engine SMS sent', {
    recipients: recipients.split(',').length,
  });

  return {
    success: true,
    messageId: messageId != null ? String(messageId) : undefined,
  };
};

module.exports = {
  isConfigured,
  sendEmail,
  sendSms,
  normalizeRecipients,
};


/***/ }),

/***/ 5457:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const csv = __webpack_require__(7048);
const { Readable } = __webpack_require__(2203);

const csvParser = {};

csvParser.parseCsvFile = (file) => {
  return new Promise((resolve, reject) => {
    try {
      if (!file || !file.buffer) {
        return reject(new Error("Invalid file input"));
      }

      const results = [];
      const stream = Readable.from(file.buffer);

      stream
        .pipe(csv({
          mapHeaders: ({ header }) => header.trim()
        }))
        .on("data", (row) => {
          results.push(row);
        })
        .on("error", (err) => {
          return reject(err); 
        })
        .on("end", () => {
          resolve(results);
        });

    } catch (err) {
      reject(err);
    }
  });
};

module.exports = csvParser;

/***/ }),

/***/ 5461:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const axios = __webpack_require__(8938);
const config = __webpack_require__(669);
const logger = __webpack_require__(7484);
const { getServiceUrl, isServiceHealthy } = __webpack_require__(1490);

/**
 * Service Client for making direct HTTP calls to microservices
 */
class ServiceClient {
  constructor(serviceName) {
    this.serviceName = serviceName;
    this.baseURL = this.getServiceUrl(serviceName);
    this.timeout = config.services[serviceName]?.timeout || 5000;
    this.retries = config.services[serviceName]?.retries || 3;
  }

  /**
   * Get service URL with fallback
   */
  getServiceUrl(serviceName) {
    try {
      return getServiceUrl(serviceName);
    } catch (error) {
      // Fallback to config if service discovery is not initialized
      const service = config.services[serviceName];
      if (!service) {
        throw new Error(`Service ${serviceName} not found in configuration`);
      }
      return service.url;
    }
  }

  /**
   * Create axios instance with default configuration
   */
  createAxiosInstance() {
    return axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': `${config.gateway.name}/${config.gateway.version}`
      }
    });
  }

  /**
   * Make HTTP request with retry logic
   */
  async makeRequest(method, endpoint, data = null, headers = {}, retryCount = 0) {
    try {
      // Check if service is healthy
      const isHealthy = await isServiceHealthy(this.serviceName);
      if (!isHealthy) {
        throw new Error(`Service ${this.serviceName} is not healthy`);
      }

      const axiosInstance = this.createAxiosInstance();
      const requestConfig = {
        method,
        url: endpoint,
        headers: {
          ...headers,
          'X-Gateway-Service': this.serviceName,
          'X-Gateway-Version': config.gateway.version
        }
      };

      if (data) {
        requestConfig.data = data;
      }

      logger.debug(`Making ${method} request to ${this.serviceName}`, {
        endpoint,
        service: this.serviceName,
        url: `${this.baseURL}${endpoint}`
      });

      const response = await axiosInstance(requestConfig);
      
      logger.debug(`Request successful to ${this.serviceName}`, {
        endpoint,
        status: response.status,
        responseTime: response.headers['x-response-time'] || 'unknown'
      });

      return {
        success: true,
        data: response.data,
        status: response.status,
        headers: response.headers
      };

    } catch (error) {
      logger.error(`Request failed to ${this.serviceName}`, {
        endpoint,
        method,
        error: error.message,
        retryCount,
        service: this.serviceName
      });

      // Retry logic
      if (retryCount < this.retries && this.shouldRetry(error)) {
        const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff
        logger.info(`Retrying request to ${this.serviceName}`, {
          endpoint,
          retryCount: retryCount + 1,
          delay
        });
        
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.makeRequest(method, endpoint, data, headers, retryCount + 1);
      }

      return {
        success: false,
        error: error.message,
        status: error.response?.status || 500,
        data: error.response?.data || { error: 'Service unavailable' }
      };
    }
  }

  /**
   * Determine if request should be retried
   */
  shouldRetry(error) {
    if (!error.response) return true; // Network error
    const status = error.response.status;
    return status >= 500 || status === 408 || status === 429; // Server errors, timeout, rate limit
  }

  /**
   * GET request
   */
  async get(endpoint, headers = {}) {
    return this.makeRequest('GET', endpoint, null, headers);
  }

  /**
   * POST request
   */
  async post(endpoint, data = null, headers = {}) {
    return this.makeRequest('POST', endpoint, data, headers);
  }

  /**
   * PUT request
   */
  async put(endpoint, data = null, headers = {}) {
    return this.makeRequest('PUT', endpoint, data, headers);
  }

  /**
   * PATCH request
   */
  async patch(endpoint, data = null, headers = {}) {
    return this.makeRequest('PATCH', endpoint, data, headers);
  }

  /**
   * DELETE request
   */
  async delete(endpoint, headers = {}) {
    return this.makeRequest('DELETE', endpoint, null, headers);
  }

  /**
   * Forward request with proper error handling
   */
  async forwardRequest(req, res, endpoint, method = null) {
    try {
      const requestMethod = method || req.method;
      const requestData = req.body;
      const requestHeaders = { ...req.headers };
      
      // Remove gateway-specific headers
      delete requestHeaders.host;
      delete requestHeaders['x-forwarded-for'];
      delete requestHeaders['x-forwarded-proto'];
      delete requestHeaders['x-forwarded-host'];

      const response = await this.makeRequest(
        requestMethod,
        endpoint,
        requestData,
        requestHeaders
      );

      if (response.success) {
        res.status(response.status).json(response.data);
      } else {
        res.status(response.status).json(response.data);
      }
    } catch (error) {
      logger.error(`Error forwarding request to ${this.serviceName}`, {
        endpoint,
        error: error.message,
        service: this.serviceName
      });

      res.status(503).json({
        error: 'Service temporarily unavailable',
        code: 'SERVICE_UNAVAILABLE',
        service: this.serviceName
      });
    }
  }
}

module.exports = ServiceClient;


/***/ }),

/***/ 5692:
/***/ ((module) => {

"use strict";
module.exports = require("https");

/***/ }),

/***/ 5773:
/***/ ((module) => {

"use strict";
module.exports = require("http-status");

/***/ }),

/***/ 5903:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { verifyToken } = __webpack_require__(6671);

/**
 * Same as gateway verifyToken (JWT + server session; limited when MAX_CONCURRENT_SESSIONS > 0).
 * Used by licensing and other routes that previously used authMiddleware.
 */
const authMiddleware = verifyToken;

module.exports = { authMiddleware };


/***/ }),

/***/ 6308:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

__webpack_require__(7636);
const { Pool } = __webpack_require__(2449);
// const console = require('./console');
const {
  getPrimaryDatabase,
  getSecondaryDatabase,
  shouldRefreshPoolsOnError,
  refreshPoolsIfAllowed,
} = __webpack_require__(4929);

let schemaInitPromise = null;


let cnt = 0;
const createTableQueries = [
  // Enable pgcrypto (for gen_random_uuid)
  `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,

  // Users table
  `CREATE TABLE IF NOT EXISTS users (
   user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) UNIQUE NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   password VARCHAR(255),
   realm VARCHAR(255) DEFAULT 'local',
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

//  `CREATE TABLE IF NOT EXISTS roles (
//           id SERIAL PRIMARY KEY,
//           role_name VARCHAR(255) UNIQUE NOT NULL,
//           product JSONB,
//           status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
//           description TEXT,
//           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//           updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
//         );`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_id UUID;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS realm VARCHAR(255) DEFAULT 'local';`,

  // Local users: restore unique email (SSO lives in sso_users)
  `DROP INDEX IF EXISTS idx_users_keycloak_id_unique;`,
  `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_user_email_key;`,
  `DELETE FROM users u
   WHERE u.user_id IN (
     SELECT user_id FROM (
       SELECT user_id,
              ROW_NUMBER() OVER (PARTITION BY LOWER(user_email) ORDER BY created_at ASC, user_id ASC) AS rn
       FROM users
       WHERE is_deleted = false
     ) d WHERE d.rn > 1
   );`,
  `DO $$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'users'::regclass AND conname = 'users_user_email_key'
     ) THEN
       ALTER TABLE users ADD CONSTRAINT users_user_email_key UNIQUE (user_email);
     END IF;
   EXCEPTION
     WHEN duplicate_object THEN NULL;
     WHEN unique_violation THEN NULL;
   END $$;`,

  // SSO users (Keycloak) — separate from local users
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users'
     ) AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'sso_user_id'
     ) THEN
       ALTER TABLE sso_users RENAME TO sso_users_legacy;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS sso_users (
   sso_user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   keycloak_id VARCHAR(255) NOT NULL,
   realm VARCHAR(255) NOT NULL,
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT true,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   UNIQUE (realm, keycloak_id)
 );`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users_legacy'
     ) THEN
       INSERT INTO sso_users (sso_user_id, keycloak_id, realm, user_name, user_email, user_active_status, created_at, updated_at)
       SELECT l.id, COALESCE(NULLIF(TRIM(l.keycloak_sub), ''), NULLIF(TRIM(l.keycloak_id), ''), l.id::text),
              COALESCE(NULLIF(TRIM(l.realm), ''), 'migrated-realm'),
              COALESCE(NULLIF(TRIM(l.preferred_username), ''), 'sso-user'),
              COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(l.user_email), ''), ''),
              true, COALESCE(l.created_at, CURRENT_TIMESTAMP), COALESCE(l.updated_at, CURRENT_TIMESTAMP)
       FROM sso_users_legacy l
       ON CONFLICT (realm, keycloak_id) DO NOTHING;
     END IF;
   END $$;`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS user_email VARCHAR(100);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS realm VARCHAR(255);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS keycloak_id VARCHAR(255);`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'user_email'
     ) AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'realm'
     ) THEN
       CREATE INDEX IF NOT EXISTS idx_sso_users_realm_email ON sso_users (realm, user_email);
     END IF;
   END $$;`,

  `CREATE TABLE IF NOT EXISTS sso_user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   jwt_id UUID UNIQUE NOT NULL,
   device_info TEXT,
   ip_address TEXT,
   refresh_token TEXT,
   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
 );`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_sso_user_id ON sso_user_sessions(sso_user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_jwt_id ON sso_user_sessions(jwt_id);`,

  // Make password column nullable for existing users table
  `ALTER TABLE users ALTER COLUMN password DROP NOT NULL;`,

  // LDAP integration columns
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_dn VARCHAR(512);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_provider_id VARCHAR(64);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(255);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS designation VARCHAR(255);`,
  `CREATE INDEX IF NOT EXISTS idx_users_ldap_dn ON users (ldap_dn) WHERE ldap_dn IS NOT NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ldap_provider_dn ON users (ldap_provider_id, ldap_dn) WHERE ldap_provider_id IS NOT NULL AND ldap_dn IS NOT NULL;`,

  // Roles
  `CREATE TABLE IF NOT EXISTS roles (
   role_id SERIAL PRIMARY KEY,
   role_name VARCHAR(50) UNIQUE NOT NULL
 );`,

  `CREATE TABLE IF NOT EXISTS user_roles (
 user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
 PRIMARY KEY (user_id, role_id)
);
`,

  // SSO role mappings (must run after roles table exists)
  `CREATE TABLE IF NOT EXISTS sso_user_roles (
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   PRIMARY KEY (sso_user_id, role_id)
 );`,
  `ALTER TABLE sso_user_roles ADD COLUMN IF NOT EXISTS username VARCHAR(255);`,

  // Move legacy SSO rows out of users into sso_users (one-time, if keycloak_id column exists)
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'keycloak_id'
     ) THEN
       INSERT INTO sso_users (sso_user_id, keycloak_id, realm, user_name, user_email, user_contact, user_active_status, first_name, last_name, is_deleted, created_at, updated_at)
       SELECT u.user_id, u.keycloak_id, COALESCE(NULLIF(TRIM(u.realm), ''), 'migrated-realm'), u.user_name, u.user_email, u.user_contact, u.user_active_status, u.first_name, u.last_name, u.is_deleted, u.created_at, u.updated_at
       FROM users u
       WHERE u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> ''
       ON CONFLICT (realm, keycloak_id) DO NOTHING;

       INSERT INTO sso_user_roles (sso_user_id, role_id)
       SELECT su.sso_user_id, ur.role_id
       FROM user_roles ur
       INNER JOIN users u ON u.user_id = ur.user_id
       INNER JOIN sso_users su ON su.keycloak_id = u.keycloak_id
         AND su.realm = COALESCE(NULLIF(TRIM(u.realm), ''), 'migrated-realm')
       WHERE u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> ''
       ON CONFLICT DO NOTHING;

       DELETE FROM user_roles ur
       USING users u
       WHERE ur.user_id = u.user_id AND u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> '';

      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'user_role_groups'
      ) THEN
        DELETE FROM user_role_groups urg
        USING users u
        WHERE urg.user_id = u.user_id AND u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> '';
      END IF;

       DELETE FROM users u WHERE u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> '';
     END IF;
   END $$;`,
  `ALTER TABLE users DROP COLUMN IF EXISTS keycloak_id;`,

  // Role groups
  `CREATE TABLE IF NOT EXISTS role_groups (
   group_id SERIAL PRIMARY KEY,
   group_name VARCHAR(100) UNIQUE NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
  `ALTER TABLE role_groups ADD COLUMN IF NOT EXISTS ldap_dn VARCHAR(512);`,
  `ALTER TABLE role_groups ADD COLUMN IF NOT EXISTS ldap_provider_id VARCHAR(64);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_role_groups_ldap_provider_name ON role_groups (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL;`,

  // LDAP sync audit trail
  `CREATE TABLE IF NOT EXISTS ldap_sync_audit (
   audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sync_type VARCHAR(32) NOT NULL,
   ldap_provider_id VARCHAR(64),
   triggered_by VARCHAR(100) DEFAULT 'api',
   status VARCHAR(32) NOT NULL DEFAULT 'running',
   records_processed INT DEFAULT 0,
   records_created INT DEFAULT 0,
   records_updated INT DEFAULT 0,
   records_deactivated INT DEFAULT 0,
   error_message TEXT,
   started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   completed_at TIMESTAMP
 );`,

  // Mapping roles to groups
  `CREATE TABLE IF NOT EXISTS role_group_mappings (
   id SERIAL PRIMARY KEY,
   group_id INT NOT NULL REFERENCES role_groups(group_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   UNIQUE (group_id, role_id)
 );`,

  // User ↔ Role groups
  `CREATE TABLE IF NOT EXISTS user_role_groups (
   id SERIAL PRIMARY KEY,
   user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
   group_id INT NOT NULL REFERENCES role_groups(group_id) ON DELETE CASCADE,
   UNIQUE (user_id, group_id)
 );`,


  // Products
  `CREATE TABLE IF NOT EXISTS products (
   product_id INT NOT NULL PRIMARY KEY,
   name VARCHAR(100) NOT NULL,
   description TEXT,
   supports_user_limits BOOLEAN DEFAULT true,
   supports_asset_limits BOOLEAN DEFAULT true,
   current_users INT DEFAULT 0,
   current_assets INT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Licenses

  //   `CREATE TABLE IF NOT EXISTS licenses (

  //     license_id SERIAL PRIMARY KEY,

  //     -- Ownership
  //     user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  //     product_id INT REFERENCES products(product_id) ON DELETE CASCADE,

  //     -- License Identity
  //     license_key VARCHAR(150) UNIQUE NOT NULL,

  //     -- Validity Period
  //     start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //     end_date TIMESTAMP NOT NULL,

  //     -- Grace Configuration
  //     grace_days INT DEFAULT 7,
  //     grace_end_date TIMESTAMP GENERATED ALWAYS AS 
  //         (end_date + (grace_days || ' days')::INTERVAL) STORED,

  //     -- Status
  //     status VARCHAR(20) DEFAULT 'issued'
  //         CHECK (status IN ('issued','active','validated','expired','revoked')),

  //     -- Enforcement Mode
  //     enforcement_mode VARCHAR(10) DEFAULT 'hard'
  //         CHECK (enforcement_mode IN ('soft','hard')),

  //     -- Limits
  //     max_users INT,
  //     max_assets INT,
  //     eps_value INT DEFAULT 0,
  //     storage_value NUMERIC(12,2) DEFAULT 0,

  //     -- Renewal & Revocation
  //     renewal_count INT DEFAULT 0,
  //     revoked_reason TEXT,

  //     -- Notification Tracking
  //     warning_sent BOOLEAN DEFAULT FALSE,
  //     expiry_notified BOOLEAN DEFAULT FALSE,
  //     closure_notified BOOLEAN DEFAULT FALSE,
  //     last_notification_sent_at TIMESTAMP,

  //     -- Flexible Metadata
  //     metadata JSONB DEFAULT '{}'::jsonb,

  //     -- Audit Fields
  //     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

  // );`,
  //   `CREATE TABLE IF NOT EXISTS licenses (
  //    license_id SERIAL PRIMARY KEY,
  //    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  //    product_id INT REFERENCES products(product_id) ON DELETE CASCADE,
  //    license_key VARCHAR(100) UNIQUE NOT NULL,
  //    start_date DATE DEFAULT CURRENT_DATE,
  //    end_date DATE,
  //    status VARCHAR(20) DEFAULT 'issued' CHECK (status IN ('issued','active','validated','expired','revoked')),
  //    renewal_count INT DEFAULT 0,
  //    revoked_reason TEXT,
  //    max_users INT,
  //    max_assets INT,
  //    asset_scope TEXT,
  //    enforcement_mode TEXT DEFAULT 'hard',
  //    metadata JSONB DEFAULT '{}'::jsonb,
  //    eps_value INT DEFAULT 0,
  //    storage_value NUMERIC(10,2) DEFAULT 0,

  //    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  //  );`,





  // Password history
  `CREATE TABLE IF NOT EXISTS user_password_history (
   id SERIAL PRIMARY KEY,
   user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
   password_hash TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Password policy
  `CREATE TABLE IF NOT EXISTS password_policy (
   id SERIAL PRIMARY KEY,
   expire_days INT DEFAULT 365,
   min_length INT DEFAULT 8,
   max_length INT DEFAULT 64,
   min_uppercase INT DEFAULT 1,
   min_lowercase INT DEFAULT 1,
   min_digits INT DEFAULT 1,
   min_special INT DEFAULT 1,
   not_recently_used INT DEFAULT 3,
   not_recent_days INT DEFAULT 30,
   not_email BOOLEAN DEFAULT TRUE,
   not_username BOOLEAN DEFAULT TRUE,
   contains_username BOOLEAN DEFAULT FALSE,
   max_auth_age INT DEFAULT 300,
   hashing_algorithm VARCHAR(20) DEFAULT 'argon2'
 );`,

  // Security settings
  `CREATE TABLE IF NOT EXISTS security_settings (
   id SERIAL PRIMARY KEY,
   setting_name VARCHAR(100) UNIQUE NOT NULL,
   setting_value TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
 `INSERT INTO products (product_id, name, description) VALUES
(1, 'tbSIEM', 'SIEM Product'),
(2, 'tbSYSLOG', 'Syslog Management'),
(3, 'tbUEBA', 'User Behavior Analytics'),
(4, 'tbSOAR', 'Security Orchestration'),
(5, 'tbVA', 'Vulnerability Assessment'),
(6, 'tbIAM', 'Identity Access Management'),
(7, 'tbNAC', 'Network Access Control'),
(8, 'tbPATCH', 'Patch Management'),
(9, 'tbPAM', 'Privileged Access Management')
ON CONFLICT (product_id) DO NOTHING;`,

  // i18n translations
  `CREATE TABLE IF NOT EXISTS translations (
   id SERIAL PRIMARY KEY,
   language_code VARCHAR(10) NOT NULL,
   key VARCHAR(100) NOT NULL,
   value TEXT NOT NULL
 );`,

  // WebAuthn credentials (references user_id; email is not unique on users)
  `CREATE TABLE IF NOT EXISTS user_credentials (
   cred_id TEXT PRIMARY KEY,
   user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
   public_key TEXT NOT NULL,
   counter BIGINT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
  `ALTER TABLE user_credentials DROP CONSTRAINT IF EXISTS user_credentials_user_email_fkey;`,
  `ALTER TABLE user_credentials ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(user_id) ON DELETE CASCADE;`,

  // Audit logs
  `CREATE TABLE IF NOT EXISTS audit_logs (
   id SERIAL PRIMARY KEY,
   user_id UUID NULL,
   action VARCHAR(100) NOT NULL,
   details JSONB,
   ip_address VARCHAR(100),
   user_agent TEXT,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Drop legacy logs if exists
  `DROP TABLE IF EXISTS logs;`,

  // Service accounts
  `CREATE TABLE IF NOT EXISTS service_accounts (
   service_account_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   name VARCHAR(100) NOT NULL,
   description TEXT,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_by UUID REFERENCES users(user_id)
 );`,

  // API keys
  `CREATE TABLE IF NOT EXISTS api_keys (
   api_key_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   service_account_id UUID REFERENCES service_accounts(service_account_id) ON DELETE CASCADE,
   key_hash TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP,
   last_used_at TIMESTAMP,
   is_active BOOLEAN DEFAULT true
 );`,

  `ALTER TABLE products
  ADD COLUMN IF NOT EXISTS supports_user_limits BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS supports_asset_limits BOOLEAN DEFAULT true;`,

  `ALTER TABLE products
  ADD COLUMN IF NOT EXISTS current_users INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_assets INT DEFAULT 0;`,

//   `CREATE TABLE IF NOT EXISTS licenses (

//   license_id SERIAL PRIMARY KEY,

//   -- Ownership
//   user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
//   product_id INT REFERENCES products(product_id) ON DELETE CASCADE,

//   -- License Identity
//   license_key VARCHAR(150) UNIQUE NOT NULL,

//   -- Validity Period
//   start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   end_date TIMESTAMP NOT NULL,

//   -- Status
//   status VARCHAR(20) DEFAULT 'issued'
//       CHECK (status IN ('issued','active','validated','expired','revoked')),

//   -- Renewal & Revocation
//   renewal_count INT DEFAULT 0,
//   revoked_reason TEXT,

//   -- Audit Fields
//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );`,

//   `ALTER TABLE licenses
//  ADD COLUMN IF NOT EXISTS max_users INT,
//  ADD COLUMN IF NOT EXISTS max_assets INT,
//  ADD COLUMN IF NOT EXISTS asset_scope TEXT,
//  ADD COLUMN IF NOT EXISTS enforcement_mode TEXT DEFAULT 'hard',
//  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,

//  ADD COLUMN IF NOT EXISTS grace_days INT DEFAULT 7,

//  ADD COLUMN IF NOT EXISTS grace_end_date TIMESTAMP GENERATED ALWAYS AS
//  (end_date + make_interval(days => grace_days)) STORED,

//  ADD COLUMN IF NOT EXISTS eps_value INT DEFAULT 0,
//  ADD COLUMN IF NOT EXISTS storage_value NUMERIC(12,2) DEFAULT 0,

//  ADD COLUMN IF NOT EXISTS warning_sent BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS expiry_notified BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS closure_notified BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS last_notification_sent_at TIMESTAMP;`,

`CREATE TABLE IF NOT EXISTS third_party_urls (
 id SERIAL PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE,
 url TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

  `CREATE TABLE IF NOT EXISTS  cybersio_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    username TEXT,
    product_id TEXT NULL,
    service_name TEXT NULL, 
    method TEXT,
    endpoint TEXT,
    status_code INT,
    ip_address TEXT,
    user_agent TEXT,
    response_time_ms INT,
    metadata JSONB,
    summary TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);`,


// `CREATE TABLE IF NOT EXISTS product_licenses (
//   license_id SERIAL PRIMARY KEY,

//   product_id INT NOT NULL 
//     REFERENCES products(product_id) 
//     ON DELETE RESTRICT,

//   license_key VARCHAR(150) UNIQUE NOT NULL,
//   domain_name TEXT,

//   eps_value INT DEFAULT 0,
//   storage_value NUMERIC(12,2) DEFAULT 0,

//   enforcement_mode VARCHAR(20) DEFAULT 'hard'
//     CHECK (enforcement_mode IN ('hard', 'soft')),

//   start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   end_date TIMESTAMP NOT NULL,

//   grace_days INT DEFAULT 7,

//   grace_end_date TIMESTAMP GENERATED ALWAYS AS 
//     (end_date + make_interval(days => grace_days)) STORED,

//   status VARCHAR(20) DEFAULT 'issued'
//     CHECK (status IN ('issued','active','validated','expired','revoked')),

//   metadata JSONB DEFAULT '{}'::jsonb,

//   renewal_count INT DEFAULT 0,
//   revoked_reason TEXT,

//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );`,


`CREATE TABLE IF NOT EXISTS product_licenses (
  license_id SERIAL PRIMARY KEY,

  product_id INT NOT NULL 
    REFERENCES products(product_id) 
    ON DELETE RESTRICT,

  license_key VARCHAR(150) UNIQUE NOT NULL,
  domain_name TEXT,

  eps_value INT DEFAULT 0,
  storage_value NUMERIC(12,2) DEFAULT 0,

  enforcement_mode VARCHAR(20) DEFAULT 'hard'
    CHECK (enforcement_mode IN ('hard', 'soft')),

  start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  end_date TIMESTAMP NOT NULL,

  grace_days INT DEFAULT 7,

  -- ✅ auto calculated grace end
  grace_end_date TIMESTAMP GENERATED ALWAYS AS 
    (end_date + make_interval(days => grace_days)) STORED,

  status VARCHAR(20) DEFAULT 'issued'
    CHECK (status IN ('issued','active','validated','expired','revoked')),

  metadata JSONB DEFAULT '{}'::jsonb,

  renewal_count INT DEFAULT 0,
  revoked_reason TEXT,

  -- ✅ notification tracking (REQUIRED for your cron)
  warning_sent BOOLEAN DEFAULT FALSE,
  expiry_notified BOOLEAN DEFAULT FALSE,
  closure_notified BOOLEAN DEFAULT FALSE,

  -- ✅ prevent daily email spam
  last_grace_email_sent DATE,

  support_start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  support_end_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,
`ALTER TABLE product_licenses
ADD COLUMN IF NOT EXISTS max_assets INT NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS current_assets INT NOT NULL DEFAULT 0;`
,
`CREATE TABLE IF NOT EXISTS  platform_license (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_key VARCHAR(150) UNIQUE NOT NULL,
    start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    max_admins INT NOT NULL,
    current_admins INT DEFAULT 0,
    max_users INT NOT NULL,
    max_assets INT NOT NULL,
    current_users INT DEFAULT 0 NOT NULL,
    current_assets INT DEFAULT 0 NOT NULL,
    grace_days INT DEFAULT 7,
    grace_end_date TIMESTAMP GENERATED ALWAYS AS (end_date + make_interval(days => grace_days)) STORED,
    metadata JSONB DEFAULT '{}'::jsonb,
    end_date TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'issued'
      CHECK (status IN ('issued','active','validated','expired','revoked')),
    renewal_count INT DEFAULT 0,
    revoked_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    enforcement_mode VARCHAR(20) DEFAULT 'hard'
);`,

`CREATE TABLE IF NOT EXISTS cybersio_assets (
  asset_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_name TEXT NOT NULL,
  user_name TEXT NOT NULL,
  ip_address INET NOT NULL,
  mac_address TEXT ,
  asset_type TEXT ,
  password TEXT NOT NULL,
  operating_system TEXT ,
  protocol TEXT ,
  last_seen_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

`CREATE TABLE IF NOT EXISTS user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

   user_id UUID NOT NULL
     REFERENCES users(user_id)
     ON DELETE CASCADE,

   jwt_id UUID UNIQUE NOT NULL,

   device_info TEXT,
   ip_address TEXT,

   refresh_token TEXT,

   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,

   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
);`,

`CREATE INDEX IF NOT EXISTS  idx_user_sessions_user_id ON user_sessions(user_id);`,

`CREATE INDEX IF NOT EXISTS  idx_user_sessions_jwt_id ON user_sessions(jwt_id);`,

`CREATE INDEX IF NOT EXISTS idx_user_sessions_active ON user_sessions(user_id, is_active, revoked);`
];




// Database functions and triggers to be created after tables
const createFunctionsAndTriggersQueries = (/* unused pure expression or super */ null && ([]));

// Initialize database functions and triggers
const initializeFunctionsAndTriggers = async () => {
  try {
    const pool = await getPrimaryDatabase(); // Always create functions/triggers on primary
    for (const [index, query] of createFunctionsAndTriggersQueries.entries()) {
      await pool.query(query);
      console.log(`Function/trigger created successfully: ${index + 1}`);
      console.info(`Function/trigger created successfully: ${index + 1}`);
    }
  } catch (error) {
    console.error(`Error creating functions/triggers:`, error);
    throw error;
  }
};

/** Idempotent SSO schema repair (runs even if an earlier migration step failed). */
const ensureSsoSchemaQueries = [
  `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,
  `CREATE TABLE IF NOT EXISTS roles (
   role_id SERIAL PRIMARY KEY,
   role_name VARCHAR(50) UNIQUE NOT NULL
 );`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users'
     ) AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'sso_user_id'
     ) THEN
       ALTER TABLE sso_users RENAME TO sso_users_legacy;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS sso_users (
   sso_user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   keycloak_id VARCHAR(255) NOT NULL,
   realm VARCHAR(255) NOT NULL,
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT true,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   UNIQUE (realm, keycloak_id)
 );`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS user_email VARCHAR(100);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS realm VARCHAR(255);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS keycloak_id VARCHAR(255);`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users_legacy'
     ) THEN
       INSERT INTO sso_users (sso_user_id, keycloak_id, realm, user_name, user_email, user_active_status, created_at, updated_at)
       SELECT l.id, COALESCE(NULLIF(TRIM(l.keycloak_sub), ''), NULLIF(TRIM(l.keycloak_id), ''), l.id::text),
              COALESCE(NULLIF(TRIM(l.realm), ''), 'migrated-realm'),
              COALESCE(NULLIF(TRIM(l.preferred_username), ''), 'sso-user'),
              COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(l.user_email), ''), ''),
              true, COALESCE(l.created_at, CURRENT_TIMESTAMP), COALESCE(l.updated_at, CURRENT_TIMESTAMP)
       FROM sso_users_legacy l
       WHERE NOT EXISTS (
         SELECT 1 FROM sso_users su
         WHERE su.realm = COALESCE(NULLIF(TRIM(l.realm), ''), 'migrated-realm')
           AND su.keycloak_id = COALESCE(NULLIF(TRIM(l.keycloak_sub), ''), NULLIF(TRIM(l.keycloak_id), ''), l.id::text)
       )
       ON CONFLICT (realm, keycloak_id) DO NOTHING;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS sso_user_roles (
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   PRIMARY KEY (sso_user_id, role_id)
 );`,
  `ALTER TABLE sso_user_roles ADD COLUMN IF NOT EXISTS username VARCHAR(255);`,
  `CREATE TABLE IF NOT EXISTS sso_user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   jwt_id UUID UNIQUE NOT NULL,
   device_info TEXT,
   ip_address TEXT,
   refresh_token TEXT,
   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
 );`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_sso_user_id ON sso_user_sessions(sso_user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_jwt_id ON sso_user_sessions(jwt_id);`
];

const ensureSsoSchema = async (pool) => {
  for (const [index, sql] of ensureSsoSchemaQueries.entries()) {
    try {
      await pool.query(sql);
    } catch (error) {
      console.error(`SSO schema step failed at index ${index}:`, error.message);
      throw error;
    }
  }
};

const runSchemaMigrations = async () => {
  const pool = await getPrimaryDatabase();
  if (!pool) {
    throw new Error('Primary database pool is not available — check PGHOST/PGUSER/PGPASSWORD/PGDATABASE');
  }

  const failedStatements = [];
  for (const [index, sql] of createTableQueries.entries()) {
    try {
      await pool.query(sql);
      console.log(`table created successfully :  ${index}`);
    } catch (error) {
      failedStatements.push({
        index,
        error: error.message,
      });
      console.error(`Error creating table at index ${index}:`, error.message);
    }
  }

  await ensureSsoSchema(pool);
  console.info('SSO schema ensured (sso_users, sso_user_roles, sso_user_sessions)');

  if (failedStatements.length > 0) {
    const retryFailures = [];

    // Retry failed statements once after the first pass so statements that depend
    // on later-created objects can still succeed on fresh databases.
    for (const failed of failedStatements) {
      try {
        await pool.query(createTableQueries[failed.index]);
        console.log(`retry succeeded for schema statement index: ${failed.index}`);
      } catch (retryError) {
        retryFailures.push({
          index: failed.index,
          error: retryError.message,
        });
        console.error(`Retry failed for schema statement index ${failed.index}:`, retryError.message);
      }
    }

    if (retryFailures.length > 0) {
      throw new Error(
        `Schema migration failed for ${retryFailures.length} statements after retry. ` +
        `First failure index ${retryFailures[0].index}: ${retryFailures[0].error}`
      );
    }
  }

  const requiredTablesCheck = await pool.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('users', 'user_sessions', 'sso_user_sessions')
  `);

  const availableTables = new Set(requiredTablesCheck.rows.map((row) => row.table_name));
  const missingTables = ['users', 'user_sessions', 'sso_user_sessions']
    .filter((name) => !availableTables.has(name));

  if (missingTables.length > 0) {
    throw new Error(`Critical auth/session tables missing: ${missingTables.join(', ')}`);
  }
};

const ensureSchemaInitialized = async () => {
  if (!schemaInitPromise) {
    schemaInitPromise = runSchemaMigrations().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
};

/** Initialize DB pools and run all table migrations (including SSO). */
const initializeDatabase = async () => {
  await getPrimaryDatabase();
  await getSecondaryDatabase();
  await ensureSchemaInitialized();
  console.info('Database connections and schema initialized successfully');
};

const initializeTables = initializeDatabase;
//previous query function -> 
// const query = async (text, params, options = {}) => {
//   const start = Date.now();
//   const { isWrite = false } = options;

//   try {
//     // For write operations, use primary database
//     // For read operations, use secondary database
//     const pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

//     const res = await pool.query(text, params);
//     const duration = Date.now() - start;

//     return res;
//   } catch (error) {
//     console.error('Query error', { text, error, operation: isWrite ? 'write' : 'read' });

//     // If there's an error, try to update the database connections
//     await updatePrimaryAndSecondary();

//     // Retry the query once after updating connections
//     try {
//       const pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
//       const res = await pool.query(text, params);
//       console.info('Query succeeded after connection update');
//       return res;
//     } catch (retryError) {
//       console.error('Query failed after connection update', retryError);

//     }
//   }
// };


const query = async (text, params = [], options = {}) => {
  const start = Date.now();
  const { isWrite = false } = options;

  let pool;
  let client;

  try {
    await ensureSchemaInitialized();

    // Get connection pool
    pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

    if (!pool) {
      throw new Error('Database pool is not available');
    }

    // For large operations, use a dedicated client to avoid connection pool exhaustion
    if (Array.isArray(params) && params.length > 100) {
      client = await pool.connect();
      const res = await client.query(text, params);
      client.release();
      return res;
    }

    // Normal query flow
    const res = await pool.query(text, params);
    const duration = Date.now() - start;

    // Log slow queries
    if (duration > 1000) {
      console.warn(`Slow query detected: ${duration}ms`, {
        query: text.substring(0, 100) + '...',
        operation: isWrite ? 'write' : 'read'
      });
    }

    return res;

  } catch (error) {
    // Ensure client is released on error
    if (client) {
      client.release();
    }

    console.error('Query error', {
      text: text.substring(0, 200) + '...',
      error: error.message,
      operation: isWrite ? 'write' : 'read',
      paramCount: Array.isArray(params) ? params.length : 0
    });

    if (shouldRefreshPoolsOnError(error)) {
      console.info('Attempting to refresh database connections due to connection error');
      await refreshPoolsIfAllowed();

      try {
        pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
        if (!pool) {
          throw new Error('Database pool is still not available after refresh');
        }

        const res = await pool.query(text, params);
        console.info('Query succeeded after connection refresh');
        return res;
      } catch (retryError) {
        console.error('Query failed after connection refresh', {
          error: retryError.message,
          query: text.substring(0, 100) + '...',
        });
        throw retryError;
      }
    }

    throw error;
  }
};




const upsertData = async (tableName, data, uniqueColumns, options = {}) => {
  const columns = Object.keys(data);
  const values = Object.values(data);
  const placeholders = values.map((_, i) => `$${i + 1}`);

  try {
    await ensureSchemaInitialized();

    // Always use primary for writes
    const pool = await getPrimaryDatabase();

    // If no uniqueColumns provided, perform insert only
    if (!uniqueColumns || uniqueColumns.length === 0) {
      const insertQuery = `
        INSERT INTO ${tableName} 
        (${columns.join(', ')}) 
        VALUES (${placeholders.join(', ')})
        RETURNING *
      `;
      const result = await pool.query(insertQuery, values);
      return result.rows[0];
    }

    // Otherwise perform upsert with conflict handling
    const insertPart = `
      INSERT INTO ${tableName} 
      (${columns.join(', ')}) 
      VALUES (${placeholders.join(', ')})
    `;

    const updatePart = `
      UPDATE SET ${columns.map((col, i) => `${col} = $${i + 1}`).join(', ')}
    `;

    const conflictPart = `
      ON CONFLICT (${uniqueColumns.join(', ')}) DO ${updatePart}
    `;

    const query = `${insertPart} ${conflictPart} RETURNING *`;
    const result = await pool.query(query, values);
    return result.rows[0];
  } catch (error) {
    console.error('Upsert error', { tableName, error });

    if (shouldRefreshPoolsOnError(error)) {
      await refreshPoolsIfAllowed();
      return upsertData(tableName, data, uniqueColumns, options);
    }

    throw error;
  }
};


const getStreamingClient = async () => {
  await ensureSchemaInitialized();
  const pool = await getSecondaryDatabase();
  if (!pool) throw new Error('Database pool is not available');
  return pool.connect();
};

// Health check function
const checkDatabaseHealth = async () => {
  try {
    const primary = await getPrimaryDatabase();
    const secondary = await getSecondaryDatabase();

    const primaryHealth = await primary.query('SELECT 1');
    const secondaryHealth = secondary ? await secondary.query('SELECT 1') : null;

    return {
      primary: primaryHealth ? true : false,
      secondary: secondaryHealth ? true : false
    };
  } catch (error) {
    console.error('Database health check failed:', error);
    if (shouldRefreshPoolsOnError(error)) {
      await refreshPoolsIfAllowed();
    }
    return {
      primary: false,
      secondary: false,
    };
  }
};

// Export functions and pools
module.exports = {
  initializeDatabase,
  initializeTables,
  ensureSsoSchema,
  query,
  upsertData,
  checkDatabaseHealth,
  getStreamingClient
};


/***/ }),

/***/ 6534:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const { validationResult } = __webpack_require__(7975);
const { asyncHandler } = __webpack_require__(6743);
const { verifyToken } = __webpack_require__(6671);
const { requireLdapConfigured } = __webpack_require__(8176);
const ldapController = __webpack_require__(7593);
const { ldapSyncValidation } = __webpack_require__(828);

const router = express.Router();

router.use(express.json({ limit: '1mb' }));

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  return next();
};

router.post(
  '/test-connection',
  verifyToken,
  requireLdapConfigured,
  ldapSyncValidation,
  validateRequest,
  asyncHandler(ldapController.testConnection)
);

router.post(
  '/sync-users',
  verifyToken,
  requireLdapConfigured,
  ldapSyncValidation,
  validateRequest,
  asyncHandler(ldapController.syncUsers)
);

router.post(
  '/sync-groups',
  verifyToken,
  requireLdapConfigured,
  ldapSyncValidation,
  validateRequest,
  asyncHandler(ldapController.syncGroups)
);

module.exports = router;


/***/ }),

/***/ 6536:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const axios = __webpack_require__(8938);
const https = __webpack_require__(5692);
const dotenv = __webpack_require__(818);
dotenv.config();

const { sendEmailNotification, createITSMTicket } = __webpack_require__(4383);

const username = process.env.USERNAME_SIEM;
const password = process.env.PASSWORD_SIEM;

const auth = {
  username,
  password
};

const headers = {
  'Content-Type': 'application/json'
};

const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

const getSeverity = (level) => {
    if (level >= 12) return "Critical";
    if (level >= 10) return "High";
    if (level >= 5) return "Medium";
    if (level >= 1) return "Low";
    return "Unknown";
  };
  
  
/*
================================================
ALERT TEMPLATE GENERATOR
================================================
*/
function generateAlertBlock(source) {

  console.log(source);

    const agentIp = source?.agent?.ip;
    const agentName = source?.agent?.name;
    const agentId = source?.agent?.id;
  
    const isAgentBased = agentIp && agentName && agentId;
  
    const alertName = source?.decoder?.name || source?.rule?.description || "Security Alert";
    const description = source?.rule?.description || "Security alert triggered";
  
    const timestamp = source?.timestamp || source?.["@timestamp"] || "N/A";
    // const severity = source?.rule?.level || "N/A";
    // const severity = severityMap[source?.rule?.level] || source?.rule?.level;
    const severity = getSeverity(source?.rule?.level) || source?.rule?.level;
    const ruleId = source?.rule?.id || "N/A";
    const ruleLevel = source?.rule?.level || "N/A";
  
    const channel = source?.data?.win?.system?.channel || "N/A";
    const systemTime = source?.data?.win?.system?.systemTime || "N/A";
    const storePath = source?.data?.win?.eventdata?.storePath || "N/A";
  
    const location = source?.location || "N/A";
    const inputType = source?.input?.type || "N/A";
    const id = source?.id || source?._id || "N/A";
  
    const srcIP = source?.data?.src_ip || "N/A";
    const device = source?.data?.device_name || source?.data?.device_model || "N/A";
    const Full_log = source?.full_log || "N/A";
  
    // const script =
    //   source?.data?.script ||
    //   source?.data?.command ||
    //   source?.data?.message ||
    //   "N/A";
  
    return `
  <div style="margin-bottom:40px;border:1px solid #000;font-family:Arial">
  
  <table width="100%" border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse">
  
  <!-- ALERT NAME -->
  <tr style="background:#c00000;color:white;font-weight:bold;text-align:center">
  <td colspan="2">Alert Name</td>
  </tr>
  
  <tr style="background:#e6e6e6;text-align:center;font-weight:bold">
  <td colspan="2">${alertName}</td>
  </tr>
  
  <!-- ALERT DESCRIPTION -->
  <tr style="background:#c00000;color:white;font-weight:bold;text-align:center">
  <td colspan="2">Alert Description</td>
  </tr>
  
  <tr>
  <td colspan="2">
  <b>Alert Description:</b> ${description}
  </td>
  </tr>
  
  <!-- ALERT SUMMARY -->
  <tr style="background:#c00000;color:white;font-weight:bold;text-align:center">
  <td colspan="2">Alert Summary</td>
  </tr>
  
  <tr><td><b>Alert ID</b></td><td>${id}</td></tr>
  <tr><td><b>Alert Date and Time</b></td><td>${timestamp}</td></tr>
  <tr><td><b>Severity</b></td><td>${severity}</td></tr>
  <tr><td><b>Rule ID</b></td><td>${ruleId}</td></tr>
  <tr><td><b>Rule Level</b></td><td>${ruleLevel}</td></tr>
  
  ${
    isAgentBased
    ? `
  <tr><td><b>Agent Name</b></td><td>${agentName}</td></tr>
  <tr><td><b>Agent IP</b></td><td>${agentIp}</td></tr>
  <tr><td><b>Agent ID</b></td><td>${agentId}</td></tr>
  `
    : `
  <tr><td><b>Source IP</b></td><td>${srcIP}</td></tr>
  <tr><td><b>Device</b></td><td>${device}</td></tr>
  `
  }
  
  <tr><td><b>Channel</b></td><td>${channel}</td></tr>
  <tr><td><b>System Time</b></td><td>${systemTime}</td></tr>
  <tr><td><b>Location</b></td><td>${location}</td></tr>
  <tr><td><b>Input Type</b></td><td>${inputType}</td></tr>
  <!-- <tr><td><b>Store Path</b></td><td>${storePath}</td></tr> -->
  <tr>
  <td width="30%"><b>Store Path</b></td>
  <td width="70%" style="word-break:break-all;">
    ${storePath}
  </td>
</tr>

<td colspan="2">${Full_log}</td>
  
  
  
  </table>
  
  </div>
  `;
  }


/*
================================================
MAIN ALERT FUNCTION
================================================
*/

const getAgentRulesSpecificOrAbove = async () => {

  try {

    const apiUrl = `${process.env.TBSIEM_INDEXER}tbsiem-*/_search`;

    const requestData = {
      size: 1000,
      query: {
        bool: {
          must: [
            {
              range: {
                timestamp: {
                  gte: "now-1m",
                  lte: "now"
                }
              }
            },
            {
              range: {
                "rule.level": {
                  gte: process.env.SIEM_RULE_LEVEL
                }
              }
            }
          ]
        }
      }
    };

    const response = await axios.post(apiUrl, requestData, {
      headers,
      auth,
      httpsAgent
    });

    const hits = response?.data?.hits?.hits;

    if (!hits || hits.length === 0) {
      return {
        status: 200,
        message: "No alerts found"
      };
    }

    let combinedHtml = `
      <div style="font-family:Arial;">
        <h2 style="color:#c00000;">
           CyberSIO tbSIEM Alerts (${hits.length})
        </h2>
      `;

    let successfulTickets = 0;
    let errors = [];

    for (const hit of hits) {

      const source = hit?._source;

      combinedHtml += generateAlertBlock(source);

      try {

        const ticket = await createITSMTicket(source, 'SIEM');

        if (ticket?.success) successfulTickets++;

      } catch (err) {

        errors.push({
          rule_id: source?.rule?.id,
          error: err.message
        });

      }

    }

    combinedHtml += `</div>`;

    await sendEmailNotification({
      to: process.env.ALERT_RECIPIENT_EMAIL.split(','),
      subject: ` ${hits.length} SIEM Alerts Detected`,
      html: combinedHtml
    }, 'SIEM');



    return {
      status: 200,
      total_alerts: hits.length,
      successful_tickets: successfulTickets,
      errors
    };

  } catch (error) {

    console.error("Error fetching alerts:", error.message);

    return {
      status: 500,
      message: error.message
    };

  }

};



module.exports = {
  getAgentRulesSpecificOrAbove
};

/***/ }),

/***/ 6621:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

__webpack_require__(7636);
const crypto = __webpack_require__(6982);
const axios = __webpack_require__(8938);
const config = __webpack_require__(669);
const logger = __webpack_require__(7484);
const {
  isAccessTokenSessionValid,
  isRefreshTokenSessionValid,
  touchUserSession,
  trimActiveSessionsForNewLogin
} = __webpack_require__(9719);
const {
  getSessionLifetimeSeconds,
  getAccessTokenExpiresIn,
  getRefreshTokenExpiresIn
} = __webpack_require__(1227);
const { getServiceUrl, isServiceHealthy } = __webpack_require__(1490);
const { parseServiceBaseUrl } = __webpack_require__(4409);
const { query } = __webpack_require__(6308);
const { getPrimaryDatabase } = __webpack_require__(4929);
const { getUserTypeFromRoles } = __webpack_require__(4547);
const jwt = __webpack_require__(829);
const bcrypt = __webpack_require__(4729);
const ldapAuthService = __webpack_require__(941);
const { isLdapAuthConfigured } = __webpack_require__(4412);
const { log } = __webpack_require__(4236);
const { ApiError } = __webpack_require__(6743);

// Local helpers for tokens, formatting, and password policy
const BCRYPT_ROUNDS = Math.min(
  15,
  Math.max(10, Number.parseInt(process.env.BCRYPT_ROUNDS, 10) || 12)
);

const isBcryptHash = (value) =>
  typeof value === 'string' && /^\$2[aby]\$/.test(value);

const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);

const verifyStoredPassword = async (plain, stored) => {
  if (plain == null || stored == null) return false;
  const s = String(stored);
  if (isBcryptHash(s)) return bcrypt.compare(plain, s);
  return plain === s;
};

const mapSsoUserRow = (row) => ({
  ...row,
  user_id: row.sso_user_id,
  account_type: 'sso'
});

const isSsoAccount = (user) => user?.account_type === 'sso' || Boolean(user?.sso_user_id);

const resolveAccountTypeFromToken = (decoded) => {
  if (decoded?.account_type === 'sso' || decoded?.auth_provider === 'keycloak') return 'sso';
  if (decoded?.account_type === 'local') return 'local';
  return 'local';
};

const resolveUserIdFromToken = (decoded, accountType = 'local') => {
  if (accountType === 'sso') return decoded?.sso_user_id || decoded?.user_id;
  return decoded?.user_id || decoded?.admin_id;
};

/** Load local or SSO user row with role/group aggregates. */
const loadUserAccountById = async (userId, accountType = 'local') => {
  if (accountType === 'sso') {
    const result = await query(
      `SELECT su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm,
              su.keycloak_id, su.first_name, su.last_name, su.user_contact,
              COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
       FROM sso_users su
       LEFT JOIN sso_user_roles sur ON su.sso_user_id = sur.sso_user_id
       LEFT JOIN roles r ON sur.role_id = r.role_id
       WHERE su.sso_user_id = $1 AND su.is_deleted = false
       GROUP BY su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm,
                su.keycloak_id, su.first_name, su.last_name, su.user_contact`,
      [userId]
    );
    if (!result.rows[0]) return null;
    return mapSsoUserRow({ ...result.rows[0], groups: [] });
  }

  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id, u.realm,
            COALESCE(array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL), '{}'::text[]) AS groups,
            COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
     FROM users u
     LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
     LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
     LEFT JOIN user_roles ur ON u.user_id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.role_id
     WHERE u.user_id = $1 AND u.is_deleted = false
     GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id, u.realm`,
    [userId]
  );
  if (!result.rows[0]) return null;
  return { ...result.rows[0], account_type: 'local' };
};

const buildCurrentUserResponse = async (user, decoded, accountType) => {
  let rbacCatalogProfile = null;
  try {
    if (accountType === 'sso') {
      const profileBody = await fetchRbacCatalogSsoUserProfile(
        user.sso_user_id || user.user_id,
        user.realm || decoded.realm || decoded.keycloak_realm
      );
      if (profileBody?.success && profileBody.data) rbacCatalogProfile = profileBody.data;
    } else {
      const profileBody = await fetchRbacCatalogExternalUserProfile(user.user_name);
      if (profileBody?.success && profileBody.data) rbacCatalogProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC profile fetch failed for current user', {
      accountType,
      error: e.message,
      userId: user.user_id
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogProfile);
  const formatted = formatUser({
    ...user,
    iam_roles: decoded.iam_roles || user.iam_roles || [],
    keycloak_realm_roles: decoded.keycloak_realm_roles || user.keycloak_realm_roles || [],
    keycloak_client_roles: decoded.keycloak_client_roles || user.keycloak_client_roles || {}
  });
  let ssoIdpTbiamRoles = [];
  if (accountType === 'sso') {
    const ssoUserContext = { ...user, ...formatted, liveKeycloakRolesFetched: user.liveKeycloakRolesFetched };
    ssoIdpTbiamRoles = collectSsoIdpTbiamRoles(ssoUserContext, decoded);
    const mergedClientRoles = mergeKeycloakClientRoles(
      formatted.keycloak_client_roles,
      decoded.keycloak_client_roles
    );
    const decodedClientRoles = Object.values(mergedClientRoles).flatMap((roles) =>
      Array.isArray(roles) ? roles : []
    );
    const legacyRoleSources = [
      formatted.roles,
      decoded.roles,
      decoded.iam_roles,
      decoded.keycloak_realm_roles,
      decodedClientRoles,
      formatted.iam_roles,
      formatted.keycloak_realm_roles,
      Object.values(formatted.keycloak_client_roles || {}).flatMap((roles) =>
        Array.isArray(roles) ? roles : []
      )
    ];
    formatted.roles = buildSsoIamRoles(mergeRoleNames(...legacyRoleSources), ssoIdpTbiamRoles);
    if (ssoIdpTbiamRoles.length) {
      formatted.iam_roles = ssoIdpTbiamRoles;
    }
  }

  formatted.roles = resolveDisplayRoleNames({
    userRoles: formatted.roles,
    rbacClaims,
    rbacProfile: rbacCatalogProfile
  });

  return {
    success: true,
    message: 'Current user retrieved',
    account_type: accountType,
    realm: formatted.realm || decoded.realm || decoded.keycloak_realm || null,
    user: formatted,
    permissions: decoded.permissions?.length
      ? decoded.permissions
      : rbacClaims.permissions,
    role_name:
      accountType === 'sso' && ssoIdpTbiamRoles.length
        ? ssoIdpTbiamRoles
        : decoded.role_name?.length
          ? decoded.role_name
          : rbacClaims.roleNames,
    rbacCatalogExternalUserProfile: rbacCatalogProfile
  };
};

const formatUser = (user) => ({
  user_id: user.user_id,
  sso_user_id: user.sso_user_id || null,
  account_type: user.account_type || (user.sso_user_id ? 'sso' : 'local'),
  admin_id: user.admin_id,
  user_name: user.user_name,
  user_email: user.user_email,
  user_active_status: user.user_active_status,
  realm: user.realm || user.keycloak_realm || null,
  groups: Array.isArray(user.groups) ? user.groups : [],
  roles: Array.isArray(user.roles) ? user.roles : [],
  iam_roles: Array.isArray(user.iam_roles) ? user.iam_roles : [],
  keycloak_realm: user.keycloak_realm || user.realm || null,
  keycloak_realm_roles: Array.isArray(user.keycloak_realm_roles) ? user.keycloak_realm_roles : [],
  keycloak_client_roles:
    user.keycloak_client_roles && typeof user.keycloak_client_roles === 'object'
      ? user.keycloak_client_roles
      : {}
});

const formatUserBasic = (user) => ({
  user_id: user.user_id,
  user_email: user.user_email,
  created_at: user.created_at
});

const extractRbacClaims = (rbacProfile) => {
  if (!rbacProfile || typeof rbacProfile !== 'object') {
    return {
      roleNames: [],
      permissions: []
    };
  }

  const roleNames = new Set();
  const permissions = new Set();

  const pushText = (value, target) => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) {
        target.add(trimmed);
      }
    }
  };

  const collectPermissionValue = (entry) => {
    if (typeof entry === 'string') {
      pushText(entry, permissions);
      return;
    }

    if (Array.isArray(entry)) {
      entry.forEach((item) => pushText(item, permissions));
      return;
    }

    if (entry && typeof entry === 'object') {
      pushText(entry.permission_name, permissions);
    }
  };

  (rbacProfile.roles_summary || []).forEach((summary) => {
    pushText(summary?.role_name, roleNames);
  });

  (rbacProfile.role_assignments || []).forEach((assignment) => {
    pushText(assignment?.role?.role_name, roleNames);
    (assignment?.catalog_permissions || []).forEach((permission) => {
      pushText(permission?.permission_name, permissions);
    });
  });

  (rbacProfile.casbin_roles || []).forEach((role) => {
    pushText(role, roleNames);
  });

  (rbacProfile.catalog_permissions || []).forEach((permission) => {
    pushText(permission?.permission_name, permissions);
  });

  (rbacProfile.casbin_implicit_permissions || []).forEach(collectPermissionValue);

  return {
    roleNames: [...roleNames],
    permissions: [...permissions]
  };
};

/** Short-lived storage for browser redirect SSO (avoid tokens in query strings). */
const pendingSsoSessions = new Map();
const PENDING_SSO_TTL_MS = parseInt(process.env.IAM_SSO_PENDING_TTL_MS || '120000', 10);

const cleanupPendingSso = () => {
  const now = Date.now();
  for (const [k, v] of pendingSsoSessions.entries()) {
    if (v.expiresAt <= now) pendingSsoSessions.delete(k);
  }
};
setInterval(cleanupPendingSso, 60 * 1000).unref();

const normalizeTbiamRoleKey = (role) =>
  String(role || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');

const isTbiamCatalogRoleName = (role) => {
  const key = normalizeTbiamRoleKey(role);
  if (!key) return false;
  if (key === 'tbiam-admin' || key === 'tbiam-read-only-user') return true;
  if (key === 'tbiam-user' || key === 'tbiam-manager') return true;
  return /^tbiam-(user|manager)-\d+$/.test(key);
};

/** TB IAM catalog roles from IdP only (token / Keycloak), never from gateway DB `user.roles`. */
const collectTbiamRolesFromUser = (user = {}) => {
  const out = new Set();
  const push = (r) => {
    if (isTbiamCatalogRoleName(r)) out.add(normalizeTbiamRoleKey(r));
  };
  (user.iam_roles || []).forEach(push);
  (user.keycloak_realm_roles || []).forEach(push);
  const clientRoles = user.keycloak_client_roles;
  if (clientRoles && typeof clientRoles === 'object') {
    for (const roles of Object.values(clientRoles)) {
      if (Array.isArray(roles)) roles.forEach(push);
    }
  }
  return [...out];
};

const normalizeTbiamRoleNameList = (roles) =>
  [...new Set((Array.isArray(roles) ? roles : []).map(normalizeTbiamRoleKey).filter(Boolean))].sort();

const stripTbiamCatalogRoles = (roles) =>
  (Array.isArray(roles) ? roles : [])
    .map((role) => String(role || '').trim())
    .filter((role) => role && !isTbiamCatalogRoleName(role));

/** Legacy admin aliases injected by expandEquivalentRoles — not real IdP IAM assignments. */
const SSO_IAM_SYNTHETIC_ROLE_KEYS = new Set([
  'cybersio-admin',
  'admin',
  'tbsiemadmin',
  'tbiam-admin'
]);

const stripSsoIamSyntheticRoles = (roles) =>
  (Array.isArray(roles) ? roles : [])
    .map((role) => String(role || '').trim())
    .filter((role) => {
      if (!role) return false;
      if (isTbiamCatalogRoleName(role)) return false;
      return !SSO_IAM_SYNTHETIC_ROLE_KEYS.has(normalizeTbiamRoleKey(role));
    });

/**
 * SSO/IAM role list: non-catalog roles preserved; TB IAM catalog roles come only from IdP (no admin aliases).
 */
const buildSsoIamRoles = (existingRoles, idpTbiamRoles, syncedTbiamRoles = null) => {
  const tbiam = normalizeTbiamRoleNameList(
    syncedTbiamRoles?.length ? syncedTbiamRoles : idpTbiamRoles
  );
  return mergeRoleNames(stripSsoIamSyntheticRoles(existingRoles), tbiam);
};

/** Keep non-catalog roles; replace TB IAM catalog roles with the IdP (or post-sync) set. */
const buildRolesWithIdpTbiam = (existingRoles, idpTbiamRoles, syncedTbiamRoles = null) => {
  const tbiam = normalizeTbiamRoleNameList(
    syncedTbiamRoles?.length ? syncedTbiamRoles : idpTbiamRoles
  );
  return expandEquivalentRoles(mergeRoleNames(stripTbiamCatalogRoles(existingRoles), tbiam));
};

const hasLiveKeycloakRoleMappings = (user = {}, decoded = {}) =>
  Boolean(
    user.liveKeycloakRolesFetched ||
    (Array.isArray(user.keycloak_realm_roles) && user.keycloak_realm_roles.length > 0) ||
    Object.values(user.keycloak_client_roles || {}).some(
      (roles) => Array.isArray(roles) && roles.length > 0
    ) ||
    (Array.isArray(decoded.keycloak_realm_roles) && decoded.keycloak_realm_roles.length > 0) ||
    Object.values(decoded.keycloak_client_roles || {}).some(
      (roles) => Array.isArray(roles) && roles.length > 0
    )
  );

/** TB IAM catalog roles for SSO: prefer Keycloak mappings over stale gateway JWT role lists. */
const collectSsoIdpTbiamRoles = (user = {}, decoded = {}) => {
  if (hasLiveKeycloakRoleMappings(user, decoded)) {
    return collectTbiamRolesFromUser({
      keycloak_realm_roles: mergeRoleNames(
        user.keycloak_realm_roles,
        decoded.keycloak_realm_roles
      ),
      keycloak_client_roles: mergeKeycloakClientRoles(
        user.keycloak_client_roles,
        decoded.keycloak_client_roles
      )
    });
  }
  const iamOnly = collectTbiamRolesFromUser({
    iam_roles: mergeRoleNames(decoded.iam_roles, user.iam_roles)
  });
  if (iamOnly.length) return iamOnly;
  return collectTbiamRolesFromUser({
    iam_roles: mergeRoleNames(decoded.iam_roles, user.iam_roles),
    keycloak_realm_roles: mergeRoleNames(decoded.keycloak_realm_roles, user.keycloak_realm_roles),
    keycloak_client_roles: mergeKeycloakClientRoles(
      user.keycloak_client_roles,
      decoded.keycloak_client_roles
    )
  });
};

const mergeRoleNames = (...roleLists) =>
  [...new Set(roleLists.flatMap((list) => (Array.isArray(list) ? list : []))
    .map((role) => String(role || '').trim())
    .filter(Boolean))];

const mergeKeycloakClientRoles = (...roleMaps) => {
  const out = {};
  for (const map of roleMaps) {
    if (!map || typeof map !== 'object') continue;
    for (const [clientId, roles] of Object.entries(map)) {
      if (!Array.isArray(roles)) continue;
      out[clientId] = mergeRoleNames(out[clientId], roles);
    }
  }
  return out;
};

const expandEquivalentRoles = (roles = []) => {
  const expanded = new Set(
    (Array.isArray(roles) ? roles : [])
      .map((role) => String(role || '').trim())
      .filter(Boolean)
  );
  const lower = new Set([...expanded].map((role) => role.toLowerCase()));

  const hasTbiamAdmin = lower.has('tbiam-admin');
  const hasCybersioAdmin = lower.has('cybersio-admin') || lower.has('admin');

  if (hasTbiamAdmin || hasCybersioAdmin) {
    expanded.add('tbiam-admin');
    expanded.add('cybersio-admin');
    expanded.add('admin');
    expanded.add('tbsiemadmin');
  }

  return [...expanded];
};

const isNumericRoleToken = (role) => /^\d+$/.test(String(role ?? '').trim());

/**
 * Prefer RBAC catalog role names for API responses / localStorage (not numeric role ids).
 */
const resolveDisplayRoleNames = ({
  userRoles = [],
  rbacClaims = null,
  rbacProfile = null
} = {}) => {
  const rbacNames = rbacClaims?.roleNames?.length
    ? rbacClaims.roleNames
    : (rbacProfile?.roles_summary || [])
      .map((summary) => summary?.role_name)
      .filter(Boolean);

  if (rbacNames.length) {
    return expandEquivalentRoles(rbacNames);
  }

  const idToName = new Map(
    (rbacProfile?.roles_summary || [])
      .filter((summary) => summary?.role_id != null && summary?.role_name)
      .map((summary) => [String(summary.role_id), summary.role_name])
  );

  const sourceRoles = Array.isArray(userRoles) ? userRoles : [];
  const resolved = sourceRoles
    .map((role) => {
      const token = String(role ?? '').trim();
      if (!token) return null;
      if (isNumericRoleToken(token) && idToName.has(token)) {
        return idToName.get(token);
      }
      return isNumericRoleToken(token) ? null : role;
    })
    .filter(Boolean);

  if (resolved.length) {
    return expandEquivalentRoles(resolved);
  }

  return expandEquivalentRoles(sourceRoles.filter((role) => !isNumericRoleToken(role)));
};

const tbiamRoleListsEqual = (storedRoles, tokenRoles) => {
  const a = normalizeTbiamRoleNameList(
    (Array.isArray(storedRoles) ? storedRoles : []).filter(isTbiamCatalogRoleName)
  );
  const b = normalizeTbiamRoleNameList(tokenRoles);
  return a.length === b.length && a.every((r, i) => r === b[i]);
};

const httpsAgent = new ((__webpack_require__(5692).Agent))({ rejectUnauthorized: false });

const getRbacServiceBaseUrl = async () => {
  try {
    if (await isServiceHealthy('rbac')) return getServiceUrl('rbac');
  } catch (e) {
    logger.warn('RBAC service discovery failed, using env URL', { error: e.message });
  }
  return parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://localhost:5003');
};

const syncTbiamRolesToRbacCatalog = async (externalUserId, roleNames) => {
  const id = String(externalUserId || '').trim();
  const names = (Array.isArray(roleNames) ? roleNames : []).filter(isTbiamCatalogRoleName);
  if (!id || names.length === 0) return null;
  const rbacUrl = await getRbacServiceBaseUrl();
  const url = `${rbacUrl}/api/v1/rbac/catalog/external-users/${encodeURIComponent(id)}/sync-roles`;
  const response = await axios.post(url, { role_names: names }, {
    timeout: 20000,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    httpsAgent
  });
  return response.data;
};

/** Sync SSO user roles into RBAC sso_user_role_mappings (realm-scoped). */
const syncSsoRolesToRbacCatalog = async ({ ssoUserId, realm, keycloakId, username, roleNames }) => {
  const names = (Array.isArray(roleNames) ? roleNames : [])
    .map((r) => normalizeTbiamRoleKey(r))
    .filter(isTbiamCatalogRoleName);
  if (!ssoUserId || !realm) return null;
  const rbacUrl = await getRbacServiceBaseUrl();
  const url = `${rbacUrl}/api/v1/rbac/catalog/sso-user-role-mappings/sync`;
  const response = await axios.post(
    url,
    {
      sso_user_id: String(ssoUserId),
      realm: String(realm),
      keycloak_id: keycloakId ? String(keycloakId) : null,
      username: username ? String(username) : null,
      role_names: names
    },
    {
      timeout: 20000,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      httpsAgent
    }
  );
  return response.data;
};

// const generateToken = (user) => {
//  console.log("user in generateToken>>>>>>>", user);
//   const payload = {
//     user_id: user.user_id,
//     username: user.user_name,
//     email: user.user_email,
//     roles: user.roles || [],
//     groups: user.groups || [],
//     admin_id: user.admin_id || null
//   };
//   const secret = process.env.JWT_SECRET || 'supersecretkey';
//   const expiresIn = process.env.JWT_EXPIRES_IN || '15m';
//   return jwt.sign(payload, secret, { expiresIn });
// };

const generateToken = (sessionData) => {
  const payload = {
    user_id: sessionData.user_id,
    sso_user_id: sessionData.sso_user_id || null,
    account_type: sessionData.account_type || 'local',
    realm: sessionData.realm || sessionData.keycloak_realm || null,
    username: sessionData.user_name,
    email: sessionData.user_email,
    roles: sessionData.roles || [],
    groups: sessionData.groups || [],
    admin_id: sessionData.admin_id || null,
    role_name: Array.isArray(sessionData.rbac_role_names) ? sessionData.rbac_role_names : [],
    permissions: Array.isArray(sessionData.rbac_permissions) ? sessionData.rbac_permissions : [],
    iam_roles: Array.isArray(sessionData.iam_roles) ? sessionData.iam_roles : [],
    keycloak_realm_roles: Array.isArray(sessionData.keycloak_realm_roles)
      ? sessionData.keycloak_realm_roles
      : [],
    keycloak_client_roles:
      sessionData.keycloak_client_roles && typeof sessionData.keycloak_client_roles === 'object'
        ? sessionData.keycloak_client_roles
        : {},
    auth_provider: sessionData.auth_provider || null,

    // IMPORTANT
    session_id: sessionData.session_id,
    jwt_id: sessionData.jwt_id
  };

  const secret = process.env.JWT_SECRET || 'supersecretkey';

  const expiresIn =
    (process.env.JWT_EXPIRY && String(process.env.JWT_EXPIRY).trim()) ||
    getAccessTokenExpiresIn() ||
    process.env.JWT_EXPIRES_IN ||
    '15m';

  return jwt.sign(payload, secret, { expiresIn });
};
// const generateRefreshToken = (user) => {
//   const payload = { user_id: user.user_id };
//   const secret = process.env.JWT_REFRESH_SECRET || 'refreshsecretkey';
//   const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
//   return jwt.sign(payload, secret, { expiresIn });
// };
const generateRefreshToken = (sessionData) => {
  const payload = {
    user_id: sessionData.user_id,
    sso_user_id: sessionData.sso_user_id || null,
    account_type: sessionData.account_type || 'local',
    auth_provider: sessionData.auth_provider || null,
    session_id: sessionData.session_id,
    jwt_id: sessionData.jwt_id
  };

  const secret =
    process.env.JWT_REFRESH_SECRET ||
    'refreshsecretkey';

  const expiresIn =
    getRefreshTokenExpiresIn() ||
    process.env.JWT_REFRESH_EXPIRES_IN ||
    '7d';

  return jwt.sign(payload, secret, { expiresIn });
};
/**
 * Decode Keycloak access token without verification to extract roles
 */
const decodeKeycloakToken = (accessToken) => {
  try {
    // Decode without verification to extract payload
    const decoded = jwt.decode(accessToken, { complete: true });
    if (!decoded || !decoded.payload) {
      logger.warn('Failed to decode Keycloak access token');
      return null;
    }

    const payload = decoded.payload;
    logger.debug('Decoded Keycloak token payload', {
      sub: payload.sub,
      resource_access: payload.resource_access
    });

    return payload;
  } catch (error) {
    logger.error('Failed to decode Keycloak access token', { error: error.message });
    return null;
  }
};

/**
 * Extract IAM roles from Keycloak token resource_access for client "1234"
 */
const extractIamRolesFromKeycloakToken = (keycloakToken, iamClientId) => {
  const cid = iamClientId || process.env.IAM_CLIENT_ID;
  if (!keycloakToken || !keycloakToken.resource_access || !cid) return [];
  const clientAccess = keycloakToken.resource_access[cid];
  if (clientAccess && Array.isArray(clientAccess.roles)) return clientAccess.roles;
  return [];
};

const extractKeycloakRolesFromToken = (keycloakToken) => {
  const realmRoles =
    keycloakToken?.realm_access && Array.isArray(keycloakToken.realm_access.roles)
      ? [...keycloakToken.realm_access.roles]
      : [];
  const clientRoles = {};
  if (keycloakToken?.resource_access && typeof keycloakToken.resource_access === 'object') {
    for (const [clientId, access] of Object.entries(keycloakToken.resource_access)) {
      if (access && Array.isArray(access.roles)) clientRoles[clientId] = [...access.roles];
    }
  }
  return { realmRoles, clientRoles };
};

/**
 * Keycloak admin API helpers
 */
const getKeycloakAdminToken = async () => {
  const kc = getKeycloakConfig();
  const tokenUrl = `${kc.baseUrl}/realms/master/protocol/openid-connect/token`;
  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: kc.clientId,
    client_secret: kc.clientSecret
  });
  const response = await axios.post(tokenUrl, params, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 15000,
    httpsAgent: new ((__webpack_require__(5692).Agent))({ rejectUnauthorized: false })
  });
  console.log('response.data in getKeycloakAdminToken>>>>>>>', response.data);
  return response.data?.access_token;
};

const fetchKeycloakRealmRolesForUser = async (adminToken, keycloakUserId, realm = null) => {
  const kc = getKeycloakConfig(realm ? { realm } : {});
  console.log('kc in fetchKeycloakRealmRolesForUser>>>>>>>', keycloakUserId);
  const url = `${kc.baseUrl}/admin/realms/${kc.realm}/users/${keycloakUserId}/role-mappings/realm`;
  const response = await axios.get(url, {
    headers: { Authorization: `Bearer ${adminToken}` },
    timeout: 15000,
    httpsAgent: new ((__webpack_require__(5692).Agent))({ rejectUnauthorized: false })
  });
  console.log('response.data in fetchKeycloakRealmRolesForUser>>>>>>>', response.data);
  const roles = Array.isArray(response.data) ? response.data : [];
  console.log('roles in fetchKeycloakRealmRolesForUser>>>>>>>', roles);
  return roles.map(r => r.name).filter(Boolean);
};

const fetchKeycloakAllRoleMappingsForUser = async (adminToken, keycloakUserId, realm = null) => {
  const kc = getKeycloakConfig(realm ? { realm } : {});
  const url = `${kc.baseUrl}/admin/realms/${kc.realm}/users/${keycloakUserId}/role-mappings`;
  const response = await axios.get(url, {
    headers: { Authorization: `Bearer ${adminToken}` },
    timeout: 15000,
    httpsAgent: new ((__webpack_require__(5692).Agent))({ rejectUnauthorized: false })
  });

  const body = response.data && typeof response.data === 'object' ? response.data : {};
  const realmRoles = Array.isArray(body.realmMappings)
    ? body.realmMappings.map((r) => r?.name).filter(Boolean)
    : [];
  const clientRoles = {};
  const clientMappings = body.clientMappings && typeof body.clientMappings === 'object'
    ? body.clientMappings
    : {};

  for (const [clientId, mapping] of Object.entries(clientMappings)) {
    const roles = Array.isArray(mapping?.mappings)
      ? mapping.mappings.map((r) => r?.name).filter(Boolean)
      : [];
    if (roles.length) {
      clientRoles[clientId] = roles;
    }
  }

  return { realmRoles, clientRoles };
};

const syncKeycloakRolesToSsoUser = async (ssoUserId, roleNames, username = null) => {
  const names = normalizeTbiamRoleNameList(roleNames).filter(isTbiamCatalogRoleName);
  const safeUsername = username ? String(username).trim() : null;

  await query('BEGIN', [], { isWrite: true });
  try {
    await query(`DELETE FROM sso_user_roles WHERE sso_user_id = $1`, [ssoUserId], { isWrite: true });

    const assigned = [];
    for (const roleName of names) {
      const roleInsert = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        [roleName],
        { isWrite: true }
      );
      const roleId = roleInsert.rows[0].role_id;
      assigned.push(roleInsert.rows[0].role_name);
      await query(
        `INSERT INTO sso_user_roles (sso_user_id, role_id, username)
         VALUES ($1, $2, $3)
         ON CONFLICT (sso_user_id, role_id)
         DO UPDATE SET username = COALESCE(EXCLUDED.username, sso_user_roles.username)`,
        [ssoUserId, roleId, safeUsername],
        { isWrite: true }
      );
    }

    await query('COMMIT', [], { isWrite: true });
    return assigned;
  } catch (e) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    throw e;
  }
};

const validatePassword = async (password, username, email, lastHashes = []) => {
  if (!password || password.length < 8) return 'Password must be at least 8 characters';
  if (username && password.toLowerCase().includes(String(username).toLowerCase())) return 'Password cannot contain username';
  if (email) {
    const local = String(email).split('@')[0];
    if (password.toLowerCase().includes(local.toLowerCase())) return 'Password cannot contain email local part';
  }
  for (const prev of lastHashes) {
    if (prev != null && (await verifyStoredPassword(password, prev))) {
      return 'Cannot reuse a recent password';
    }
  }
  return null;
};

/**
 * Get Auth service URL
 */
const getAuthServiceUrl = async () => {
  try {
    const isHealthy = await isServiceHealthy('auth');
    if (!isHealthy) {
      throw new Error('Auth service is not healthy');
    }
    return getServiceUrl('auth');
  } catch (error) {
    logger.error('Failed to get Auth service URL', { error: error.message });
    throw error;
  }
};

/**
 * Get Keycloak configuration
 */
const parseJsonEnvObject = (raw, fallback = {}) => {
  if (raw == null || String(raw).trim() === '') return fallback;
  try {
    return JSON.parse(String(raw).trim());
  } catch (e) {
    logger.warn('Failed to parse JSON env value', { error: e.message });
    return fallback;
  }
};

let cachedIamRealmClients = null;

const getIamRealmClientsMap = () => {
  if (cachedIamRealmClients) return cachedIamRealmClients;
  cachedIamRealmClients = parseJsonEnvObject(process.env.IAM_REALM_CLIENTS, {});
  return cachedIamRealmClients;
};

const getDefaultIamRealm = () => {
  const fromList = String(process.env.IAM_REALMS || '')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean)[0];
  return fromList || process.env.IAM_REALM || 'master';
};

const parseRedirectUriAllowlist = () => {
  const raw =
    process.env.IAM_REDIRECT_URI_ALLOWLIST || process.env.IAM_REDIRECT_URI || '';
  return String(raw)
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
};

const resolveIamRedirectUri = (requestedUri, realmKey) => {
  const allowlist = parseRedirectUriAllowlist();
  const realmClients = getIamRealmClientsMap();
  const perRealm = realmClients[realmKey] || {};
  const fromRealm =
    perRealm.redirectUri || perRealm.redirect_uri || null;
  const fallback = process.env.IAM_REDIRECT_URI || allowlist[0] || null;

  let chosen = requestedUri || fromRealm || fallback;
  if (!chosen) return null;

  if (allowlist.length > 0 && !allowlist.includes(chosen)) {
    logger.warn('redirect_uri not in IAM_REDIRECT_URI_ALLOWLIST; using realm/default', {
      requested: requestedUri,
      realm: realmKey
    });
    chosen = fromRealm && allowlist.includes(fromRealm)
      ? fromRealm
      : allowlist.includes(fallback)
        ? fallback
        : allowlist[0];
  }
  return chosen;
};

/**
 * Realm list for login dropdown (from IAM_REALMS env; never throws).
 */
const listKeycloakRealmsForSelection = () => {
  const labels = parseJsonEnvObject(process.env.IAM_REALM_LABELS, {});
  const realmsRaw = process.env.IAM_REALMS || process.env.IAM_REALM || 'master';
  const realmNames = String(realmsRaw)
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  const realms = realmNames.map((realm) => ({
    realm,
    name: realm,
    id: realm,
    label: labels[realm] || realm
  }));

  return {
    success: true,
    realms,
    data: { realms }
  };
};

const getKeycloakConfig = (options = {}) => {
  const realmKey = String(options.realm || getDefaultIamRealm()).trim();
  const realmClients = getIamRealmClientsMap();
  const perRealm = realmClients[realmKey] || {};

  const clientId =
    perRealm.clientId ||
    perRealm.client_id ||
    process.env.IAM_CLIENT_ID ||
    'cybersio';
  const clientSecret =
    perRealm.clientSecret ||
    perRealm.client_secret ||
    process.env.IAM_CLIENT_SECRET ||
    null;
  const redirectUri = resolveIamRedirectUri(options.redirectUri, realmKey);

  return {
    baseUrl: process.env.IAM_BASE_URL,
    realm: realmKey,
    clientId,
    clientSecret,
    redirectUri
  };
};

const encodeSsoState = (payload) =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');

const decodeSsoState = (state) => {
  if (!state || String(state).trim() === '') return null;
  const s = String(state).trim();
  try {
    return JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  } catch (e1) {
    try {
      return JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
    } catch (e2) {
      return null;
    }
  }
};

/**
 * Generate Keycloak authorization URL
 */
const getKeycloakAuthUrl = (options = {}) => {
  const kc = getKeycloakConfig(options);
  if (!kc.baseUrl || !kc.realm || !kc.clientId || !kc.redirectUri) {
    throw new Error(
      'IAM SSO is not configured: set IAM_BASE_URL, IAM_REALMS, IAM_REALM_CLIENTS (or IAM_CLIENT_ID/SECRET), IAM_REDIRECT_URI'
    );
  }
  const state = encodeSsoState({
    realm: kc.realm,
    redirectUri: kc.redirectUri,
    ts: Date.now()
  });
  const params = new URLSearchParams({
    client_id: kc.clientId,
    redirect_uri: kc.redirectUri,
    response_type: 'code',
    scope: 'openid profile email',
    state
  });
  return `${kc.baseUrl}/realms/${kc.realm}/protocol/openid-connect/auth?${params.toString()}`;
};

const getKeycloakSsoLoginRedirect = (options = {}) => {
  const authUrl = getKeycloakAuthUrl(options);
  const kc = getKeycloakConfig(options);
  return {
    authUrl,
    redirectUrl: authUrl,
    clientId: kc.clientId,
    realm: kc.realm,
    redirectUri: kc.redirectUri
  };
};

/**
 * Exchange authorization code for tokens
 */
const exchangeCodeForTokens = async (code, options = {}) => {
  try {
    const config = getKeycloakConfig(options);
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    const response = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: code,
      redirect_uri: config.redirectUri
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new ((__webpack_require__(5692).Agent))({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak tokens exchanged successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to exchange code for tokens', { error: error.message });
    throw error;
  }
};

/**
 * Build user profile from access token JWT when userinfo endpoint is unavailable.
 */
const keycloakUserFromAccessToken = (accessToken, iamClientId) => {
  const decoded = decodeKeycloakToken(accessToken);
  if (!decoded?.sub) return null;

  let iamRoles = extractIamRolesFromKeycloakToken(decoded, iamClientId);
  const kr = extractKeycloakRolesFromToken(decoded);

  return {
    sub: decoded.sub,
    preferred_username: decoded.preferred_username || decoded.username || decoded.sub,
    email: decoded.email || decoded.mail || decoded.upn || null,
    given_name: decoded.given_name || null,
    family_name: decoded.family_name || null,
    iam_roles: iamRoles,
    keycloak_realm_roles: kr.realmRoles,
    keycloak_client_roles: kr.clientRoles
  };
};

const SSO_PLACEHOLDER_EMAIL_DOMAIN = 'sso.local';

const normalizeSsoEmailLocalPart = (value, maxLen = 50) => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (normalized || 'user').slice(0, maxLen);
};

/**
 * sso_users.user_email is NOT NULL; Keycloak may omit email on userinfo/JWT.
 */
const resolveSsoUserEmail = ({ email, username, realm, keycloakId, fallbackEmail }) => {
  const direct = String(email || '').trim();
  if (direct.includes('@')) {
    return direct.slice(0, 100);
  }

  const existing = String(fallbackEmail || '').trim();
  if (existing.includes('@')) {
    return existing.slice(0, 100);
  }

  const local = normalizeSsoEmailLocalPart(username || keycloakId, 50);
  const realmPart = normalizeSsoEmailLocalPart(realm, 30);
  return `${local}@${realmPart}.${SSO_PLACEHOLDER_EMAIL_DOMAIN}`.slice(0, 100);
};

/**
 * Align Keycloak host/realm with token `iss` (handles IAM_BASE_URL port drift vs issuer).
 */
const mergeKeycloakConfigFromTokenIss = (config, accessToken) => {
  const decoded = decodeKeycloakToken(accessToken);
  if (!decoded?.iss) return config;

  try {
    const issUrl = new URL(decoded.iss);
    const issRealm = decoded.iss.match(/\/realms\/([^/]+)\/?$/i)?.[1];
    const baseUrl = `${issUrl.protocol}//${issUrl.host}`;
    return {
      ...config,
      baseUrl,
      realm: issRealm || config.realm
    };
  } catch {
    return config;
  }
};

/**
 * Get user info from Keycloak (must use same realm as code exchange — from options/state).
 */
const getKeycloakUserInfo = async (accessToken, options = {}) => {
  let config = getKeycloakConfig(options);
  config = mergeKeycloakConfigFromTokenIss(config, accessToken);
  const userInfoUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/userinfo`;

  try {
    const response = await axios.get(userInfoUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      timeout: 10000,
      httpsAgent
    });

    logger.info('Keycloak user info retrieved successfully', { realm: config.realm });
    return response.data;
  } catch (error) {
    const status = error.response?.status;
    logger.warn('Keycloak userinfo request failed; falling back to JWT claims', {
      realm: config.realm,
      baseUrl: config.baseUrl,
      status,
      error: error.message
    });

    const fromToken = keycloakUserFromAccessToken(accessToken, config.clientId);
    if (fromToken) return fromToken;

    logger.error('Failed to get Keycloak user info', { error: error.message, status });
    const err = new Error(
      status === 401
        ? 'Keycloak userinfo unauthorized — check IAM_REALM_CLIENTS secret and IAM_BASE_URL (issuer port)'
        : error.message
    );
    err.status = status || 502;
    throw err;
  }
};

/**
 * Create or update user from Keycloak data
 */
const createOrUpdateUserFromKeycloak = async (
  keycloakUser,
  keycloakAccessToken = null,
  iamClientId = null,
  realm = null
) => {
  try {
    const { sub: keycloakId, preferred_username: username, email, given_name: firstName, family_name: lastName } =
      keycloakUser;
    const realmName = String(realm || getKeycloakConfig().realm || '').trim();
    if (!realmName) {
      const err = new Error('Keycloak realm is required for SSO user provisioning');
      err.status = 500;
      throw err;
    }

    const safeUsername = String(username || keycloakId || 'sso-user').trim();

    let iamRoles = Array.isArray(keycloakUser.iam_roles) ? keycloakUser.iam_roles : [];
    let keycloakRealmRoles = Array.isArray(keycloakUser.keycloak_realm_roles)
      ? keycloakUser.keycloak_realm_roles
      : [];
    let keycloakClientRoles =
      keycloakUser.keycloak_client_roles && typeof keycloakUser.keycloak_client_roles === 'object'
        ? keycloakUser.keycloak_client_roles
        : {};
    if (keycloakAccessToken) {
      const decodedToken = decodeKeycloakToken(keycloakAccessToken);
      if (decodedToken) {
        iamRoles = extractIamRolesFromKeycloakToken(decodedToken, iamClientId);
        const kr = extractKeycloakRolesFromToken(decodedToken);
        keycloakRealmRoles = kr.realmRoles;
        keycloakClientRoles = kr.clientRoles;
        logger.info('Extracted IAM roles from Keycloak access token', {
          userId: keycloakId,
          realm: realmName,
          iamRoles,
          keycloakRealmRoles
        });
      }
    }

    if ((!iamRoles.length || !collectTbiamRolesFromUser({ iam_roles: iamRoles, keycloak_realm_roles: keycloakRealmRoles, keycloak_client_roles: keycloakClientRoles }).length) && keycloakId) {
      try {
        const adminToken = await getKeycloakAdminToken();
        const realmRoleNames = await fetchKeycloakRealmRolesForUser(adminToken, keycloakId, realmName);
        if (realmRoleNames.length) {
          keycloakRealmRoles = realmRoleNames;
          logger.info('Enriched SSO roles from Keycloak admin API', {
            userId: keycloakId,
            realm: realmName,
            keycloakRealmRoles
          });
        }
      } catch (e) {
        logger.warn('Keycloak admin role fetch skipped', { error: e.message, keycloakId });
      }
    }

    const existingUser = await query(
      `SELECT su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm,
              COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
       FROM sso_users su
       LEFT JOIN sso_user_roles sur ON su.sso_user_id = sur.sso_user_id
       LEFT JOIN roles r ON sur.role_id = r.role_id
       WHERE su.realm = $1 AND su.keycloak_id = $2 AND su.is_deleted = false
       GROUP BY su.sso_user_id, su.user_name, su.user_email, su.user_active_status, su.realm`,
      [realmName, keycloakId]
    );

    let user;
    if (existingUser.rows.length > 0) {
      const row = existingUser.rows[0];
      const resolvedEmail = resolveSsoUserEmail({
        email,
        username: safeUsername,
        realm: realmName,
        keycloakId,
        fallbackEmail: row.user_email
      });
      await query(
        `UPDATE sso_users
         SET user_name = $1, first_name = $2, last_name = $3, user_email = $4, updated_at = CURRENT_TIMESTAMP
         WHERE sso_user_id = $5`,
        [safeUsername, firstName, lastName, resolvedEmail, row.sso_user_id],
        { isWrite: true }
      );
      user = mapSsoUserRow({
        ...row,
        user_name: safeUsername,
        user_email: resolvedEmail,
        first_name: firstName,
        last_name: lastName
      });
      user.groups = [];
    } else {
      const resolvedEmail = resolveSsoUserEmail({
        email,
        username: safeUsername,
        realm: realmName,
        keycloakId
      });
      if (!String(email || '').trim()) {
        logger.info('SSO user has no Keycloak email; using placeholder', {
          keycloakId,
          realm: realmName,
          userEmail: resolvedEmail
        });
      }

      await query('BEGIN', [], { isWrite: true });

      const userResult = await query(
        `INSERT INTO sso_users (user_name, user_email, first_name, last_name, user_active_status, keycloak_id, realm)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING sso_user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, realm, is_deleted, created_at, updated_at`,
        [safeUsername, resolvedEmail, firstName, lastName, true, keycloakId, realmName],
        { isWrite: true }
      );

      user = mapSsoUserRow(userResult.rows[0]);

      const roleResult = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        ['user'],
        { isWrite: true }
      );

      await query(
        `INSERT INTO sso_user_roles (sso_user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [user.sso_user_id, roleResult.rows[0].role_id],
        { isWrite: true }
      );

      user.roles = [roleResult.rows[0].role_name];
      user.groups = [];

      await query('COMMIT', [], { isWrite: true });
    }

    user.iam_roles = iamRoles;
    user.keycloak_realm_roles = keycloakRealmRoles;
    user.keycloak_client_roles = keycloakClientRoles;
    user.keycloak_realm = realmName;
    user.keycloak_id = keycloakId;

    return user;
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to create/update SSO user from Keycloak', { error: error.message });
    throw error;
  }
};

/**
 * Issue gateway JWT after Keycloak SSO (same shape as local login / finalizeUserLogin).
 */
const finalizeSsoLogin = async (user, tokens, reqMeta = {}, kcOpts = {}) => {
  const kcConfig = getKeycloakConfig(kcOpts);
  const realm = user.realm || kcConfig.realm;
  const existingUserRoles = Array.isArray(user.roles) ? [...user.roles] : [];
  const tbiamRoles = collectTbiamRolesFromUser(user);
  const storedTbiamRoles = (user.roles || []).filter(isTbiamCatalogRoleName);
  const rolesChanged = !tbiamRoleListsEqual(storedTbiamRoles, tbiamRoles);
  const shouldSyncRoles =
    rolesChanged || tbiamRoles.length > 0 || storedTbiamRoles.length > 0;

  if (shouldSyncRoles) {
    if (rolesChanged) {
      logger.info('SSO TB IAM roles changed since last login — updating gateway and RBAC', {
        ssoUserId: user.sso_user_id,
        username: user.user_name,
        previousRoles: normalizeTbiamRoleNameList(storedTbiamRoles),
        currentRoles: tbiamRoles
      });
    }
    try {
      const assigned = await syncKeycloakRolesToSsoUser(
        user.sso_user_id,
        tbiamRoles,
        user.user_name
      );
      user.roles = buildSsoIamRoles(
        existingUserRoles,
        tbiamRoles,
        assigned?.length ? assigned : tbiamRoles
      );
    } catch (e) {
      logger.warn('TB IAM role sync to SSO DB failed', { error: e.message, ssoUserId: user.sso_user_id });
    }
    try {
      await syncSsoRolesToRbacCatalog({
        ssoUserId: user.sso_user_id,
        realm,
        keycloakId: user.keycloak_id,
        username: user.user_name,
        roleNames: tbiamRoles
      });
    } catch (e) {
      logger.warn('TB IAM role sync to RBAC SSO catalog failed', {
        error: e.message,
        ssoUserId: user.sso_user_id,
        realm
      });
    }
  }

  const { session } = await createUserSession(user, reqMeta);
  const sessionPayload = {
    ...user,
    session_id: session.session_id,
    jwt_id: session.jwt_id,
    account_type: 'sso',
    auth_provider: 'keycloak',
    realm,
    keycloak_realm: realm,
    keycloak_realm_roles: user.keycloak_realm_roles || [],
    keycloak_client_roles: user.keycloak_client_roles || {},
    iam_access_token: tokens.access_token,
    iam_refresh_token: tokens.refresh_token || null
  };

  let rbacCatalogExternalUserProfile = null;
  try {
    const profileBody = await fetchRbacCatalogSsoUserProfile(user.sso_user_id, realm);
    if (profileBody?.success && profileBody.data) {
      rbacCatalogExternalUserProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC catalog profile fetch failed during SSO login', {
      error: e.message,
      username: user.user_name
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
  const mergedRoles = buildSsoIamRoles(user.roles, tbiamRoles);
  sessionPayload.rbac_role_names = tbiamRoles.length ? tbiamRoles : rbacClaims.roleNames;
  sessionPayload.rbac_permissions = rbacClaims.permissions;
  sessionPayload.roles = mergedRoles;
  sessionPayload.iam_roles = tbiamRoles;

  const token = generateToken(sessionPayload);
  const refreshToken = generateRefreshToken(sessionPayload);

  user.keycloak_realm = kcConfig.realm;

  const formattedUser = formatUser({
    ...user,
    roles: resolveDisplayRoleNames({
      userRoles: sessionPayload.roles,
      rbacClaims,
      rbacProfile: rbacCatalogExternalUserProfile
    }),
    iam_roles: sessionPayload.iam_roles,
    rbac_role_names: sessionPayload.rbac_role_names,
    rbac_permissions: sessionPayload.rbac_permissions
  });

  return {
    success: true,
    message: 'SSO login successful',
    account_type: 'sso',
    realm,
    token,
    refreshToken,
    idToken: tokens.id_token || null,
    keycloakAccessToken: tokens.access_token,
    keycloakRefreshToken: tokens.refresh_token,
    iamAccessToken: tokens.access_token,
    iamRefreshToken: tokens.refresh_token,
    permissions: sessionPayload.rbac_permissions,
    role_name: sessionPayload.rbac_role_names,
    rbacCatalogExternalUserProfile,
    user: formattedUser,
    data: formattedUser
  };
};

const storePendingSsoResult = (result) => {
  const id = crypto.randomBytes(16).toString('hex');
  pendingSsoSessions.set(id, { result, expiresAt: Date.now() + PENDING_SSO_TTL_MS });
  return id;
};

const consumePendingSsoResult = (pendingId) => {
  const id = String(pendingId || '').trim();
  if (!id) {
    const err = new Error('pending id is required');
    err.status = 400;
    throw err;
  }
  const entry = pendingSsoSessions.get(id);
  if (!entry || entry.expiresAt <= Date.now()) {
    const err = new Error('Invalid or expired SSO pending id');
    err.status = 400;
    throw err;
  }
  pendingSsoSessions.delete(id);
  return entry.result;
};

/**
 * Keycloak SSO login (authorization code)
 */
const keycloakLogin = async (code, reqMeta = {}, options = {}) => {
  try {
    const kcOpts = { ...options };
    if (options.state) {
      const decoded = decodeSsoState(options.state);
      if (decoded?.realm) kcOpts.realm = decoded.realm;
      if (decoded?.redirectUri) kcOpts.redirectUri = decoded.redirectUri;
    }
    const kcConfig = getKeycloakConfig(kcOpts);
    const tokens = await exchangeCodeForTokens(code, kcOpts);
    const keycloakUser = await getKeycloakUserInfo(tokens.access_token, kcOpts);
    const user = await createOrUpdateUserFromKeycloak(
      keycloakUser,
      tokens.access_token,
      kcConfig.clientId,
      kcConfig.realm
    );
    const result = await finalizeSsoLogin(user, tokens, reqMeta, kcOpts);

    logger.info('Keycloak SSO login successful', {
      userId: user.user_id,
      email: user.user_email,
      username: user.user_name
    });

    return result;
  } catch (error) {
    logger.error('Failed to process Keycloak SSO login', { error: error.message });
    throw error;
  }
};

/**
 * Refresh Keycloak token
 */
const refreshKeycloakToken = async (refreshToken) => {
  try {
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    const response = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new ((__webpack_require__(5692).Agent))({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak token refreshed successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to refresh Keycloak token', { error: error.message });
    throw error;
  }
};

const getRealmFromIdTokenHint = (idTokenHint) => {
  if (!idTokenHint || String(idTokenHint).trim() === '') return null;
  try {
    const decoded = jwt.decode(String(idTokenHint).trim());
    if (!decoded?.iss) return null;
    return decoded.iss.match(/\/realms\/([^/]+)\/?$/i)?.[1] || null;
  } catch {
    return null;
  }
};

const mergeKeycloakConfigFromIdTokenHint = (config, idTokenHint) => {
  if (!idTokenHint) return config;
  try {
    const decoded = jwt.decode(String(idTokenHint).trim());
    if (!decoded?.iss) return config;
    const issUrl = new URL(decoded.iss);
    const issRealm = decoded.iss.match(/\/realms\/([^/]+)\/?$/i)?.[1];
    return {
      ...config,
      baseUrl: `${issUrl.protocol}//${issUrl.host}`,
      realm: issRealm || config.realm
    };
  } catch {
    return config;
  }
};

const resolveKeycloakLogoutOptions = (options = {}) => {
  const realm =
    options.realm ||
    getRealmFromIdTokenHint(options.idTokenHint) ||
    getDefaultIamRealm();
  let config = getKeycloakConfig({ realm });
  if (options.idTokenHint) {
    config = mergeKeycloakConfigFromIdTokenHint(config, options.idTokenHint);
  }
  return config;
};

/**
 * Browser OIDC logout URL (RP-initiated logout).
 */
const getKeycloakLogoutRedirectUrl = (options = {}) => {
  const postLogoutRedirectUri =
    options.postLogoutRedirectUri ||
    options.post_logout_redirect_uri ||
    process.env.IAM_POST_LOGIN_REDIRECT ||
    process.env.FRONTEND_URL ||
    null;
  const idTokenHint = options.idTokenHint || options.id_token_hint || null;
  const config = resolveKeycloakLogoutOptions({ ...options, idTokenHint });

  const params = new URLSearchParams({
    client_id: config.clientId
  });
  if (postLogoutRedirectUri) {
    params.set('post_logout_redirect_uri', postLogoutRedirectUri);
  }
  if (idTokenHint) {
    params.set('id_token_hint', idTokenHint);
  }

  const logoutUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/logout?${params.toString()}`;
  return {
    logoutUrl,
    url: logoutUrl,
    realm: config.realm,
    clientId: config.clientId
  };
};

/**
 * Revoke Keycloak refresh token (back-channel) for the correct realm/client.
 */
const keycloakLogout = async (refreshToken, options = {}) => {
  if (!refreshToken || String(refreshToken).trim() === '') {
    return { message: 'No Keycloak refresh token provided', skipped: true };
  }

  try {
    const config = resolveKeycloakLogoutOptions(options);
    const logoutUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/logout`;

    await axios.post(
      logoutUrl,
      new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret || '',
        refresh_token: refreshToken
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
        httpsAgent,
        validateStatus: (status) => status < 500
      }
    );

    logger.info('Keycloak logout successful', { realm: config.realm });
    return { message: 'Logout successful', realm: config.realm };
  } catch (error) {
    logger.warn('Keycloak back-channel logout failed (non-fatal)', {
      error: error.message,
      status: error.response?.status
    });
    return { message: 'Keycloak logout attempted', ok: false, error: error.message };
  }
};

/**
 * Revoke gateway JWT session from Authorization header (best-effort).
 */
const revokeGatewaySessionFromAuthHeader = async (authHeader) => {
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) return false;
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
    if (decoded.user_id && decoded.session_id) {
      const accountType =
        decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak' ? 'sso' : 'local';
      const userId =
        accountType === 'sso' ? decoded.sso_user_id || decoded.user_id : decoded.user_id;
      await revokeUserSession(userId, decoded.session_id, accountType);
      return true;
    }
  } catch (e) {
    logger.warn('Gateway session revoke on SSO logout skipped', { error: e.message });
  }
  return false;
};

/**
 * Keycloak ROPC (Resource Owner Password Credentials) login
 */
const keycloakRopcLogin = async (username, password, reqMeta = {}) => {
  try {
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    // Request access token using ROPC flow
    const tokenResponse = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'password',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      username: username,
      password: password,
      scope: 'openid profile email'
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 30000,
      httpsAgent: new ((__webpack_require__(5692).Agent))({
        rejectUnauthorized: false
      })
    });

    const tokens = tokenResponse.data;
    logger.info('Keycloak ROPC tokens obtained successfully');

    const keycloakUser = await getKeycloakUserInfo(tokens.access_token, { realm: config.realm });
    const user = await createOrUpdateUserFromKeycloak(
      keycloakUser,
      tokens.access_token,
      config.clientId,
      config.realm
    );
    const result = await finalizeSsoLogin(user, tokens, reqMeta, { realm: config.realm });

    logger.info('Keycloak ROPC login successful', {
      userId: user.user_id,
      email: user.user_email,
      username: user.user_name,
      rbacCatalogProfileAvailable: !!result.rbacCatalogExternalUserProfile
    });

    return {
      ...result,
      message: 'ROPC login successful',
      tbpamToken: null
    };
  } catch (error) {
    logger.error('Failed to process Keycloak ROPC login', {
      error: error.message,
      username: username
    });

    // Handle specific Keycloak errors
    if (error.response?.status === 401) {
      const err = new Error('Invalid username or password');
      err.status = 401;
      throw err;
    } else if (error.response?.status === 400) {
      const err = new Error('Invalid request or user credentials');
      err.status = 400;
      throw err;
    }

    throw error;
  }
};

/**
 * Get all roles
 */
const getAllRoles = async () => {
  try {
    const sql = `
      SELECT role_id, role_name
      FROM roles
      ORDER BY role_id ASC
    `;
    const result = await query(sql);
    console.log("result.rows in getAllRoles>>>>>>>", result.rows);
    logger.debug('All roles retrieved from database', {
      roleCount: result.rows?.length || 0
    });
    return { roles: result.rows };
  } catch (error) {
    logger.error('Failed to get all roles from database', { error: error.message });
    throw error;
  }
};

/**
 * User registration
 */


// ==============================
// PLATFORM LICENSE CHECK (LOCKED)
// ==============================
const buildLicenseLimitError = (isAdmin) => {
  const err = new Error(isAdmin ? 'Admin license limit exceeded' : 'User license limit exceeded');
  err.status = 403;
  err.code = isAdmin ? 'ADMIN_LICENSE_LIMIT_EXCEEDED' : 'USER_LICENSE_LIMIT_EXCEEDED';
  return err;
};

const assertPlatformLicenseForRegistration = async (client, isAdmin) => {
  const usersCountResult = await client.query(
    `SELECT COUNT(*)::INT AS total_users FROM users`
  );

  if ((usersCountResult.rows?.[0]?.total_users || 0) === 0) {
    return { skipLicenseUpdate: true };
  }

  const licenseResult = await client.query(
    `SELECT max_admins, current_admins, max_users, current_users
     FROM platform_license
     WHERE status IN ('active','validated')
     LIMIT 1
     FOR UPDATE`
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    throw err;
  }

  const {
    max_admins,
    current_admins,
    max_users,
    current_users
  } = licenseResult.rows[0];

  if (isAdmin) {
    if (max_admins !== null && current_admins >= max_admins) {
      throw buildLicenseLimitError(true);
    }
  } else if (max_users !== null && current_users >= max_users) {
    throw buildLicenseLimitError(false);
  }

  return { skipLicenseUpdate: false };
};

const incrementPlatformLicenseUsage = async (client, isAdmin) => {
  const column = isAdmin ? 'current_admins' : 'current_users';
  await client.query(
    `UPDATE platform_license
     SET ${column} = ${column} + 1,
         updated_at = CURRENT_TIMESTAMP
     WHERE status IN ('active','validated')`
  );

  logger.info('Platform license usage incremented', {
    licenseBucket: isAdmin ? 'admin' : 'user',
    column
  });
};

const decrementPlatformLicenseUsage = async (isAdmin, licenseId = null) => {
  const column = isAdmin ? 'current_admins' : 'current_users';
  const sql = licenseId
    ? `UPDATE platform_license
       SET ${column} = GREATEST(${column} - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`
    : `UPDATE platform_license
       SET ${column} = GREATEST(${column} - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE status IN ('active','validated')`;

  await query(sql, licenseId ? [licenseId] : [], { isWrite: true });
};

/**
 * Enforce license limits when a user receives their first role (e.g. LDAP user after update).
 */
const assertPlatformLicenseSlotAvailable = async (isAdmin) => {
  const licenseResult = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [],
    { isWrite: true }
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  const lic = licenseResult.rows[0];

  if (isAdmin) {
    if (lic.max_admins != null && lic.current_admins >= lic.max_admins) {
      throw buildLicenseLimitError(true);
    }
  } else if (lic.max_users != null && lic.current_users >= lic.max_users) {
    throw buildLicenseLimitError(false);
  }

  return lic;
};

const fetchUserRoleNames = async (userId) => {
  const { rows } = await query(
    `SELECT r.role_name
     FROM user_roles ur
     INNER JOIN roles r ON r.role_id = ur.role_id
     WHERE ur.user_id = $1`,
    [userId]
  );
  return rows.map((row) => row.role_name);
};

const resolveIsAdminFromRoles = async (roles = []) => {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  const { isAdmin } = await getUserTypeFromRoles(roles);
  return isAdmin;
};

/**
 * When admin ↔ non-admin role changes, enforce platform_license limits (same rules as create user)
 * and return the locked license row for follow-up counter updates.
 */
const assertPlatformLicenseForRoleChange = async (wasAdmin, willBeAdmin) => {
  if (wasAdmin === willBeAdmin) return null;

  const result = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [],
    { isWrite: true }
  );

  if (result.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  const lic = result.rows[0];

  if (!wasAdmin && willBeAdmin) {
    if (lic.max_admins != null && lic.current_admins >= lic.max_admins) {
      const err = new Error('Admin limit reached');
      err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      err.code = 'PLATFORM_ADMIN_LIMIT_REACHED';
      err.details = { current_admins: lic.current_admins, max_admins: lic.max_admins };
      throw err;
    }
  } else if (wasAdmin && !willBeAdmin) {
    if (lic.max_users != null && lic.current_users >= lic.max_users) {
      const err = new Error('User limit reached');
      err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      err.code = 'PLATFORM_USER_LIMIT_REACHED';
      err.details = { current_users: lic.current_users, max_users: lic.max_users };
      throw err;
    }
  }

  return lic;
};

const adjustPlatformLicenseAfterRoleChange = async (licenseRow, wasAdmin, willBeAdmin) => {
  if (!licenseRow || wasAdmin === willBeAdmin) return;

  if (!wasAdmin && willBeAdmin) {
    await query(
      `UPDATE platform_license
       SET current_admins = current_admins + 1,
           current_users = GREATEST(current_users - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [licenseRow.id],
      { isWrite: true }
    );
  } else if (wasAdmin && !willBeAdmin) {
    await query(
      `UPDATE platform_license
       SET current_admins = GREATEST(current_admins - 1, 0),
           current_users = current_users + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [licenseRow.id],
      { isWrite: true }
    );
  }
};


// ==============================
// REGISTER USER (FINAL)
// ==============================
const registerUser = async (userData) => {
  try {
    let {
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id
    } = userData;

    // ==============================
    // DEFAULTS
    // ==============================
    if (!groups || groups.length === 0) groups = [];
    if (!roles || roles.length === 0) roles = ['user'];

    // ==============================
    // DUPLICATE CHECKS
    // ==============================
    const dupUser = await query(
      `SELECT 1 FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
      [username]
    );
    if (dupUser.rowCount > 0) {
      const err = new Error('Username already exists');
      err.status = 409;
      throw err;
    }

    const dupEmail = await query(
      `SELECT 1 FROM users WHERE user_email = $1 AND is_deleted = false LIMIT 1`,
      [email]
    );
    if (dupEmail.rowCount > 0) {
      const err = new Error('Email already exists');
      err.status = 409;
      throw err;
    }

    // ==============================
    // PASSWORD VALIDATION
    // ==============================
    const policyError = await validatePassword(password, username, email, []);
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(password);
    const { isAdmin } = await getUserTypeFromRoles(roles);

    const primaryPool = await getPrimaryDatabase();
    const client = await primaryPool.connect();

    try {
      await client.query('BEGIN');

      const licenseState = await assertPlatformLicenseForRegistration(client, isAdmin);

      const existingDeleted = await client.query(
        `SELECT user_id FROM users WHERE user_email = $1 AND is_deleted = true LIMIT 1`,
        [email]
      );

      let user;
      let userId;

      if (existingDeleted.rowCount > 0) {
        const updateUserQuery = `
          UPDATE users 
          SET user_name = $1,
              password = $2,
              user_contact = $3,
              first_name = $4,
              last_name = $5,
              user_active_status = $6,
              is_deleted = false,
              updated_at = CURRENT_TIMESTAMP,
              admin_id = $8
          WHERE user_email = $7 AND is_deleted = true
          RETURNING *;
        `;

        const userResult = await client.query(updateUserQuery, [
          username,
          hashedPassword,
          user_contact,
          first_name,
          last_name,
          user_active_status,
          email,
          admin_id
        ]);

        user = userResult.rows[0];
        userId = user.user_id;

        await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId]);
      } else {
        const insertUserQuery = `
          INSERT INTO users 
          (user_name, user_email, password, user_contact, first_name, last_name, user_active_status, admin_id, realm)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'local')
          RETURNING *;
        `;

        const userResult = await client.query(insertUserQuery, [
          username,
          email,
          hashedPassword,
          user_contact,
          first_name,
          last_name,
          user_active_status,
          admin_id
        ]);

        user = userResult.rows[0];
        userId = user.user_id;
      }

      const userGroups = [];
      const userRoles = [];

      for (const roleName of roles) {
        const roleResult = await client.query(
          `INSERT INTO roles (role_name)
           VALUES ($1)
           ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
           RETURNING role_id, role_name`,
          [roleName]
        );

        const roleId = roleResult.rows[0].role_id;

        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [userId, roleId]
        );

        userRoles.push(roleName);
      }

      if (!licenseState.skipLicenseUpdate) {
        await incrementPlatformLicenseUsage(client, isAdmin);
      }

      await client.query('COMMIT');

      user.roles = userRoles;
      user.groups = userGroups;

      const { session } = await createUserSession(user, {
        deviceInfo: userData.deviceInfo || null,
        ipAddress: userData.ipAddress || null
      });
      const sessionPayload = {
        ...user,
        session_id: session.session_id,
        jwt_id: session.jwt_id
      };

      const token = generateToken(sessionPayload);
      const refreshToken = generateRefreshToken(sessionPayload);

      return {
        message: 'User created successfully',
        token,
        refreshToken,
        user: formatUser(user)
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }

  } catch (error) {
    logger.error('Failed to register user', {
      error: error.message,
      email: userData?.email,
      username: userData?.username
    });

    throw error;
  }
};

// const platformLicenseMiddleware = async (roles = []) => {
//   const result = await query(
//     `SELECT max_admins, current_admins, max_users, current_users
//      FROM platform_license
//      WHERE status IN ('active','validated')
//      LIMIT 1`
//   );

//   if (result.rowCount === 0) {
//     const err = new Error('No active platform license found');
//     err.status = 403;
//     throw err;
//   }

//   const {
//     max_admins,
//     current_admins,
//     max_users,
//     current_users
//   } = result.rows[0];

//   const isAdmin = roles && roles.includes('admin');

//   if (isAdmin) {
//     if (max_admins !== null && current_admins >= max_admins) {
//       const err = new Error('Admin limit exceeded');
//       err.status = 403;
//       throw err;
//     }
//   } else {
//     if (max_users !== null && current_users >= max_users) {
//       const err = new Error('User limit exceeded');
//       err.status = 403;
//       throw err;
//     }
//   }
// };
// const registerUser = async (userData) => {
//   try {
//     let {
//       username,
//       email,
//       password,
//       user_contact,
//       first_name,
//       last_name,
//       user_active_status,
//       groups,
//       roles,
//       admin_id
//     } = userData;
//     platformLicenseMiddleware(roles);
//     console.log('userData', userData);
//     if (!groups || groups.length === 0) groups = [];
//     if (!roles || roles.length === 0) roles = ['user'];

//     const dupUser = await query(`SELECT 1 FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`, [username]);
//     if (dupUser.rowCount > 0) {
//       const err = new Error('Username already exists');
//       err.status = 409;
//       throw err;
//     }

//     const dupEmail = await query(`SELECT 1 FROM users WHERE user_email = $1 AND is_deleted = false LIMIT 1`, [email]);
//     if (dupEmail.rowCount > 0) {
//       const err = new Error('Email already exists');
//       err.status = 409;
//       throw err;
//     }

//     const policyError = await validatePassword(password, username, email, []);
//     if (policyError) {
//       const err = new Error(policyError);
//       err.status = 400;
//       throw err;
//     }

//     const hashedPassword = await hashPassword(password);

//     await query('BEGIN', [], { isWrite: true });

//     const existingDeleted = await query(
//       `SELECT user_id FROM users WHERE user_email = $1 AND is_deleted = true LIMIT 1`,
//       [email]
//     );

//     let user;
//     let userId;
//     if (existingDeleted.rowCount > 0) {
//       const updateUserQuery = `
//         UPDATE users 
//         SET user_name = $1, password = $2, user_contact = $3, first_name = $4, 
//             last_name = $5, user_active_status = $6, is_deleted = false, 
//             updated_at = CURRENT_TIMESTAMP, admin_id = $8 

//         WHERE user_email = $7 AND is_deleted = true
//         RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
//       `;
//       const userResult = await query(updateUserQuery, [
//         username,
//         hashedPassword,
//         user_contact,
//         first_name,
//         last_name,
//         user_active_status,
//         email,
//         admin_id
//       ], { isWrite: true });
//       user = userResult.rows[0];
//       userId = user.user_id;
//       await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });
//       await query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId], { isWrite: true });
//     } else {
//       const insertUserQuery = `
//         INSERT INTO users (user_name, user_email, password, user_contact, first_name, last_name, user_active_status, admin_id)
//         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
//         RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
//       `;
//       const userResult = await query(insertUserQuery, [
//         username,
//         email,
//         hashedPassword,
//         user_contact,
//         first_name,
//         last_name,
//         user_active_status,
//         admin_id
//       ], { isWrite: true });
//       user = userResult.rows[0];
//       userId = user.user_id;
//     }

//     const userGroups = [];
//     const userRoles = [];

//     if (groups.length > 0) {
//       for (const groupName of groups) {
//         const groupInsert = `
//           INSERT INTO role_groups (group_name)
//           VALUES ($1)
//           ON CONFLICT (group_name) DO UPDATE SET group_name = EXCLUDED.group_name
//           RETURNING group_id, group_name;
//         `;
//         const groupResult = await query(groupInsert, [groupName], { isWrite: true });
//         const groupId = groupResult.rows[0].group_id;
//         userGroups.push(groupResult.rows[0].group_name);
//         await query(`INSERT INTO user_role_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, groupId], { isWrite: true });
//         for (const roleName of roles) {
//           const roleResult = await query(
//             `INSERT INTO roles (role_name)
//              VALUES ($1)
//              ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
//              RETURNING role_id, role_name;`,
//             [roleName],
//             { isWrite: true }
//           );
//           const roleId = roleResult.rows[0].role_id;
//           await query(`INSERT INTO role_group_mappings (group_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [groupId, roleId], { isWrite: true });
//           await query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, roleId], { isWrite: true });
//           if (!userRoles.includes(roleResult.rows[0].role_name)) userRoles.push(roleResult.rows[0].role_name);
//         }
//       }
//     } else {
//       for (const roleName of roles) {
//         const roleResult = await query(
//           `INSERT INTO roles (role_name)
//            VALUES ($1)
//            ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
//            RETURNING role_id, role_name;`,
//           [roleName],
//           { isWrite: true }
//         );
//         const roleId = roleResult.rows[0].role_id;
//         await query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, roleId], { isWrite: true });
//         if (!userRoles.includes(roleResult.rows[0].role_name)) userRoles.push(roleResult.rows[0].role_name);
//       }
//     }

//     // Keep platform license usage in sync for every successful active user creation/restoration.
//     await query(
//       `UPDATE platform_license
//        SET current_users = current_users + 1,
//            updated_at = CURRENT_TIMESTAMP`,
//       [],
//       { isWrite: true }
//     );

//     await query('COMMIT', [], { isWrite: true });

//     user.groups = userGroups;
//     user.roles = userRoles;

//     const token = generateToken(user);
//     const refreshToken = generateRefreshToken(user);

//     logger.info('User registered successfully', {
//       userId: user.user_id,
//       email: user.user_email,
//       username: user.user_name
//     });

//     return {
//       message: 'User created successfully',
//       token,
//       refreshToken,
//       user: formatUser(user)
//     };
//   } catch (error) {
//     await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
//     logger.error('Failed to register user', {
//       error: error.message,
//       email: userData?.email,
//       username: userData?.username
//     });
//     throw error;
//   }
// };

/**
 * User login
 */

const createUserSession = async (user, reqMeta = {}) => {
  const jwtId = crypto.randomUUID();
  const sessionLifetimeSeconds = getSessionLifetimeSeconds();
  const sso = isSsoAccount(user);

  await query('BEGIN', [], { isWrite: true });
  try {
    if (sso) {
      await trimActiveSessionsForNewLogin(user.sso_user_id, 'sso');

      const sessionResult = await query(
        `INSERT INTO sso_user_sessions (
           sso_user_id, jwt_id, device_info, ip_address, is_active, revoked, expires_at
         )
         VALUES ($1, $2, $3, $4, true, false, CURRENT_TIMESTAMP + make_interval(secs => $5::double precision))
         RETURNING *`,
        [
          user.sso_user_id,
          jwtId,
          reqMeta.deviceInfo || null,
          reqMeta.ipAddress || null,
          sessionLifetimeSeconds
        ],
        { isWrite: true }
      );

      await query('COMMIT', [], { isWrite: true });
      return { session: sessionResult.rows[0], jwtId };
    }

    await trimActiveSessionsForNewLogin(user.user_id, 'local');

    const sessionResult = await query(
      `INSERT INTO user_sessions (
         user_id, jwt_id, device_info, ip_address, is_active, revoked, expires_at
       )
       VALUES ($1, $2, $3, $4, true, false, CURRENT_TIMESTAMP + make_interval(secs => $5::double precision))
       RETURNING *`,
      [
        user.user_id,
        jwtId,
        reqMeta.deviceInfo || null,
        reqMeta.ipAddress || null,
        sessionLifetimeSeconds
      ],
      { isWrite: true }
    );

    await query('COMMIT', [], { isWrite: true });
    return { session: sessionResult.rows[0], jwtId };
  } catch (err) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => {});
    throw err;
  }
};

const revokeUserSession = async (userId, sessionId, accountType = 'local') => {
  const table = accountType === 'sso' ? 'sso_user_sessions' : 'user_sessions';
  const userCol = accountType === 'sso' ? 'sso_user_id' : 'user_id';
  await query(
    `UPDATE ${table}
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE ${userCol} = $1::uuid
       AND session_id = $2::uuid`,
    [userId, sessionId],
    { isWrite: true }
  );
};

/**
 * Issue JWT session tokens after successful authentication (local, LDAP, or SSO-provisioned).
 */
const finalizeUserLogin = async (user, credentials, options = {}) => {
  const { useLdap = false, tbpamToken = null, tbpamresponse = null } = options;

  const sessionMeta = {
    deviceInfo: credentials.deviceInfo || null,
    ipAddress: credentials.ipAddress || null
  };
  const { session } = await createUserSession(user, sessionMeta);
  const sessionPayload = {
    ...user,
    session_id: session.session_id,
    jwt_id: session.jwt_id
  };

  let rbacCatalogExternalUserProfile = null;
  try {
    const externalUserId = credentials.username || user.user_name;
    const profileBody = await fetchRbacCatalogExternalUserProfile(externalUserId);
    if (profileBody?.success && profileBody.data) {
      rbacCatalogExternalUserProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC catalog external user profile fetch failed during login', {
      error: e.message,
      username: user.user_name
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
  const mergedRoles = expandEquivalentRoles(mergeRoleNames(user.roles, rbacClaims.roleNames));
  sessionPayload.rbac_role_names = rbacClaims.roleNames;
  sessionPayload.rbac_permissions = rbacClaims.permissions;
  sessionPayload.roles = mergedRoles;
  sessionPayload.iam_roles = expandEquivalentRoles(mergeRoleNames(user.iam_roles, mergedRoles));

  const token = generateToken(sessionPayload);
  const refreshToken = generateRefreshToken(sessionPayload);

  logger.info('User logged in successfully', {
    userId: user.user_id,
    adminId: user.admin_id,
    email: user.user_email,
    username: user.user_name,
    useLdap,
    tbpamTokenAvailable: !!tbpamToken,
    rbacCatalogProfileAvailable: !!rbacCatalogExternalUserProfile
  });

  const responseUser = formatUser({
    ...user,
    roles: resolveDisplayRoleNames({
      userRoles: mergedRoles,
      rbacClaims,
      rbacProfile: rbacCatalogExternalUserProfile
    }),
    iam_roles: sessionPayload.iam_roles
  });

  return {
    message: 'Login successful',
    token,
    refreshToken,
    tbpamToken,
    rbacCatalogExternalUserProfile,
    user: responseUser,
    tbpamresponse
  };
};

/**
 * LDAP-only login entry point (also used when useLdap=true on /api/auth/login).
 */
const loginLdapUser = async (credentials) => {
  if (!isLdapAuthConfigured()) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  const loginUsername = credentials.username || credentials.email;
  const user = await ldapAuthService.authenticateLdapUser({
    username: loginUsername,
    password: credentials.password,
    ldapProviderId: credentials.ldapProviderId,
    email: credentials.email
  });

  return finalizeUserLogin(user, credentials, { useLdap: true });
};

const loginUser = async (credentials) => {
  try {
    const { username, password, useLdap, guacTotp, tbpamForwardedFor } = credentials;
    let user;
    let tbpamToken = null;
    let tbpamresponse = null;

    if (useLdap) {
      return loginLdapUser(credentials);
    }

    {

      tbpamresponse = await getTbpamToken(username, password, {
        guacTotp,
        forwardedFor: tbpamForwardedFor,
        nonFatal: true
      });
      console.log('tbpamresponse in loginUser>>>>>>>', tbpamresponse);
      if (tbpamresponse?.status === 200) {
        tbpamToken = tbpamresponse.data ?? tbpamresponse;
      } else if (tbpamresponse?.authToken) {
        tbpamToken = tbpamresponse;
      }

      const userResult = await query(
        `SELECT 
            u.user_id, 
            u.user_name, 
            u.user_email, 
            u.password,
            u.user_active_status,
            u.admin_id,
            COALESCE(
              array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
              '{}'::text[]
            ) AS groups,
            COALESCE(
              array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
              '{}'::text[]
            ) AS roles
         FROM users u
         LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
         LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
         LEFT JOIN user_roles ur ON u.user_id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.role_id
         WHERE u.user_name = $1 AND u.is_deleted = false
         GROUP BY u.user_id, u.user_name, u.user_email, u.password, u.user_active_status, u.admin_id`,
        [username]
      );

      user = userResult.rows[0];
      if (!user) {
        const err = new Error('Invalid username or password');
        err.status = 404;
        throw err;
      }

      const passwordOk = await verifyStoredPassword(password, user.password);
      if (!passwordOk) {
        const err = new Error('Invalid username or password');
        err.status = 400;
        throw err;
      }

      if (!user.user_active_status) {
        const err = new Error('User account is inactive');
        err.status = 403;
        throw err;
      }

      if (!isBcryptHash(user.password)) {
        try {
          const upgraded = await hashPassword(password);
          await query(
            `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
            [upgraded, user.user_id],
            { isWrite: true }
          );
        } catch (e) {
          logger.warn('Failed to upgrade legacy password hash on login', {
            userId: user.user_id,
            error: e.message
          });
        }
      }
    }

    return finalizeUserLogin(user, credentials, { useLdap: false, tbpamToken, tbpamresponse });
  } catch (error) {
    logger.error('Failed to login user', {
      error: error.message,
      email: credentials.email,
      useLdap: credentials.useLdap || false
    });
    throw error;
  }
};

/**
 * User logout
 */
const logoutUser = async (token) => {
  try {
    const authUrl = await getAuthServiceUrl();

    const response = await axios.post(`${authUrl}/api/auth/logout`, {}, {
      headers: {
        'Authorization': `Bearer ${token}`
      },
      timeout: 5000
    });

    logger.info('User logged out successfully');

    return response.data;
  } catch (error) {
    logger.error('Failed to logout user', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Refresh authentication token
 */
const refreshToken = async (refreshTokenStr, authToken) => {
  try {
    if (!refreshTokenStr) {
      const err = new Error('Refresh token required');
      err.status = 401;
      throw err;
    }

    const decoded = jwt.verify(refreshTokenStr, process.env.JWT_REFRESH_SECRET || 'refreshsecretkey');

    const sessionId = decoded.session_id;
    const jwtId = decoded.jwt_id;
    const accountType = resolveAccountTypeFromToken(decoded);
    const userId = resolveUserIdFromToken(decoded, accountType);
    if (!userId || !sessionId || !jwtId) {
      const err = new Error('Invalid refresh token');
      err.status = 401;
      throw err;
    }

    const sessionStillValid = await isRefreshTokenSessionValid(
      userId,
      sessionId,
      jwtId,
      accountType
    );
    if (!sessionStillValid) {
      const err = new Error('Session is no longer active');
      err.status = 401;
      throw err;
    }

    const user = await loadUserAccountById(userId, accountType);
    if (!user) {
      const err = new Error('User not found');
      err.status = 401;
      throw err;
    }

    if (!user.user_active_status) {
      const err = new Error('User account is inactive');
      err.status = 403;
      throw err;
    }

    await touchUserSession(userId, sessionId, accountType);

    let accessDecoded = {};
    if (authToken) {
      try {
        accessDecoded = jwt.verify(authToken, process.env.JWT_SECRET || 'supersecretkey');
      } catch (_) {
        accessDecoded = {};
      }
    }

    const sessionPayload = {
      ...user,
      session_id: sessionId,
      jwt_id: jwtId,
      account_type: accountType,
      auth_provider: accountType === 'sso' ? 'keycloak' : null,
      realm: user.realm || accessDecoded.realm || accessDecoded.keycloak_realm || null,
      iam_roles: accessDecoded.iam_roles || user.iam_roles || [],
      rbac_role_names: accessDecoded.role_name || accessDecoded.rbac_role_names || [],
      rbac_permissions: accessDecoded.permissions || accessDecoded.rbac_permissions || []
    };

    const newToken = generateToken(sessionPayload);
    const newRefreshToken = generateRefreshToken(sessionPayload);

    logger.info('Token refreshed successfully', { userId: user.user_id });

    return {
      message: 'Token refreshed successfully',
      token: newToken,
      refreshToken: newRefreshToken,
      user: formatUser(user)
    };
  } catch (error) {
    console.log("errror in refreshToken:::::", error);
    
    logger.error('Failed to refresh token', { error: error.message });
    if (error.status) {
      throw error;
    }
    const err = new Error('Invalid refresh token');
    err.status = 403;
    throw err;
  }
};

/**
 * Change password
 */
const changePassword = async (token, oldPassword, newPassword) => {
  try {
    const authHeader = (token || '').replace('Bearer ', '');
    const decoded = jwt.verify(authHeader, process.env.JWT_SECRET || 'supersecretkey');
    const userId = decoded.user_id;

    if (!decoded.session_id || !decoded.jwt_id || !userId) {
      const err = new Error('Invalid token');
      err.status = 401;
      throw err;
    }
    const sessionOk = await isAccessTokenSessionValid(
      userId,
      decoded.session_id,
      decoded.jwt_id
    );
    if (!sessionOk) {
      const err = new Error('Session is no longer active');
      err.status = 401;
      throw err;
    }

    const userResult = await query(`SELECT * FROM users WHERE user_id = $1`, [userId]);
    const user = userResult.rows[0];
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    const oldOk = await verifyStoredPassword(oldPassword, user.password);
    if (!oldOk) {
      const err = new Error('Old password is incorrect');
      err.status = 400;
      throw err;
    }
    if (oldPassword === newPassword) {
      const err = new Error('New password cannot be the same as the old password');
      err.status = 400;
      throw err;
    }

    const historyResult = await query(
      `SELECT password_hash FROM user_password_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 3`,
      [userId]
    );
    const lastPasswords = historyResult.rows.map((row) => row.password_hash);

    const policyError = await validatePassword(newPassword, user.user_name, user.user_email, lastPasswords);
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(newPassword);

    await query(
      `INSERT INTO user_password_history (user_id, password_hash) VALUES ($1, $2)`,
      [userId, user.password],
      { isWrite: true }
    );

    await query(
      `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
      [hashedPassword, userId],
      { isWrite: true }
    );

    await query(
      `DELETE FROM user_password_history 
       WHERE user_id = $1 
         AND id NOT IN (
           SELECT id FROM user_password_history 
           WHERE user_id = $1 
           ORDER BY created_at DESC 
           LIMIT 3
         )`,
      [userId],
      { isWrite: true }
    );

    logger.info('Password changed successfully', { userId });

    return { message: 'Password changed successfully', user: { user_id: userId } };
  } catch (error) {
    logger.error('Failed to change password', { error: error.message });
    throw error;
  }
};

/**
 * Get basic (non-sensitive) user info by username.
 */
const getUserBasicInfoByUsername = async (username) => {
  const normalized = String(username || '').trim();
  if (!normalized) {
    throw new ApiError(400, 'Username is required');
  }

  let userResult;
  try {
    userResult = await query(
      `SELECT user_id, user_email, created_at
       FROM users
       WHERE user_name = $1 AND is_deleted = false
       LIMIT 1`,
      [normalized]
    );
  } catch (error) {
    logger.error('Failed to get user basic info by username', {
      error: error.message,
      username: normalized
    });
    throw error;
  }

  const user = userResult.rows[0];
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  logger.info('User basic info retrieved', { username: normalized, userId: user.user_id });

  return {
    message: 'User basic info retrieved',
    user: formatUserBasic(user)
  };
};

/**
 * Update user by username (lookup key is the path username).
 */
const updateUserByUsername = async (username, userData) => {
  console.log('updateUserByUsername called:', { username });
  const normalized = String(username || '').trim();
  if (!normalized) {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }

  if (userData?.password === undefined) {
    const err = new Error('Password is required');
    err.status = 400;
    throw err;
  }

  const nextPassword = String(userData.password || '');
  if (!nextPassword) {
    const err = new Error('Password cannot be empty');
    err.status = 400;
    throw err;
  }

  let userResult;
  try {
    userResult = await query(
      `SELECT user_id, user_name, user_email, password
       FROM users
       WHERE user_name = $1 AND is_deleted = false
       LIMIT 1`,
      [normalized]
    );
  } catch (error) {
    logger.error('Failed to update password by username', {
      error: error.message,
      username: normalized
    });
    console.log('error in updateUserByUsername:', error);
    return {
      message: 'Failed to update password by username',
      error: error.message
    };
  }

  const existing = userResult.rows[0];
  if (!existing) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  console.log('updateUserByUsername user found:', existing.user_id);

  const historyResult = await query(
    `SELECT password_hash
     FROM user_password_history
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 3`,
    [existing.user_id]
  );

  const lastHashes = [
    existing.password,
    ...historyResult.rows.map((row) => row.password_hash)
  ].filter(Boolean);

  const policyError = await validatePassword(
    nextPassword,
    existing.user_name,
    existing.user_email,
    lastHashes
  );
  if (policyError) {
    console.log('updateUserByUsername password policy failed:', { username: normalized, policyError });
    const err = new Error(policyError);
    err.status = 400;
    throw err;
  }

  const hashedPassword = await hashPassword(nextPassword);
  console.log('updateUserByUsername updating password for user:', existing.user_id);

  if (existing.password) {
    await query(
      `INSERT INTO user_password_history (user_id, password_hash) VALUES ($1, $2)`,
      [existing.user_id, existing.password],
      { isWrite: true }
    );
  }

  await query(
    `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
    [hashedPassword, existing.user_id],
    { isWrite: true }
  );

  await query(
    `DELETE FROM user_password_history
     WHERE user_id = $1
       AND id NOT IN (
         SELECT id FROM user_password_history
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 3
       )`,
    [existing.user_id],
    { isWrite: true }
  );

  console.log('updateUserByUsername password updated successfully:', existing.user_id);

  return {
    message: 'Password updated successfully',
    user: {
      user_id: existing.user_id,
      user_name: existing.user_name
    }
  };
};

/**
 * Get all users
 */
const getAllUsers = async () => {
  try {
    const sql = `
      SELECT u.user_id,
             u.user_name,
             u.user_email,
             u.admin_id,
             COALESCE(
               array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
               '{}'::text[]
             ) AS groups,
             COALESCE(
               array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
               '{}'::text[]
             ) AS roles,
             u.user_contact,
             u.first_name,
             u.last_name,
             u.user_active_status,
             u.is_deleted,
             u.created_at,
             u.updated_at
      FROM users u
      LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
      LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
      LEFT JOIN user_roles ur ON u.user_id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.role_id
      WHERE u.is_deleted = false
        AND NOT EXISTS (
          SELECT 1
          FROM user_roles ur2
          INNER JOIN roles r2 ON ur2.role_id = r2.role_id
          WHERE ur2.user_id = u.user_id
            AND LOWER(r2.role_name) = 'super_admin'
        )
      GROUP BY u.user_id, u.user_name, u.user_email,
               u.user_contact, u.first_name, u.last_name,
               u.user_active_status, u.is_deleted,
               u.created_at, u.updated_at, u.admin_id
      ORDER BY u.created_at DESC;
    `;
    const result = await query(sql);
    
    logger.info('All users retrieved successfully', {
      userCount: result.rows?.length || 0
    });
    return { users: result.rows };
  } catch (error) {
    logger.error('Failed to get all users', { error: error.message });
    throw error;
  }
};

/**
 * RBAC catalog: external user profile (replaces TBPAM token enrichment during login for now).
 * GET /api/v1/rbac/catalog/external-users/:externalUserId/profile
 */
const fetchRbacCatalogExternalUserProfile = async (externalUserId) => {
  const base = await getRbacServiceBaseUrl();
  const id = encodeURIComponent(String(externalUserId || '').trim());
  if (!id) {
    throw new Error('external_user_id is required');
  }
  const url = `${base}/api/v1/rbac/catalog/external-users/${id}/profile`;
  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent
  });
  return response.data;
};

const fetchRbacCatalogSsoUserProfile = async (ssoUserId, realm) => {
  const base = await getRbacServiceBaseUrl();
  const id = encodeURIComponent(String(ssoUserId || '').trim());
  const realmEnc = encodeURIComponent(String(realm || '').trim());
  if (!id || !realmEnc) {
    throw new Error('sso_user_id and realm are required');
  }
  const url = `${base}/api/v1/rbac/catalog/sso-users/${id}/profile?realm=${realmEnc}`;
  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent
  });
  return response.data;
};

const resolveTbpamServiceBaseUrl = () => {
  const raw = (process.env.TBPAM_SERVICE_URL || 'https://192.168.0.19:4002').trim();
  if (!raw) return 'https://192.168.0.19:4002';

  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return String(parsed[0]).trim().replace(/\/+$/, '');
      }
    } catch (e) {
      logger.warn('Failed to parse TBPAM_SERVICE_URL JSON array', { error: e.message });
    }
  }

  if (raw.includes(',')) {
    const first = raw.split(',')[0].trim();
    if (first) return first.replace(/\/+$/, '');
  }

  return raw.replace(/\/+$/, '');
};

/** First client IP from X-Forwarded-For; strips ::ffff: IPv4-mapped prefix. */
const normalizeForwardedFor = (forwardedFor) => {
  if (forwardedFor == null || String(forwardedFor).trim() === '') return null;
  const first = String(forwardedFor).split(',')[0].trim();
  return first.replace(/^::ffff:/i, '') || null;
};

/**
 * GET /v1/tbpam/getAuthToken — Guacamole auth (public; X-Forwarded-For required).
 */
const getTbpamToken = async (username, password, options = {}) => {
  const { guacTotp, forwardedFor, nonFatal = false } = options;

  console.log('options in getTbpamToken>>>>>>>', options);

  const clientIp = normalizeForwardedFor(forwardedFor);
  if (!clientIp) {
    if (nonFatal) {
      logger.warn('TBPAM getAuthToken skipped: X-Forwarded-For is required', { username });
      return null;
    }
    const err = new Error('X-Forwarded-For is required');
    err.status = 403;
    throw err;
  }

  const baseUrl = resolveTbpamServiceBaseUrl();
  const tbpamUrl = `${baseUrl}/v1/tbpam/getAuthToken`;

  const params = {
    username: username ?? '',
    password: password ?? ''
  };
  const totp = guacTotp != null ? String(guacTotp).trim() : '';
  if (totp) {
    params['guac-totp'] = totp;
  }

  const headers = {
    Accept: 'application/json',
    'X-Forwarded-For': clientIp
  };

  const requestOptions = {
    params,
    headers,
    timeout: 20000,
    validateStatus: () => true
  };

  if (tbpamUrl.startsWith('https://')) {
    requestOptions.httpsAgent = new ((__webpack_require__(5692).Agent))({
      rejectUnauthorized: false
    });
  }

  try {
    const response = await axios.get(tbpamUrl, requestOptions);
    const body = response.data;
    const httpStatus = body?.status ?? response.status;

    if (httpStatus >= 400) {
      logger.warn('TBPAM getAuthToken returned error status', {
        username,
        httpStatus,
        success: body?.success,
        message: body?.message
      });
    } else {
      logger.info('TBPAM auth token retrieved successfully', {
        username,
        hasAuthToken: Boolean(body?.authToken),
        hasCybersioToken: Boolean(body?.cybersioToken)
      });
    }

    return body;
  } catch (error) {
    logger.error('Failed to get TBPAM auth token', {
      error: error.message,
      username,
      url: tbpamUrl
    });
    if (nonFatal) {
      return null;
    }
    throw error;
  }
};

/**
 * Update user status
 */
const updateUserStatus = async (userId, status, token) => {
  try {
    const result = await query(
      `UPDATE users
       SET user_active_status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2
       RETURNING user_id, user_name, user_email, user_active_status`,
      [status, userId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    logger.info('User status updated successfully', {
      userId,
      status,
      updatedBy: 'system'
    });

    return {
      message: 'User status updated successfully',
      user: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to update user status', {
      error: error.message,
      userId,
      status
    });
    throw error;
  }
};

/**
 * Update user
 */
const updateUser = async (userId, userData, token) => {
  const { username, email, password, user_active_status } = userData || {};
  try {
    await query('BEGIN', [], { isWrite: true });

    const existingRoleNames = await fetchUserRoleNames(userId);
    const rolesToAssign = userData?.roles !== undefined
      ? (Array.isArray(userData.roles) ? userData.roles : [])
      : existingRoleNames;

    const hadRoles = existingRoleNames.length > 0;
    const hasRoles = rolesToAssign.length > 0;

    const wasAdmin = hadRoles ? await resolveIsAdminFromRoles(existingRoleNames) : false;
    const willBeAdmin = hasRoles ? await resolveIsAdminFromRoles(rolesToAssign) : false;

    let licenseRow = null;

    if (!hadRoles && hasRoles) {
      licenseRow = await assertPlatformLicenseSlotAvailable(willBeAdmin);
    } else if (hadRoles && !hasRoles) {
      licenseRow = await query(
        `SELECT id FROM platform_license
         WHERE status IN ('active', 'validated')
         ORDER BY updated_at DESC
         LIMIT 1
         FOR UPDATE`,
        [],
        { isWrite: true }
      ).then((r) => r.rows[0] || null);
    } else if (hadRoles && hasRoles && wasAdmin !== willBeAdmin) {
      licenseRow = await assertPlatformLicenseForRoleChange(wasAdmin, willBeAdmin);
    }

    let hashedPassword = null;      
    if (password) {
      hashedPassword = await hashPassword(password);
    }

    // Build dynamic UPDATE depending on whether password is provided
    let idx = 1;
    const sets = ['user_name = $' + idx++, 'user_email = $' + idx++, 'user_active_status = $' + idx++];
    const values = [username, email, user_active_status];

    if (password) {
      sets.push('password = $' + idx++);
      values.push(hashedPassword);
    }

    const whereIdx = idx;
    values.push(userId);

    const updateUserQuery = `
      UPDATE users
      SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $${whereIdx}
      RETURNING user_id, user_name, user_email, user_active_status, created_at, updated_at
    `;

    const userResult = await query(updateUserQuery, values, { isWrite: true });
    if (userResult.rowCount === 0) {
      await query('ROLLBACK', [], { isWrite: true });
      const err = new Error('User not found');
      err.status = 404;    
      throw err;
    }

    // Clear old roles
    await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });

    // Reassign new roles (RBAC catalog role ids as strings, resolved via getUserTypeFromRoles)
    const assignedRoles = [];
    for (const roleName of rolesToAssign) {
      const roleInsert = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        [roleName],
        { isWrite: true }
      );

      const roleId = roleInsert.rows[0].role_id;
      assignedRoles.push(roleInsert.rows[0].role_name);

      await query(
        `INSERT INTO user_roles (user_id, role_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, roleId],
        { isWrite: true }
      );
    }

    if (!hadRoles && hasRoles) {
      if (willBeAdmin) {
        await query(
          `UPDATE platform_license
           SET current_admins = current_admins + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [licenseRow.id],
          { isWrite: true }
        );
      } else {
        await query(
          `UPDATE platform_license
           SET current_users = current_users + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [licenseRow.id],
          { isWrite: true }
        );
      }
    } else if (hadRoles && !hasRoles) {
      await decrementPlatformLicenseUsage(wasAdmin, licenseRow?.id);
    } else {
      await adjustPlatformLicenseAfterRoleChange(licenseRow, wasAdmin, willBeAdmin);
    }

    await query('COMMIT', [], { isWrite: true });

    logger.info('User updated successfully', {
      userId,
      username,
      email,
      updatedBy: 'system'
    });

    return {
      message: 'User updated successfully',
      user: {
        ...userResult.rows[0],
        roles: assignedRoles
      }
    };
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to update user', {
      error: error.message,
      userId,
      username: userData?.username,
      email: userData?.email
    });
    throw error;
  }
};
/**
 * Delete user
 */
const deleteUser = async (userId, roles, token) => {
  try {
    await query('BEGIN', [], { isWrite: true });

    const existingRoleNames = await fetchUserRoleNames(userId);
    const isAdmin = await resolveIsAdminFromRoles(existingRoleNames);

    const result = await query(
      `UPDATE users
       SET is_deleted = true, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 
       RETURNING user_id, user_name, user_email`,
      [userId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    await query(
      `UPDATE platform_license
       SET ${isAdmin ? 'current_admins' : 'current_users'} = GREATEST(${isAdmin ? 'current_admins' : 'current_users'} - 1, 0),
           updated_at = CURRENT_TIMESTAMP`,
      [],
      { isWrite: true }
    );

    await query('COMMIT', [], { isWrite: true });

    logger.info('User deleted successfully', {
      userId,
      deletedBy: 'system'
    });

    return {
      message: 'User deleted successfully',
      user: result.rows[0]
    };
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to delete user', {
      error: error.message,
      userId
    });
    throw error;
  }
};

const getCurrentUser = async (authHeader) => {
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
    const accountType = resolveAccountTypeFromToken(decoded);
    const userId = resolveUserIdFromToken(decoded, accountType);

    const user = await loadUserAccountById(userId, accountType);
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    if (!user.user_active_status) {
      const err = new Error('User inactive');
      err.status = 403;
      throw err;
    }

    if (accountType === 'sso' && user.keycloak_id) {
      try {
        const adminToken = await getKeycloakAdminToken();
        const roleMappings = await fetchKeycloakAllRoleMappingsForUser(
          adminToken,
          user.keycloak_id,
          user.realm || decoded.realm || decoded.keycloak_realm
        );

        user.keycloak_realm_roles = roleMappings.realmRoles;
        user.keycloak_client_roles = roleMappings.clientRoles;
        user.liveKeycloakRolesFetched = true;

        const liveTbiamRoles = collectTbiamRolesFromUser({
          keycloak_realm_roles: roleMappings.realmRoles,
          keycloak_client_roles: roleMappings.clientRoles
        });
        const storedTbiamRoles = (user.roles || []).filter(isTbiamCatalogRoleName);
        const realm = user.realm || decoded.realm || decoded.keycloak_realm;

        if (!tbiamRoleListsEqual(storedTbiamRoles, liveTbiamRoles)) {
          logger.info('SSO TB IAM roles changed on current-user — updating gateway and RBAC', {
            ssoUserId: user.sso_user_id,
            username: user.user_name,
            previousRoles: normalizeTbiamRoleNameList(storedTbiamRoles),
            currentRoles: liveTbiamRoles
          });
          try {
            await syncKeycloakRolesToSsoUser(user.sso_user_id, liveTbiamRoles, user.user_name);
          } catch (e) {
            logger.warn('TB IAM role sync to SSO DB failed (current user)', {
              error: e.message,
              ssoUserId: user.sso_user_id
            });
          }
          try {
            await syncSsoRolesToRbacCatalog({
              ssoUserId: user.sso_user_id,
              realm,
              keycloakId: user.keycloak_id,
              username: user.user_name,
              roleNames: liveTbiamRoles
            });
          } catch (e) {
            logger.warn('TB IAM role sync to RBAC SSO catalog failed (current user)', {
              error: e.message,
              ssoUserId: user.sso_user_id,
              realm
            });
          }
        }

        user.roles = buildSsoIamRoles(user.roles, liveTbiamRoles);
        if (liveTbiamRoles.length) {
          user.iam_roles = liveTbiamRoles;
        }
      } catch (e) {
        logger.warn('Live Keycloak role fetch failed for current user', {
          error: e.message,
          keycloakId: user.keycloak_id,
          realm: user.realm || decoded.realm || decoded.keycloak_realm || null
        });
      }
    }

    return buildCurrentUserResponse(user, decoded, accountType);
  } catch (error) {
    logger.error('Failed to get current user', { error: error.message });
    if (!error.status) error.status = 401;
    throw error;
  }
};

module.exports = {
  getAuthServiceUrl,
  getAllRoles,
  registerUser,
  getUserTypeFromRoles,
  loginUser,
  loginLdapUser,
  logoutUser,
  refreshToken,
  changePassword,
  revokeUserSession,
  getAllUsers,
  getUserBasicInfoByUsername,
  updateUserByUsername,
  getTbpamToken,
  updateUserStatus,
  updateUser,
  deleteUser,
  getCurrentUser,
  // Keycloak SSO functions
  getKeycloakAuthUrl,
  getKeycloakSsoLoginRedirect,
  listKeycloakRealmsForSelection,
  decodeSsoState,
  encodeSsoState,
  getKeycloakConfig,
  keycloakLogin,
  storePendingSsoResult,
  consumePendingSsoResult,
  refreshKeycloakToken,
  getKeycloakLogoutRedirectUrl,
  revokeGatewaySessionFromAuthHeader,
  keycloakLogout,
  keycloakRopcLogin
};


/***/ }),

/***/ 6671:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const logger = __webpack_require__(7484);
const jwt = __webpack_require__(829);
const {
  isAccessTokenSessionValid,
  touchUserSession,
} = __webpack_require__(9719);

const verifyToken = async (req, res, next) => {
  const expandEquivalentRoles = (roles = []) => {
    const expanded = new Set(
      (Array.isArray(roles) ? roles : [])
        .map((role) => String(role || '').trim())
        .filter(Boolean)
    );
    const lower = new Set([...expanded].map((role) => role.toLowerCase()));
    const hasTbiamAdmin = lower.has('tbiam-admin');
    const hasCybersioAdmin = lower.has('cybersio-admin') || lower.has('admin');

    if (hasTbiamAdmin || hasCybersioAdmin) {
      expanded.add('tbiam-admin');
      expanded.add('cybersio-admin');
      expanded.add('admin');
      expanded.add('tbsiemadmin');
    }

    return [...expanded];
  };

  const buildAuthContext = (decoded) => {
    const accountType =
      decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak'
        ? 'sso'
        : 'local';
    const userId =
      accountType === 'sso'
        ? decoded.sso_user_id || decoded.user_id
        : decoded.user_id || decoded.admin_id;
    return {
      accountType,
      userId,
      sessionId: decoded.session_id,
      jwtId: decoded.jwt_id,
    };
  };

  const attachUserToRequest = (decoded, authContext) => {
    const tokenRoles = Array.isArray(decoded.roles)
      ? decoded.roles
      : decoded.roles
      ? [decoded.roles]
      : [];
    req.user = {
      userId: authContext.userId,
      ssoUserId:
        decoded.sso_user_id || (authContext.accountType === 'sso' ? authContext.userId : null),
      accountType: authContext.accountType,
      realm: decoded.realm || decoded.keycloak_realm || null,
      username: decoded.username,
      email: decoded.email,
      roles: expandEquivalentRoles(tokenRoles),
      groups: Array.isArray(decoded.groups)
        ? decoded.groups
        : decoded.groups
        ? [decoded.groups]
        : [],
      sessionId: authContext.sessionId,
      jwtId: authContext.jwtId,
    };
  };

  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }
    if (!token && req.query.token) {
      token = req.query.token;
    }

    if (!token) {
      return res.status(401).json({
        error: "Access token required",
        code: "TOKEN_REQUIRED",
        message: "Authorization token is required",
      });
    }

    let decoded;
    let allowExpiredToken = false;
    const jwtSecret = process.env.JWT_SECRET || "supersecretkey";
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch (verifyError) {
      if (verifyError.name !== "TokenExpiredError") {
        throw verifyError;
      }
      // Keep users logged in while server-side session remains active.
      decoded = jwt.verify(token, jwtSecret, { ignoreExpiration: true });
      allowExpiredToken = true;
    }

    const { accountType, userId, sessionId, jwtId } = buildAuthContext(decoded);

    if (!userId || !sessionId || !jwtId) {
      return res.status(401).json({
        error: "Unauthorized",
        code: "SESSION_REQUIRED",
        message:
          "This token is not bound to a server session. Please sign in again.",
      });
    }

    const sessionOk = await isAccessTokenSessionValid(
      userId,
      sessionId,
      jwtId,
      accountType
    );
    if (!sessionOk) {
      return res.status(401).json({
        error: "Unauthorized",
        code: allowExpiredToken ? "TOKEN_EXPIRED" : "SESSION_EXPIRED",
        message:
          allowExpiredToken
            ? "Your token has expired and no active session was found. Please sign in again."
            : "Your session has expired or is no longer active. Please sign in again.",
      });
    }

    await touchUserSession(userId, sessionId, accountType);

    attachUserToRequest(decoded, { accountType, userId, sessionId, jwtId });
    console.log("req.user", req.user);
    

    logger.debug("Token verified successfully", {
      userId: req.user.userId,
      roles: req.user.roles,
      usedExpiredToken: allowExpiredToken,
    });

    next();
  } catch (error) {
    logger.error("Token verification failed", {
      error: error.message,
    });

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        error: "Invalid token",
        code: "INVALID_TOKEN",
      });
    }

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        error: "Token expired",
        code: "TOKEN_EXPIRED",
      });
    }

    return res.status(401).json({
      error: "Authentication failed",
      code: "AUTH_FAILED",
    });
  }
};

module.exports = { verifyToken };


/***/ }),

/***/ 6679:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const jwt = __webpack_require__(829);
const { query } = __webpack_require__(6308);
const {
  enforcePlatformLimitByAction
} = __webpack_require__(5134);
const logger = __webpack_require__(7484);

const isSuperAdminRole = (roles = []) =>
  (Array.isArray(roles) ? roles : []).some(
    (role) => String(role).toLowerCase() === 'super_admin'
  );

const isSuperAdminPermission = (permissions = []) =>
  (Array.isArray(permissions) ? permissions : []).some((permission) => {
    const name = typeof permission === 'string' ? permission : permission?.permission_name;
    return String(name || '').toLowerCase() === 'super_admin';
  });

const rolesAndPermissionsFromJwt = (req) => {
  const authHeader = req.headers?.authorization;
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) {
    return { roles: [], permissions: [] };
  }

  try {
    const decoded = jwt.decode(authHeader.split(' ')[1]);
    if (!decoded || typeof decoded !== 'object') {
      return { roles: [], permissions: [] };
    }

    const roles = Array.isArray(decoded.roles)
      ? decoded.roles
      : decoded.roles
        ? [decoded.roles]
        : [];
    const permissions = Array.isArray(decoded.permissions) ? decoded.permissions : [];

    return { roles, permissions };
  } catch {
    return { roles: [], permissions: [] };
  }
};

async function lookupSuperAdminByLoginIdentity(req) {
  const username = String(req.body?.username || '').trim();
  const email = String(req.body?.email || '').trim();
  const loginIdentity = username || email;

  if (!loginIdentity) {
    return false;
  }

  const result = await query(
    `SELECT EXISTS (
       SELECT 1
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.user_id
       INNER JOIN roles r ON r.role_id = ur.role_id
       WHERE u.is_deleted = false
         AND (u.user_name = $1 OR u.user_email = $1)
         AND LOWER(r.role_name) = 'super_admin'
     ) AS is_super_admin`,
    [loginIdentity]
  );

  return Boolean(result.rows[0]?.is_super_admin);
}

async function hasSuperAdminBypass(req) {
  if (req.user && isSuperAdminRole(req.user.roles)) {
    return true;
  }

  const { roles, permissions } = rolesAndPermissionsFromJwt(req);
  if (isSuperAdminRole(roles) || isSuperAdminPermission(permissions)) {
    return true;
  }

  return lookupSuperAdminByLoginIdentity(req);
}

function platformLicenseMiddleware(options = {}) {
  const { action = 'general' } = options;

  return async (req, res, next) => {
    try {
      const license = await enforcePlatformLimitByAction(action);
      req.platformLicense = license;
      return next();
    } catch (error) {
      try {
        if (await hasSuperAdminBypass(req)) {
          logger.info('Platform license check bypassed for super_admin', {
            path: req.path,
            action
          });
          return next();
        }
      } catch (bypassError) {
        logger.error('Super admin bypass check failed', { error: bypassError.message });
      }

      return res.status(error.status || 403).json({
        message: 'PLATFORM_LICENSE_EXPIRED OR NOT ACTIVE',
        error: error.message,
        code: error.code || 'PLATFORM_LICENSE_REJECTED',
        details: error.details || {}
      });
    }
  };
}

module.exports = { platformLicenseMiddleware };


/***/ }),

/***/ 6743:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const httpStatus = __webpack_require__(5773);
const logger = __webpack_require__(7484);
const config = __webpack_require__(669);

/**
 * Convert error to ApiError if needed
 */
const errorConverter = (err, req, res, next) => {
  let error = err;

  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || error.status || httpStatus.INTERNAL_SERVER_ERROR;
    const message = error.message || httpStatus[statusCode];
    const hasExplicitStatus = error.statusCode != null || error.status != null;
    const isOperational = error.isOperational === true || hasExplicitStatus;
    error = new ApiError(statusCode, message, isOperational, err.stack, err.code || null);
  }

  next(error);
};

/**
 * Handle errors and send response
 */
const errorHandler = (err, req, res, next) => {
  let { statusCode, message } = err;

  if (config.nodeEnv === 'production' && !err.isOperational) {
    statusCode = httpStatus.INTERNAL_SERVER_ERROR;
    message = httpStatus[httpStatus.INTERNAL_SERVER_ERROR];
  }

  // Log error
  logger.error('Error occurred', {
    error: {
      message: err.message,
      // stack: err.stack,
      statusCode: err.statusCode,
      // isOperational: err.isOperational
    },
    request: {
      method: req.method,
      url: req.originalUrl,
      // headers: req.headers,
      body: req.body,
      user: 'anonymous'
    }
  });

  // Send error response
  const response = {
    error: {
      message,
      code: err.code || 'INTERNAL_ERROR',
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
      method: req.method
    }
  };

  // Include stack trace in development
  if (config.nodeEnv === 'development') {
    response.error.stack = err.stack;
  }

  // Include request ID if available
  if (req.id) {
    response.error.requestId = req.id;
  }

  res.status(statusCode).json(response);
};

/**
 * Custom API Error class
 */
class ApiError extends Error {
  constructor(statusCode, message, isOperational = true, stack = '', code = null) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.code = code;
    
    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * Validation error handler
 */
const validationErrorHandler = (err, req, res, next) => {
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => ({
      field: e.path,
      message: e.message,
      value: e.value
    }));

    return res.status(httpStatus.BAD_REQUEST).json({
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors,
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      }
    });
  }

  next(err);
};

/**
 * JWT error handler
 */
const jwtErrorHandler = (err, req, res, next) => {
  if (err.name === 'JsonWebTokenError') {
    return res.status(httpStatus.UNAUTHORIZED).json({
      error: {
        message: 'Invalid token',
        code: 'INVALID_TOKEN',
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      }
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(httpStatus.UNAUTHORIZED).json({
      error: {
        message: 'Token expired',
        code: 'TOKEN_EXPIRED',
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      }
    });
  }

  next(err);
};

/**
 * Rate limit error handler
 */
const rateLimitErrorHandler = (err, req, res, next) => {
  if (err.statusCode === 429) {
    return res.status(httpStatus.TOO_MANY_REQUESTS).json({
      error: {
        message: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: err.retryAfter || 60,
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      }
    });
  }

  next(err);
};

/**
 * 404 handler for undefined routes
 */
const notFoundHandler = (req, res) => {
  logger.warn('Route not found', {
    method: req.method,
    url: req.originalUrl,
    userAgent: req.get('User-Agent'),
    ip: req.ip
  });

  res.status(httpStatus.NOT_FOUND).json({
    error: {
      message: 'Route not found',
      code: 'ROUTE_NOT_FOUND',
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
      method: req.method,
      availableRoutes: '/api/docs'
    }
  });
};

/**
 * Async error wrapper
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Service unavailable error
 */
const serviceUnavailableError = (serviceName) => {
  return new ApiError(
    httpStatus.SERVICE_UNAVAILABLE,
    `Service ${serviceName} is currently unavailable`,
    true,
    '',
    'SERVICE_UNAVAILABLE'
  );
};

/**
 * Gateway timeout error
 */
const gatewayTimeoutError = (serviceName, timeout) => {
  return new ApiError(
    httpStatus.GATEWAY_TIMEOUT,
    `Gateway timeout while connecting to ${serviceName}`,
    true,
    '',
    'GATEWAY_TIMEOUT'
  );
};

module.exports = {
  errorConverter,
  errorHandler,
  validationErrorHandler,
  jwtErrorHandler,
  rateLimitErrorHandler,
  notFoundHandler,
  asyncHandler,
  serviceUnavailableError,
  gatewayTimeoutError,
  ApiError
};


/***/ }),

/***/ 6928:
/***/ ((module) => {

"use strict";
module.exports = require("path");

/***/ }),

/***/ 6982:
/***/ ((module) => {

"use strict";
module.exports = require("crypto");

/***/ }),

/***/ 7016:
/***/ ((module) => {

"use strict";
module.exports = require("http-proxy-middleware");

/***/ }),

/***/ 7048:
/***/ ((module) => {

"use strict";
module.exports = require("csv-parser");

/***/ }),

/***/ 7164:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const { body, param, query } = __webpack_require__(7975);
const { asyncHandler } = __webpack_require__(6743);
const licenseIntegration = __webpack_require__(9854);
const { validationResult } = __webpack_require__(7975);
const logger = __webpack_require__(7484);

const router = express.Router();

// Add JSON parsing middleware specifically for license routes
router.use(express.json({ limit: '10mb' }));

/**
 * License Routes
 */

// Create / update platform license (single row in platform_license table)
router.post('/platform-license',
  [
    body('license_key')
      .notEmpty()
      .withMessage('license_key is required')
      .matches(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$/)
      .withMessage('license_key must be 16 uppercase alphanumeric chars with at least one letter and one digit'),
    body('start_date').optional().isISO8601().withMessage('Start date must be a valid ISO 8601 date'),
    body('end_date')
      .isISO8601()
      .withMessage('end_date is required and must be ISO 8601')
      .custom((value, { req }) => {
        if (!req.body.start_date) return true;
        if (new Date(value) <= new Date(req.body.start_date)) {
          throw new Error('end_date must be greater than start_date');
        }
        return true;
      }),
    body('max_users').isInt({ min: 0 }).withMessage('max_users must be a non-negative integer'),
    body('max_admins').isInt({ min: 0 }).withMessage('max_admins must be a non-negative integer'),
    body('current_users').optional().isInt({ min: 0 }).withMessage('current_users must be a non-negative integer'),
    body('max_assets').isInt({ min: 0 }).withMessage('max_assets must be a non-negative integer'),
    body('current_assets').optional().isInt({ min: 0 }).withMessage('current_assets must be a non-negative integer'),
    body('current_admins').optional().isInt({ min: 0 }).withMessage('current_admins must be a non-negative integer'),
    body('grace_days').optional().isInt({ min: 0 }).withMessage('grace_days must be a non-negative integer'),
    body('status').optional().isIn(['issued', 'active', 'validated', 'expired', 'revoked']).withMessage('invalid status'),
    body('enforcement_mode').optional().isIn(['hard', 'soft']).withMessage('enforcement_mode must be hard or soft'),
    body('metadata').optional().isObject().withMessage('metadata must be an object')
  ],
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.createPlatformLicense(req.body);
    logger.info('Platform license saved via gateway', {
      licenseKey: req.body.license_key
    });
    res.status(201).json(result);
  })
);

// Get platform license (single row in platform_license table)
router.get('/platform-license',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getPlatformLicense();

    logger.info('Platform license retrieved via gateway', {
      licenseKey: result.license?.license_key
    });

    res.json(result);
  })
);

// Create product license (stored in product_licenses table)
router.post('/product-licenses',
  [
    body('product_id').isInt().withMessage('Valid product ID is required'),
    body('license_key')
      .notEmpty()
      .withMessage('license_key is required')
      .matches(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$/)
      .withMessage('license_key must be 16 uppercase alphanumeric chars with at least one letter and one digit'),
    body('start_date').optional().isISO8601().withMessage('Start date must be a valid ISO 8601 date'),
    body('end_date')
      .isISO8601()
      .withMessage('end_date is required and must be ISO 8601')
      .custom((value, { req }) => {
        if (!req.body.start_date) return true;
        if (new Date(value) <= new Date(req.body.start_date)) {
          throw new Error('end_date must be greater than start_date');
        }
        return true;
      }),
    body('grace_days').optional().isInt({ min: 0 }).withMessage('grace_days must be a non-negative integer'),
    body('status').optional().isIn(['issued', 'active', 'validated', 'expired', 'revoked']).withMessage('invalid status'),
    body('enforcement_mode').optional().isIn(['hard', 'soft']).withMessage('enforcement_mode must be hard or soft'),
    body('eps_value').optional().isInt({ min: 0 }).withMessage('eps_value must be a non-negative integer'),
    body('storage_value').optional().isString().withMessage('storage_value must be a string like 500GB/2048MB'),
    body('max_users').optional().isInt({ min: 0 }).withMessage('max_users must be a non-negative integer'),
    body('max_assets').optional().isInt({ min: 0 }).withMessage('max_assets must be a non-negative integer'),
    body('asset_scope').optional().isString().withMessage('asset_scope must be a string'),
    body('metadata').optional().isObject().withMessage('metadata must be an object'),
    body('support_start_date').optional().isISO8601().withMessage('support_start_date must be a valid ISO 8601 date'),
    body('support_end_date').optional().isISO8601().withMessage('support_end_date must be a valid ISO 8601 date'),
  ],
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.createProductLicense(req.body);
    logger.info('Product license created via gateway', {
      productId: req.body.product_id,
      licenseKey: req.body.license_key
    });
    res.status(201).json(result);
  })
);

// Create product
router.post('/products',
  [
    body('name').notEmpty().withMessage('Product name is required'),
    body('description').optional().isString().withMessage('Description must be a string'),
    body('price').optional().isNumeric().withMessage('Price must be a number'),
    body('supports_user_limits').optional().isBoolean().withMessage('supports_user_limits must be a boolean'),
    body('supports_asset_limits').optional().isBoolean().withMessage('supports_asset_limits must be a boolean'),
    body('current_users').optional().isInt().withMessage('current_users must be an integer'),
    body('current_assets').optional().isInt().withMessage('current_assets must be an integer')
  ],
  asyncHandler(async (req, res) => {
    const { name, description, price, supports_user_limits, supports_asset_limits, current_users, current_assets } = req.body;
    
    const result = await licenseIntegration.createProduct({
      name,
      description,
      price,
      supports_user_limits,
      supports_asset_limits,
      current_users: current_users || 0,
      current_assets: current_assets || 0
    });
    
    logger.info('Product created via gateway', {
      productId: result.product?.product_id,
      productName: name
    });
    
    res.status(201).json(result);
  })
);

// Get all products
router.get('/products',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getAllProducts();

    logger.info('All products retrieved via gateway', {
      productCount: result.products?.length || 0
    });

    res.json(result);
  })
);

// Get all licenses
router.get('/',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getAllLicenses();
    
    logger.info('All licenses retrieved via gateway', {
      licenseCount: result.licenses?.length || 0
    });
    
    res.json(result);                                                       
  })
);

// Get all product licenses (must be before /:licenseId)
router.get('/my/licenses',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getAllLicenses();
    logger.info('All product licenses retrieved via gateway', {
      licenseCount: result.licenses?.length || 0
    });
    
    res.json(result);
  })
);

// Get license by ID (product_license_id UUID)
router.get('/:licenseId',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required')
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;
    
    const result = await licenseIntegration.getLicenseById(licenseId);
    
    logger.info('License retrieved by ID via gateway', {
      licenseId
    });
    
    res.json(result);
  })
);

// Create license
router.post('/create',
  [
    body('product_id').isInt().withMessage('Valid product ID is required'),
    body('start_date').optional().isISO8601().withMessage('Start date must be a valid ISO 8601 date'),
    body('end_date').optional().isISO8601().withMessage('End date must be a valid ISO 8601 date'),
    body('max_users').optional().isInt({ min: 0 }).withMessage('max_users must be a non-negative integer'),
    body('max_assets').optional().isInt({ min: 0 }).withMessage('max_assets must be a non-negative integer'),
    body('asset_scope').optional().isString().withMessage('asset_scope must be a string'),
    body('enforcement_mode').optional().isIn(['hard','soft']).withMessage('enforcement_mode must be hard or soft'),
    body('eps_value').optional().isInt({ min: 0 }).withMessage('eps_value must be a non-negative integer'),
    body('storage_value').optional().isString().withMessage('storage_value must be a string like 500GB/2048MB'),
    body('metadata').optional().isObject().withMessage('metadata must be an object')
  ],
  asyncHandler(async (req, res) => {
    const { product_id, start_date, end_date, max_users, max_assets, asset_scope, enforcement_mode, eps_value, storage_value, metadata } = req.body;
    const result = await licenseIntegration.createLicense({
      product_id,
      start_date,
      end_date,
      max_users,
      max_assets,
      asset_scope,
      enforcement_mode,
      eps_value,
      storage_value,
      metadata
    });
    logger.info('License created via gateway', {
      productLicenseId: result.license?.product_license_id,
      productId: product_id
    });
    
    res.status(201).json(result);
  })
);

// Activate license
router.patch('/:licenseId/activate',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required'),
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;

    
    const result = await licenseIntegration.activateLicense(licenseId);
    
    logger.info('License activated via gateway', {
      licenseId,
    });
    
    res.json(result);
  })
);

// Validate license (open route)
router.post('/validate',
  [
    body('license_key').notEmpty().withMessage('License key is required'),
    body('product_id').isInt().withMessage('Valid product ID is required')
  ],
  asyncHandler(async (req, res) => {
    const { license_key, product_id } = req.body;
    
    const result = await licenseIntegration.validateLicense({
      license_key,
      product_id
    });
    
    logger.info('License validated via gateway', {
      licenseKey: license_key,
      productId: product_id,
      valid: result.valid
    });
    
    res.json(result);
  })
);

// Renew license
// router.patch('/:licenseId/renew',
//   [
//     param('licenseId').isInt().withMessage('Valid license ID is required'),
//     body('new_end_date').isISO8601().withMessage('New end date must be a valid ISO 8601 date')
//   ],
//   asyncHandler(async (req, res) => {
//     const { licenseId } = req.params;
//     const { new_end_date } = req.body;
    
//     const result = await licenseIntegration.renewLicense(licenseId, new_end_date);
    
//     logger.info('License renewed via gateway', {
//       licenseId,
//       newEndDate: new_end_date
//     });
    
//     res.json(result);
//   })
// );

router.patch(
  '/:licenseId/renew',
  [
    param('licenseId')
      .isInt({ min: 1 })
      .withMessage('Valid numeric license ID is required'),

    body('end_date')
      .optional()
      .isISO8601()
      .withMessage('new_end_date must be a valid ISO 8601 date'),

    body('eps_value')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('eps_value must be a positive number'),

    body('storage_value')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('storage_value must be a positive number'),
    body('status')
      .optional()
      .isIn(['issued', 'active', 'validated', 'expired', 'revoked'])
      .withMessage('invalid status'),
    body('support_start_date')
      .optional()
      .isISO8601()
      .withMessage('support_start_date must be a valid ISO 8601 date'),
    body('support_end_date')
      .optional()
      .isISO8601()
      .withMessage('support_end_date must be a valid ISO 8601 date'),
    // body('max_users')
    //   .optional()
    //   .isInt({ min: 0 })
    //   .withMessage('max_users must be a non-negative integer'),
    body('max_assets')
      .optional()
      .isInt({ min: 0 })
      .withMessage('max_assets must be a non-negative integer'),
    // body('asset_scope')
    //   .optional()
    //   .isString()
    //   .withMessage('asset_scope must be a string'),
    body().custom((value) => {
      const hasUpdatableField =
        value?.end_date !== undefined ||
        value?.eps_value !== undefined ||
        value?.storage_value !== undefined ||
        value?.status !== undefined ||
        value?.support_start_date !== undefined ||
        value?.support_end_date !== undefined ||
        value?.max_users !== undefined ||
        value?.max_assets !== undefined ||
        value?.asset_scope !== undefined;

      if (!hasUpdatableField) {
        throw new Error('At least one field is required for renewal update');
      }
      return true;
    })
  ],

  asyncHandler(async (req, res) => {

    // Validate request
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        errors: errors.array()
      });
    }
    const { licenseId } = req.params;

    const result = await licenseIntegration.renewLicense(
      licenseId,
      req.body
    );

    logger.info('License renewed via gateway', {
      licenseId,
      updatedFields: req.body
    });

    res.json(result);
  })
);

// Revoke license
router.patch('/:licenseId/revoke',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required'),
    body('reason').optional().isString().withMessage('Reason must be a string')
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;
    const { reason } = req.body;
    
    const result = await licenseIntegration.revokeLicense(licenseId, reason);
    
    logger.info('License revoked via gateway', {
      licenseId,
      reason: reason || 'No reason provided'
    });
    
    res.json(result);
  })
);

// Expire license
router.patch('/:licenseId/expire',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required')
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;
    
    const result = await licenseIntegration.expireLicense(licenseId);
    
    logger.info('License expired via gateway', {
      licenseId
    });
    
    res.json(result);
  })
);

module.exports = router;


/***/ }),

/***/ 7174:
/***/ ((module) => {

"use strict";
module.exports = require("compression");

/***/ }),

/***/ 7208:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const logger = __webpack_require__(7484);

const logLdapEvent = (level, message, meta = {}) => {
  const safeMeta = { ...meta };
  delete safeMeta.password;
  delete safeMeta.bindPassword;

  if (level === 'error') {
    logger.error(message, safeMeta);
  } else if (level === 'warn') {
    logger.warn(message, safeMeta);
  } else {
    logger.info(message, safeMeta);
  }
};

const startSyncAudit = async (syncType, triggeredBy = 'api', ldapProviderId = null) => {
  const result = await query(
    `INSERT INTO ldap_sync_audit (sync_type, triggered_by, ldap_provider_id, status)
     VALUES ($1, $2, $3, 'running')
     RETURNING audit_id`,
    [syncType, triggeredBy, ldapProviderId],
    { isWrite: true }
  );

  logLdapEvent('info', 'LDAP sync started', {
    syncType,
    triggeredBy,
    ldapProviderId,
    auditId: result.rows[0].audit_id
  });
  return { auditId: result.rows[0].audit_id };
};

const completeSyncAudit = async (auditId, summary = {}) => {
  await query(
    `UPDATE ldap_sync_audit
     SET status = $2,
         records_processed = $3,
         records_created = $4,
         records_updated = $5,
         records_deactivated = $6,
         completed_at = CURRENT_TIMESTAMP
     WHERE audit_id = $1`,
    [
      auditId,
      summary.status || 'success',
      summary.recordsProcessed || 0,
      summary.recordsCreated || 0,
      summary.recordsUpdated || 0,
      summary.recordsDeactivated || 0
    ],
    { isWrite: true }
  );
};

const failSyncAudit = async (auditId, errorMessage) => {
  await query(
    `UPDATE ldap_sync_audit
     SET status = 'failed',
         error_message = $2,
         completed_at = CURRENT_TIMESTAMP
     WHERE audit_id = $1`,
    [auditId, errorMessage],
    { isWrite: true }
  ).catch((err) => {
    logger.error('Failed to record LDAP sync audit failure', { auditId, error: err.message });
  });
};

module.exports = {
  logLdapEvent,
  startSyncAudit,
  completeSyncAudit,
  failSyncAudit
};


/***/ }),

/***/ 7252:
/***/ ((module) => {

"use strict";
module.exports = require("express");

/***/ }),

/***/ 7484:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const winston = __webpack_require__(5124);
const path = __webpack_require__(6928);
const config = __webpack_require__(669);

// Define log format
const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    
    if (stack) {
      log += `\n${stack}`;
    }
    
    if (Object.keys(meta).length > 0) {
      log += `\n${JSON.stringify(meta, null, 2)}`;
    }
    
    return log;
  })
);

// Create logger instance
const logger = winston.createLogger({
  level: config.logging.level,
  format: logFormat,
  defaultMeta: { 
    service: config.gateway.name,
    version: config.gateway.version 
  },
  transports: [
    // Console transport
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    
    // File transport for errors
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'error.log'),
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5
    }),
    
    // File transport for all logs
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'combined.log'),
      maxsize: 5242880, // 5MB
      maxFiles: 5
    })
  ],
  
  // Handle exceptions and rejections
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'exceptions.log')
    })
  ],
  
  rejectionHandlers: [
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'rejections.log')
    })
  ]
});

// Add request logging middleware
logger.requestLogger = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('User-Agent'),
      ip: req.ip || req.connection.remoteAddress,
      userId: req.user?.id || 'anonymous'
    };
    
    if (res.statusCode >= 400) {
      logger.warn('HTTP Request', logData);
    } else {
      logger.info('HTTP Request', logData);
    }
  });
  
  next();
};

// Add service health logging
logger.serviceHealth = (serviceName, status, details = {}) => {
  const logData = {
    service: serviceName,
    status,
    ...details
  };
  
  if (status === 'healthy') {
    logger.info('Service Health Check', logData);
  } else {
    logger.error('Service Health Check Failed', logData);
  }
};

// Add circuit breaker logging
logger.circuitBreaker = (serviceName, state, details = {}) => {
  const logData = {
    service: serviceName,
    circuitState: state,
    ...details
  };
  
  logger.warn('Circuit Breaker State Change', logData);
};

// Add load balancer logging
logger.loadBalancer = (serviceName, target, details = {}) => {
  const logData = {
    service: serviceName,
    target,
    ...details
  };
  
  logger.debug('Load Balancer Selection', logData);
};

module.exports = logger;


/***/ }),

/***/ 7515:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const ServiceClient = __webpack_require__(5461);
const logger = __webpack_require__(7484);
const dotenv = __webpack_require__(818);
dotenv.config();

function getProductId(req) {
  const headerVal = req.headers['x-product-id'];
  if (headerVal) {
    const parsed = parseInt(headerVal, 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const envVal = process.env.TBIAM_PRODUCT_ID;
  if (envVal) {
    const parsed = parseInt(envVal, 10);
    console.log("-----------------parsed--------------------",parsed);
    console.log("-----------------Number.isNaN(parsed)--------------------",Number.isNaN(parsed));
    if (!Number.isNaN(parsed)) return parsed;
  }
  // return null;
}
function getProductIdSIEM(req) {
  const headerVal = req.headers['x-product-id'];
  if (headerVal) {
    const parsed = parseInt(headerVal, 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const envVal = process.env.TBSIEM_PRODUCT_ID;
  if (envVal) {
    const parsed = parseInt(envVal, 10);
    console.log("-----------------parsed--------------------",parsed);
    console.log("-----------------Number.isNaN(parsed)--------------------",Number.isNaN(parsed));
    if (!Number.isNaN(parsed)) return parsed;
  }
  // return null;
}

async function getActiveLicenseByProduct(productId) {
  const id = Number(productId);
  if (productId == null || productId === '' || !Number.isFinite(id)) {
    return null;
  }

  const sql = `
    SELECT
      pl.*,
      (NULLIF(pl.metadata->>'max_users',''))::int AS max_users,
      COALESCE(
        (NULLIF(pl.metadata->>'max_assets',''))::int,
        pl.max_assets
      ) AS max_assets,
      pl.metadata->>'asset_scope' AS asset_scope
    FROM product_licenses pl
    WHERE pl.product_id = $1
      AND pl.status IN ('active', 'validated')
      AND pl.start_date <= NOW()
      AND pl.grace_end_date >= NOW()
    ORDER BY pl.updated_at DESC
    LIMIT 1
  `;
  const { rows } = await query(sql, [id]);
  console.log("-----------------rows--------------------",rows);
  return rows[0] || null;
}

async function countUsers(productId) {
  console.log("-----------------productId--------------------",productId);
  const { rows } = await query(`SELECT current_users::int AS c FROM products WHERE product_id = $1`, [productId]);
  // const { rows } = await query(`SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`);
  return rows[0]?.c || 0;
}
async function countUsersSIEM(productId) {
  console.log("-----------------productId--------------------",productId);

  const { rows } = await query(`SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`);
  return rows[0]?.c || 0;
}

async function safeCountFromTbpam(endpoint) {
  const client = new ServiceClient('tbpam');
  const res = await client.get(endpoint);
  const data = res?.data;
  if (Array.isArray(data)) return data.length;
  if (data && typeof data.total === 'number') return data.total;
  if (data && Array.isArray(data.items)) return data.items.length;
  return 0;
}

async function countAssets(assetKind) {
  // Sum across types if 'any'
  if (!assetKind || assetKind === 'any') {
    const [hosts, devices, databases, clouds] = await Promise.all([
      safeCountFromTbpam('/api/v1/tbpam/hosts'),
      safeCountFromTbpam('/api/v1/tbpam/devices'),
      safeCountFromTbpam('/api/v1/tbpam/databases'),
      safeCountFromTbpam('/api/v1/tbpam/clouds')
    ]);
    return hosts + devices + databases + clouds;
  }
  if (assetKind === 'host') return safeCountFromTbpam('/api/v1/tbpam/hosts');
  if (assetKind === 'device') return safeCountFromTbpam('/api/v1/tbpam/devices');
  if (assetKind === 'database') return safeCountFromTbpam('/api/v1/tbpam/databases');
  if (assetKind === 'cloud') return safeCountFromTbpam('/api/v1/tbpam/clouds');
  return 0;
}

async function ensureWithinLimit(req, { type, assetKind }) {

  const productId = getProductId(req);
  // const productId = parseInt(process.env.TBIAM_PRODUCT_ID, 10);
  if (!productId) {
    const err = new Error('Product context missing');
    err.status = 400;
    throw err;
  }

  const lic = await getActiveLicenseByProduct(productId);
  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }

  if (type === 'user' && lic.max_users != null) {
    const used = await countUsers(productId);
    console.log("-----------------used--------------------",used);
    console.log("-----------------lic.max_users--------------------",lic.max_users);
    if (used >= lic.max_users) {
      const e = new Error('User limit reached');
      e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      e.code = 'LICENSE_LIMIT_USER';
      e.details = { used, max: lic.max_users };
      throw e;
    }
  }

  if (type === 'asset' && lic.max_assets != null) {
    const scope = lic.asset_scope || assetKind || 'any';
    try {
      const used = await countAssets(scope);
      if (used >= lic.max_assets) {
        const e = new Error('Asset limit reached');
        e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
        e.code = 'LICENSE_LIMIT_ASSET';
        e.details = { used, max: lic.max_assets, scope };
        throw e;
      }
    } catch (err) {
      logger.warn('Asset usage count failed', { error: err.message, scope });
      if (lic.enforcement_mode === 'hard') {
        const e = new Error('Unable to verify asset limits');
        e.status = 503;
        e.code = 'LICENSE_ASSET_COUNT_UNAVAILABLE';
        throw e;
      }
      // soft mode: allow
    }
  }

  return { ok: true };
}
async function ensureWithinLimitSIEM(req, { type, assetKind }) {

  const productId = getProductIdSIEM(req);
  // const productId = parseInt(process.env.TBIAM_PRODUCT_ID, 10);
  if (!productId) {
    const err = new Error('Product context missing');
    err.status = 400;
    throw err;
  }
  const used = await countUsersSIEM(productId);
  // console.log("-----------------used--------------------",used);
  if(used === 0) {
    return { ok: true };
  }
  const lic = await getActiveLicenseByProduct(productId);
  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }


  if (type === 'user' && lic.max_users != null) {
    console.log("-----------------used--------------------",used);
    console.log("-----------------lic.max_users--------------------",lic.max_users);
    if (used >= lic.max_users) {
      const e = new Error('User limit reached');
      e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      e.code = 'LICENSE_LIMIT_USER';
      e.details = { used, max: lic.max_users };
      throw e;
    }
  }

  if (type === 'asset' && lic.max_assets != null) {
    const scope = lic.asset_scope || assetKind || 'any';
    try {
      const used = await countAssets(scope);
      if (used >= lic.max_assets) {
        const e = new Error('Asset limit reached');
        e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
        e.code = 'LICENSE_LIMIT_ASSET';
        e.details = { used, max: lic.max_assets, scope };
        throw e;
      }
    } catch (err) {
      logger.warn('Asset usage count failed', { error: err.message, scope });
      if (lic.enforcement_mode === 'hard') {
        const e = new Error('Unable to verify asset limits');
        e.status = 503;
        e.code = 'LICENSE_ASSET_COUNT_UNAVAILABLE';
        throw e;
      }
      // soft mode: allow
    }
  }

  return { ok: true };
}

module.exports = {
  ensureWithinLimit,
  ensureWithinLimitSIEM,
  getActiveLicenseByProduct
};




/***/ }),

/***/ 7593:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { testLdapConnection } = __webpack_require__(495);
const { syncUsers, syncGroups } = __webpack_require__(9466);
const { logLdapEvent } = __webpack_require__(7208);

const ldapController = {};

ldapController.testConnection = async (req, res) => {
  const providerId = req.ldapProviderId || req.body?.ldapProviderId || req.query?.ldapProviderId;
  const result = await testLdapConnection(providerId);
  logLdapEvent('info', 'LDAP connection test succeeded', {
    ldapProviderId: result.details?.ldapProviderId,
    triggeredBy: req.user?.username || 'anonymous'
  });
  res.json(result);
};

ldapController.syncUsers = async (req, res) => {
  const triggeredBy =
    req.body?.triggeredBy || req.user?.username || req.user?.user_id || 'api';
  const providerId = req.ldapProviderId || req.body?.ldapProviderId;
  const result = await syncUsers(triggeredBy, providerId);
  res.json(result);
};

ldapController.syncGroups = async (req, res) => {
  const triggeredBy =
    req.body?.triggeredBy || req.user?.username || req.user?.user_id || 'api';
  const providerId = req.ldapProviderId || req.body?.ldapProviderId;
  const result = await syncGroups(triggeredBy, providerId);
  res.json(result);
};

module.exports = ldapController;


/***/ }),

/***/ 7636:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const path = __webpack_require__(6928);
const fs = __webpack_require__(9896);
const dotenv = __webpack_require__(818);

/**
 * Load dist-api-gateway/.env regardless of process cwd (pm2, nodemon, webpack).
 */
const envPath =
  process.env.DOTENV_PATH ||
  path.resolve(__dirname, '../../.env');

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: false });
} else {
  dotenv.config();
}

module.exports = { envPath };


/***/ }),

/***/ 7768:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { AsyncLocalStorage } = __webpack_require__(290);

const als = new AsyncLocalStorage();

const run = (data, next) => als.run(data || {}, next);
const get = (key) => {
  const store = als.getStore();
  return store ? store[key] : undefined;
};
const set = (key, value) => {
  const store = als.getStore();
  if (store) store[key] = value;
};

module.exports = { run, get, set };


/***/ }),

/***/ 7975:
/***/ ((module) => {

"use strict";
module.exports = require("express-validator");

/***/ }),

/***/ 8176:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const {
  isLdapAuthConfigured,
  resolveLdapProviderId
} = __webpack_require__(4412);

const pickLdapProviderId = (req) =>
  req.body?.ldapProviderId ||
  req.body?.ldap_provider_id ||
  req.query?.ldapProviderId ||
  req.query?.ldap_provider_id;

/**
 * Ensure LDAP env configuration is present before LDAP endpoints run.
 */
const requireLdapConfigured = (req, res, next) => {
  const providerId = pickLdapProviderId(req);

  if (providerId) {
    if (!isLdapAuthConfigured(providerId)) {
      return res.status(404).json({
        success: false,
        error: `LDAP provider "${providerId}" is not configured or not enabled`,
        code: 'LDAP_PROVIDER_NOT_FOUND'
      });
    }
    req.ldapProviderId = resolveLdapProviderId({ providerId }) || providerId;
    return next();
  }

  if (!isLdapAuthConfigured()) {
    return res.status(503).json({
      success: false,
      error: 'LDAP is not configured',
      code: 'LDAP_NOT_CONFIGURED'
    });
  }

  return next();
};

module.exports = {
  requireLdapConfigured
};


/***/ }),

/***/ 8214:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const router = express.Router();
const assetController = __webpack_require__(1146);
const { uploadFile } = __webpack_require__(1140);

router.post('/create', assetController.createAsset);
router.get('/dataForOtherServices', assetController.dataForOtherServices);
router.post('/bulkImport', assetController.bulkCreateAssets);
router.get('/getAssets', assetController.getAllAssets);
router.delete('/deleteAsset', assetController.deleteAsset);
router.post('/importAssets', uploadFile.single('file'), assetController.importAssets);
router.put('/updateAsset/:asset_id', assetController.updateAsset);
module.exports = router;

/***/ }),

/***/ 8312:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const logger = __webpack_require__(7484);
const { logLdapEvent } = __webpack_require__(7208);

const USER_ATTRS = [
  'user_id',
  'user_name',
  'user_email',
  'user_active_status',
  'admin_id',
  'ldap_provider_id',
  'ldap_dn',
  'department',
  'designation',
  'first_name',
  'last_name'
];

const fetchUserWithRoles = async (userId) => {
  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id,
            u.ldap_provider_id, u.ldap_dn, u.department, u.designation, u.first_name, u.last_name,
            COALESCE(array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL), '{}'::text[]) AS groups,
            COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
     FROM users u
     LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
     LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
     LEFT JOIN user_roles ur ON u.user_id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.role_id
     WHERE u.user_id = $1 AND u.is_deleted = false
     GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id,
              u.ldap_provider_id, u.ldap_dn, u.department, u.designation, u.first_name, u.last_name`,
    [userId]
  );
  return result.rows[0] || null;
};

const findUserByLdapDn = async (ldapDn, ldapProviderId) => {
  if (ldapProviderId) {
    const result = await query(
      `SELECT ${USER_ATTRS.join(', ')} FROM users
       WHERE ldap_provider_id = $1 AND ldap_dn = $2 AND is_deleted = false LIMIT 1`,
      [ldapProviderId, ldapDn]
    );
    return result.rows[0] || null;
  }

  const result = await query(
    `SELECT ${USER_ATTRS.join(', ')} FROM users WHERE ldap_dn = $1 AND is_deleted = false LIMIT 1`,
    [ldapDn]
  );
  return result.rows[0] || null;
};

const findUserByUsername = async (username, ldapProviderId) => {
  if (ldapProviderId) {
    const result = await query(
      `SELECT ${USER_ATTRS.join(', ')} FROM users
       WHERE user_name = $1 AND ldap_provider_id = $2 AND is_deleted = false LIMIT 1`,
      [username, ldapProviderId]
    );
    return result.rows[0] || null;
  }

  const result = await query(
    `SELECT ${USER_ATTRS.join(', ')} FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
    [username]
  );
  return result.rows[0] || null;
};

/** Match active or soft-deleted row (for re-provision after user history delete). */
const findExistingUserForProvision = async ({ ldapProviderId, ldapDn, username, email }) => {
  const select = `SELECT ${USER_ATTRS.join(', ')}, is_deleted FROM users`;

  if (ldapDn && ldapProviderId) {
    const byDn = await query(
      `${select} WHERE ldap_provider_id = $1 AND ldap_dn = $2 LIMIT 1`,
      [ldapProviderId, ldapDn]
    );
    if (byDn.rows[0]) return byDn.rows[0];
  } else if (ldapDn) {
    const byDn = await query(`${select} WHERE ldap_dn = $1 LIMIT 1`, [ldapDn]);
    if (byDn.rows[0]) return byDn.rows[0];
  }

  if (username && ldapProviderId) {
    const byName = await query(
      `${select} WHERE user_name = $1 AND ldap_provider_id = $2 LIMIT 1`,
      [username, ldapProviderId]
    );
    if (byName.rows[0]) return byName.rows[0];
  } else if (username) {
    const byName = await query(`${select} WHERE user_name = $1 LIMIT 1`, [username]);
    if (byName.rows[0]) return byName.rows[0];
  }

  if (email) {
    const byEmail = await query(`${select} WHERE user_email = $1 LIMIT 1`, [email]);
    if (byEmail.rows[0]) return byEmail.rows[0];
  }
  return null;
};

const assignUserRole = async (userId, roleName) => {
  const roleResult = await query(
    `INSERT INTO roles (role_name)
     VALUES ($1)
     ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
     RETURNING role_id, role_name`,
    [roleName],
    { isWrite: true }
  );

  await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });

  await query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, roleResult.rows[0].role_id],
    { isWrite: true }
  );

  return roleResult.rows[0].role_name;
};

const syncUserRoleGroups = async (userId, ldapGroupNames = [], ldapProviderId = null) => {
  await query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId], { isWrite: true });

  const syncedGroups = [];
  for (const groupName of ldapGroupNames) {
    let groupResult;
    if (ldapProviderId) {
      groupResult = await query(
        `INSERT INTO role_groups (group_name, ldap_provider_id)
         VALUES ($1, $2)
         ON CONFLICT (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL
         DO UPDATE SET group_name = EXCLUDED.group_name
         RETURNING group_id, group_name`,
        [groupName, ldapProviderId],
        { isWrite: true }
      );
    } else {
      groupResult = await query(
        `INSERT INTO role_groups (group_name)
         VALUES ($1)
         ON CONFLICT (group_name) DO UPDATE SET group_name = EXCLUDED.group_name
         RETURNING group_id, group_name`,
        [groupName],
        { isWrite: true }
      );
    }

    await query(
      `INSERT INTO user_role_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, groupResult.rows[0].group_id],
      { isWrite: true }
    );
    syncedGroups.push(groupResult.rows[0].group_name);
  }
  return syncedGroups;
};

/**
 * Create or refresh gateway user from LDAP. Does not assign RBAC/catalog roles —
 * roles are assigned later via user update (User Management).
 */
const provisionUserFromLdap = async (ldapUser, ldapProviderId) => {
  const {
    username,
    email,
    first_name,
    last_name,
    department,
    designation,
    ldap_dn: ldapDn,
    groups
  } = ldapUser;

  if (!username || !email) {
    const missing = [];
    if (!username) missing.push('username (sAMAccountName or login id)');
    if (!email) missing.push('email (mail, userPrincipalName, or LDAP_EMAIL_DOMAIN)');
    const err = new Error(`LDAP user is missing required fields: ${missing.join(', ')}`);
    err.status = 422;
    throw err;
  }

  const existing = await findExistingUserForProvision({
    ldapProviderId,
    ldapDn,
    username,
    email
  });
  const wasDeleted = existing?.is_deleted === true;

  await query('BEGIN', [], { isWrite: true });

  try {
    let userId;

    if (existing) {
      userId = existing.user_id;
      await query(
        `UPDATE users
         SET user_name = $1, user_email = $2, first_name = $3, last_name = $4,
             department = $5, designation = $6, ldap_dn = $7, ldap_provider_id = $8,
             user_active_status = true, is_deleted = false,
             updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $9`,
        [
          username,
          email,
          first_name,
          last_name,
          department,
          designation,
          ldapDn,
          ldapProviderId,
          userId
        ],
        { isWrite: true }
      );
      logLdapEvent('info', wasDeleted ? 'LDAP user reactivated' : 'LDAP user updated', {
        userId,
        username,
        ldapProviderId,
        reactivated: wasDeleted
      });
    } else {
      const insertResult = await query(
        `INSERT INTO users (
           user_name, user_email, first_name, last_name,
           department, designation, ldap_dn, ldap_provider_id, user_active_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
         RETURNING user_id`,
        [
          username,
          email,
          first_name,
          last_name,
          department,
          designation,
          ldapDn,
          ldapProviderId
        ],
        { isWrite: true }
      );
      userId = insertResult.rows[0].user_id;
      logLdapEvent('info', 'LDAP user provisioned', { userId, username, ldapProviderId });
    }

    await syncUserRoleGroups(userId, groups || [], ldapProviderId);

    await query('COMMIT', [], { isWrite: true });
    return fetchUserWithRoles(userId);
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => {});
    logger.error('LDAP user provisioning failed', { username, ldapProviderId, error: error.message });
    throw error;
  }
};

const deactivateUser = async (userId, reason = 'ldap_deprovision') => {
  await query(
    `UPDATE users SET user_active_status = false, updated_at = CURRENT_TIMESTAMP WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );

  await query(
    `UPDATE user_sessions SET is_active = false, revoked = true, last_seen = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_active = true`,
    [userId],
    { isWrite: true }
  );

  logLdapEvent('warn', 'LDAP user deactivated', { userId, reason });
};

module.exports = {
  fetchUserWithRoles,
  findUserByLdapDn,
  findUserByUsername,
  findExistingUserForProvision,
  provisionUserFromLdap,
  deactivateUser,
  assignUserRole,
  syncUserRoleGroups
};


/***/ }),

/***/ 8376:
/***/ ((module) => {

"use strict";
module.exports = require("ldapts");

/***/ }),

/***/ 8461:
/***/ ((module) => {

"use strict";
module.exports = require("multer");

/***/ }),

/***/ 8577:
/***/ ((module) => {

"use strict";
module.exports = require("cors");

/***/ }),

/***/ 8611:
/***/ ((module) => {

"use strict";
module.exports = require("http");

/***/ }),

/***/ 8839:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const router = express.Router();

const logger = __webpack_require__(7484);
const { createProxyMiddleware } = __webpack_require__(7016);
const https = __webpack_require__(5692);
const axios = __webpack_require__(8938);

const licenseRoutes = __webpack_require__(7164);
const authRoutes = __webpack_require__(3549);
const ldapRoutes = __webpack_require__(6534);
const authIntegration = __webpack_require__(6621);
const thirdPartyRoutes = __webpack_require__(3556);
const auditLogsRoutes = __webpack_require__(1791);
const auditLogRoutes = __webpack_require__(8880);
const assetsRoutes = __webpack_require__(8214);

const requestContext = __webpack_require__(7768);

const { licenseMiddleware } = __webpack_require__(9438);
const { auditMiddleware } = __webpack_require__(9109);
const { verifyToken } = __webpack_require__(6671);
const { authMiddleware } = __webpack_require__(5903);
const { asyncHandler } = __webpack_require__(6743);

const { getActiveLicenseByProduct } = __webpack_require__(7515);
const { getProxyStats } = __webpack_require__(2217);

__webpack_require__(7636);

const proxyAgent = new https.Agent({
  rejectUnauthorized: false
});

const SERVICE_TARGET_CACHE_TTL_MS =
  parseInt(process.env.SERVICE_TARGET_CACHE_TTL_MS, 10) || 10000;

const SERVICE_HEALTH_TIMEOUT_MS =
  parseInt(process.env.SERVICE_HEALTH_TIMEOUT_MS, 10) || 30000;

const HEALTHY_TARGET_CACHE = new Map();

/**
 * Parse service targets from env
 */
const parseServiceTargets = (rawValue, fallbackValue) => {
  if (!rawValue && !fallbackValue) return [];

  const value = (rawValue || fallbackValue || '').trim();

  if (!value) return [];

  // JSON array support
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => String(item).trim())
          .filter(Boolean);
      }
    } catch (error) {
      logger.warn('Failed to parse service target JSON array', {
        value,
        error: error.message
      });
    }
  }

  // CSV support
  if (value.includes(',')) {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [value];
};

/**
 * Remove trailing slash and optional suffix
 */
const stripTargetSuffix = (target, suffixToStrip) => {
  let normalized = target.trim().replace(/\/+$/, '');

  if (suffixToStrip && normalized.endsWith(suffixToStrip)) {
    normalized = normalized.slice(
      0,
      normalized.length - suffixToStrip.length
    );
  }

  return normalized;
};

/**
 * Get healthy backend target
 */
const getHealthyTargetForService = async (
  serviceName,
  options = {}
) => {
  const {
    envVarName,
    fallbackTarget,
    healthPath = '/health',
    targetSuffixToStrip
  } = options;

  const now = Date.now();

  const cachedTarget = HEALTHY_TARGET_CACHE.get(serviceName);

  if (
    cachedTarget &&
    now - cachedTarget.checkedAt < SERVICE_TARGET_CACHE_TTL_MS
  ) {
    return cachedTarget.target;
  }

  const candidates = parseServiceTargets(
    process.env[envVarName],
    fallbackTarget
  ).map((target) => ({
    original: target,
    proxyTarget: stripTargetSuffix(target, targetSuffixToStrip)
  }));

  for (const candidate of candidates) {
    const healthUrl =
      `${candidate.original.replace(/\/+$/, '')}${healthPath}`;

    const requestOptions = {
      timeout: SERVICE_HEALTH_TIMEOUT_MS
    };

    if (candidate.original.startsWith('https://')) {
      requestOptions.httpsAgent = proxyAgent;
    }

    try {
      const response = await axios.get(
        healthUrl,
        requestOptions
      );

      if (response.status >= 200 && response.status < 300) {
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
        error: error.message
      });
    }
  }

  HEALTHY_TARGET_CACHE.delete(serviceName);

  return null;
};

/**
 * Resolve dynamic healthy proxy target
 */
const resolveHealthyProxyTarget = (
  serviceName,
  options = {}
) => {
  return async (req, res, next) => {
    try {
      const target = await getHealthyTargetForService(
        serviceName,
        options
      );

      if (!target) {
        return res.status(503).json({
          error: 'Service unavailable',
          code: `${serviceName}_ALL_TARGETS_UNHEALTHY`,
          service: serviceName,
          message: `No healthy ${serviceName} target available`
        });
      }

      req.dynamicProxyTarget = target;

      return next();
    } catch (error) {
      logger.error('Dynamic proxy target resolution failed', {
        service: serviceName,
        error: error.message
      });

      return res.status(500).json({
        error: 'Internal server error',
        service: serviceName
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
  extraOnProxyReq
}) => ({
  target: getInitialProxyTarget(
    envVarName,
    fallbackTarget,
    targetSuffixToStrip
  ),

  router: (req) => req.dynamicProxyTarget,

  changeOrigin: true,

  secure: false,

  agent: proxyAgent,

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
      error: err.message
    });

    if (!res.headersSent) {
      return res.status(502).json({
        error: 'Bad Gateway',
        code: 'PROXY_ERROR',
        service: serviceName,
        message: 'Service temporarily unavailable'
      });
    }
  }
});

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
    resolveHealthyProxyTarget(serviceName, {
      envVarName,
      fallbackTarget,
      healthPath,
      targetSuffixToStrip
    })
  );

  middlewares.push(
    createProxyMiddleware(
      createProxyConfig({
        serviceName,
        envVarName,
        fallbackTarget,
        routePrefix: route,
        healthPath,
        targetSuffixToStrip,
        extraOnProxyReq
      })
    )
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
 * TB IAM SSO realm list — must be registered BEFORE the `/api/v1` TBVA proxy,
 * otherwise `/api/v1/sso/tbiam/realms` is forwarded to TBVA and returns 404.
 */
router.get(
  '/api/v1/sso/tbiam/realms',
  asyncHandler(async (req, res) => {
    const result = authIntegration.listKeycloakRealmsForSelection();
    res.json(result);
  })
);

router.get(
  '/api/v1/sso/tbiam/logout-url',
  asyncHandler(async (req, res) => {
    const payload = authIntegration.getKeycloakLogoutRedirectUrl({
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

router.use('/api/v1/license', licenseRoutes);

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
 * CHATBOT
 */
registerProxyRoute({
  route: '/mcp',
  serviceName: 'TBCHATBOT',
  envVarName: 'TBCHATBOT_SERVICE_URL',
  fallbackTarget: 'https://192.168.0.72:5005',
  healthPath: '/mcp/agent/health'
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
      "production" || 0,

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
  } = __webpack_require__(1490);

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
  } = __webpack_require__(1490);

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


/***/ }),

/***/ 8880:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const express = __webpack_require__(7252);
const router = express.Router();
const { Transform } = __webpack_require__(2203);
const auditLogsService = __webpack_require__(3266);
const { asyncHandler } = __webpack_require__(6743);

router.use(express.json({ limit: '10mb' }));

router.post('/', asyncHandler(
    async (req, res) => {
        const allowedFields = [
            'username',
            'product_id',
            'service_name',
            'response_time_ms',
            'metadata',
            'summary'
        ];
        const unexpectedFields = Object.keys(req.body || {}).filter((key) => !allowedFields.includes(key));
        if (unexpectedFields.length > 0) {
            return res.status(400).json({
                error: `only these fields are allowed: ${allowedFields.join(', ')}`
            });
        }

        const {
            username,
            product_id,
            service_name,
            response_time_ms,
            metadata,
            summary
        } = req.body || {};

        const hasResponseTime = response_time_ms !== undefined && response_time_ms !== null && response_time_ms !== '';
        const parsedResponseTime = hasResponseTime ? Number(response_time_ms) : null;

        if (!service_name) {
            return res.status(400).json({
                error: 'service_name is required'
            });
        }

        if (hasResponseTime && (!Number.isFinite(parsedResponseTime) || !Number.isInteger(parsedResponseTime))) {
            return res.status(400).json({
                error: 'response_time_ms must be an integer when provided'
            });
        }

        const insertedLog = await auditLogsService.insertLog({
            userId: null,
            username: username || req.user?.username || null,
            productId: product_id || null,
            serviceName: service_name,
            method: req.method,
            endpoint: req.originalUrl,
            statusCode: 201,
            ipAddress: req.ip || null,
            userAgent: req.headers['user-agent'] || null,
            responseTimeMs: parsedResponseTime,
            metadata: metadata && typeof metadata === 'object' ? metadata : {},
            summary: summary || auditLogsService.buildSummary(req.method, req.originalUrl, 201)
        });

        return res.status(201).json(insertedLog);
    })
);


module.exports = router;

/***/ }),

/***/ 8938:
/***/ ((module) => {

"use strict";
module.exports = require("axios");

/***/ }),

/***/ 8987:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const crypto = __webpack_require__(6982);
const encryptData = {};
const algorithm = 'aes-256-cbc';
/**
 * OpenSSL/Node requires aes-256-cbc key length = 32 bytes.
 * Your env value may be a passphrase of arbitrary length, so we normalize it.
 */
const rawKey = process.env.ENCRYPTION_KEY;
if (!rawKey) {
  throw new Error('Missing ENCRYPTION_KEY environment variable (used for asset encryption)');
}

// If it's a 64-char hex string, treat it as a direct 32-byte key. Otherwise hash to 32 bytes.
const key =
  typeof rawKey === 'string' && /^[0-9a-fA-F]{64}$/.test(rawKey)
    ? Buffer.from(rawKey, 'hex')
    : crypto.createHash('sha256').update(rawKey).digest();

encryptData.decrypt = (data) => {
    try {
      const [ivHex, encryptedText] = data.split(":");
      const iv = Buffer.from(ivHex, "hex");
  
      const decipher = crypto.createDecipheriv(algorithm, key, iv);
      let decrypted = decipher.update(encryptedText, "hex", "utf8");
      decrypted += decipher.final("utf8");
  
      return decrypted;
    } catch (error) {
      // Avoid logging secrets; caller can decide what to do with decryption failures.
      // Keeping message only for easier debugging.
      console.log("ERROR WHILE DECRYPTING PASSWORD", error?.message);
    }
  };
  encryptData.encrypt = (text) => {
    const iv = crypto.randomBytes(16);
  
    const cipher = crypto.createCipheriv(algorithm, key, iv);
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");
  
    return iv.toString("hex") + ":" + encrypted;
  };
  module.exports = encryptData;

/***/ }),

/***/ 9064:
/***/ ((module) => {

const ENDPOINT_LABELS = {
  //siem
  // "POST /tbsiem/customDashboard/areaChart": "Create SIEM Custom Dashboard",
  "DELETE /tbsiem/serverManagement/deleteCDB": "Delete SIEM CDB List",
  "PUT /tbsiem/serverManagement/addCDB": "Add SIEM CDB List",
  "POST /tbsiem/customDashboard/createVisualization": "Create SIEM Custom Visualization",
  "PUT /tbsiem/customDashboard/createVisualization": "Update SIEM Custom Visualization",
  "POST /tbsiem/customDashboard/createDashboard": "Create SIEM Custom Dashboard",
  "PUT /tbsiem/customDashboard/createDashboard": "Update SIEM Custom Dashboard",
  "DELETE /tbsiem/customDashboard/deleteDashboards": "Delete SIEM Custom Dashboard",
  "DELETE /tbsiem/customDashboard/deleteVisualizations": "Delete SIEM Custom Visualization",
  "DELETE /tbsiem/snapshotManagement/deletePolicy": "Delete SIEM Snapshot Policy",
  "DELETE /tbsiem/snapshotManagement/deleteSnapshot": "Delete SIEM Snapshot",
  "PUT /tbsiem/snapshotManagement/updatePolicy": "Update SIEM Snapshot Policy",
  "DELETE /tbsiem/snapshotManagement/deleteRepository": "Delete SIEM Snapshot Repository",
  "PUT /tbsiem/snapshotManagement/createFSRepository": "Create SIEM Snapshot Repository",
  "POST /tbsiem/snapshotManagement/createPolicy": "Create SIEM Snapshot Policy",
  "POST /tbsiem/snapshotManagement/takeSnapshot": "Take SIEM Snapshot",
  "POST /tbsiem/snapshotManagement/startSnapshot": "Start SIEM Snapshot",
  "POST /tbsiem/snapshotManagement/stopSnapshot": "Stop SIEM Snapshot",
  "POST /tbsiem/snapshotManagement/restoreSnapshot": "Restore SIEM Snapshot",
  "POST /tbsiem/indexManagement/policy": "Create SIEM Index Policy",
  "PUT /tbsiem/indexManagement/policy": "Update SIEM Index Policy",
  "DELETE /tbsiem/indexManagement/policy": "Delete SIEM Index Policy",
  "DELETE /tbsiem/indexManagement/deleteIndex": "Delete SIEM Index",
  "POST /tbsiem/indexManagement/openIndex": "Open SIEM Index",
  "POST /tbsiem/indexManagement/closeIndex": "Close SIEM Index",
  "POST /tbsiem/serverManagement/getDecoderFiles": "Get SIEM Decoder Files",
  "POST /tbsiem/serverManagement/addDecoders": "Add SIEM Decoder File",
  "DELETE /tbsiem/serverManagement/deleteDecoderFile": "Delete SIEM Decoder File",
  "POST /tbsiem/reportSchedule/createSchedule" : "SIEM Report Schedule",
  "PATCH /tbsiem/reportSchedule/resume" : "Resume SIEM Report Schedule",
  "PATCH /tbsiem/reportSchedule/pause" : "Pause SIEM Report Schedule",
  "DELETE /tbsiem/reportSchedule" : "Delete SIEM Report Schedule",
  "PUT /tbsiem/reportSchedule" : "Update SIEM Report Schedule",
  "GET /tbsiem/download/csv": "Download SIEM Report",
  "GET /tbsiem/serverManagement/downloadCDBlist": "Download SIEM CDB List",
  "GET /tbsiem/download/csv/history": "Download SIEM Report History",
  "GET /syslog/downloadSourceCount": "Download Syslog Source Count",
  "GET /api/auditlogs/download": "Download Audit Logs",
  "POST /connect/api/v1/connectors": "Create Connector",
  "PUT /connect/api/v1/connectors": "Update Connector",
  "DELETE /connect/api/v1/connectors": "Delete Connector",
  "PATCH /connect/api/v1/connectors/:connectorId": "Update Connector Status",
  "POST /api/assets/importAssets": "Import Assets",
  "POST /api/assets/bulkImport": "Bulk Import Assets",
  "DELETE /api/assets/deleteAsset": "Delete Asset",
  "PUT /api/assets/updateAsset": "Update Asset",
  "POST /connect/api/v1/connectors": "Create Connector",
  "PUT /connect/api/v1/connectors": "Update Connector",
  "DELETE /connect/api/v1/connectors": "Delete Connector",
  "PATCH /connect/api/v1/connectors": "Update Connector",
  //report schedule
  "POST /tbsiem/reportSchedule/createSchedule": "Create SIEM Report Schedule",
  "GET /tbsiem/reportSchedule/": "Get SIEM Report Schedule",
  "PUT /tbsiem/reportSchedule": "Update SIEM Report Schedule",
  "GET /tbsiem/download/pdf": "Download SIEM Report PDF",
  "DELETE /tbsiem/reportSchedule/:scheduleId": "Delete SIEM Report Schedule",
  "PATCH /tbsiem/reportSchedule/:scheduleId/resume": "Resume SIEM Report Schedule",
  "PATCH /tbsiem/reportSchedule/:scheduleId/pause": "Pause SIEM Report Schedule",
  "GET /syslog/list-indices/download-xlsx": "Download Syslog storage usage XLSX",
  "GET /syslog/list-indices/download-pdf": "Download Syslog storage usage PDF",
  
 
 

  //syslog
  'POST /syslog/stopServer': 'Stop Syslog Server',
  'POST /syslog/startServer': 'Start Syslog Server',
  'POST /syslog/sys_input_item': 'Create Syslog Input',
  'PUT /syslog/sys_input_item': 'Update Syslog Input',
  'GET /syslog/downloadLogsWithCaching': 'Download Syslog Logs',
  'DELETE /syslog/sys_input_item': 'Delete Syslog Input',
  'PATCH /syslog/reportSchedule/pause': 'Pause Syslog Report Schedule',
  'PATCH /syslog/reportSchedule/resume': 'Resume Syslog Report Schedule',
  'DELETE /syslog/reportSchedule': 'Delete Syslog Report Schedule',
  'PUT /syslog/reportSchedule': 'Update Syslog Report Schedule',
  'GET /syslog/download/pdf': 'Download Syslog Report PDF',
  'POST /syslog/reportSchedule/createSchedule': 'Create Syslog Report Schedule',
  'GET /syslog/downloadPdf': 'Download Syslog Report PDF',
  //auth
  'POST /api/auth/login': 'User Login',
  'POST /api/auth/register': 'User Create',
  'POST /api/auth/sso/tbiam/ropc': 'User Login',
  'POST /api/auth/logout': 'User Logout',
  "DELETE /api/auth": "Delete User",
  "PUT /api/auth": "Update User",
  "PUT /api/auth/users/by-username/:username": "Update User",
  "POST /api/v1/rbac/roles": "Create Role",
  "DELETE /api/v1/rbac/roles": "Delete Role",
  "PUT /api/v1/rbac/roles": "Update Role",
  "PATCH /api/v1/rbac/roles/:role/deactivate": "Deactivate Role",
  "PATCH /api/auth/:userId/status": "Update User Status",
  // "POST /api/v1/rbac/users": "Create User",
  // "DELETE /api/v1/rbac/users": "Delete User",
  // "PUT /api/v1/rbac/users": "Update User",
  // "POST /api/v1/rbac/permissions": "Create Permission",
  // "DELETE /api/v1/rbac/permissions": "Delete Permission",
  "POST /api/auth/sso/tbiam/logout": "User Logout",
  'POST /api/auth/signup': 'User Signup',
  'GET /api/auditlogs': 'List Audit Logs',

  //assets
  "POST /api/assets/create": "Create Asset",

  "POST /api/v1/license/product-licenses": "Create Product License",
  "POST /api/v1/license/platform-license": "Save Platform License",
  "PATCH /api/v1/license/:licenseId/activate": "Activate Product License",
  "PATCH /api/v1/license/:licenseId/deactivate": "Deactivate Product License",
  "PATCH /api/v1/license/:licenseId/renew": "Update Product License",
  "PATCH /api/v1/license/:licenseId/revoke": "Revoke Product License",
  "PATCH /api/v1/license/:licenseId/expire": "Expire Product License",

  // 'GET /api/': 'API Get',
  // 'POST /api/': 'API Create',
  // 'PUT /api/': 'API Update',
  // 'PATCH /api/': 'API Patch',
  // 'DELETE /api/': 'API Delete',
}
module.exports = {
  ENDPOINT_LABELS
};


/***/ }),

/***/ 9109:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const { buildSummary } = __webpack_require__(3201);
const jwt = __webpack_require__(829);

const getTokenUsername = (req) => {
    try {
        const authHeader = req.headers?.authorization || '';
        if (!authHeader.startsWith('Bearer ')) return null;
        const token = authHeader.slice(7).trim();
        if (!token) return null;

        const decoded = jwt.decode(token) || {};
        return (
            decoded.username ||
            decoded.preferred_username ||
            decoded.email ||
            null
        );
    } catch (error) {
        return null;
    }
};

const auditMiddleware = ({
    productId = null,
    serviceName = null,
} = {}) => {
    console.log("auditMiddleware:::::::tt",productId, serviceName);
    return (req, res, next) => {
       

        const start = Date.now();

        res.on("finish", async () => {
            try {
                // if (req.method === "GET" || req.originalUrl === 'api/auth/refresh-token') return;

                // Skip refresh-token endpoint from audit logs

                // console.log("req.path:::::::",req.path);
                // fix this soon  this if-else block is not good
                if (req.path === "/api/auth/refresh-token") {
                    return;
                }
                if (req.path === "/tbsiem/download/csv/history") {
                  
                    return;
                }
                if (req.path === "/api/v1/rbac/catalog/external-user-role-mappings") {
                  
                    return;
                }
                const requestPath = (req.originalUrl || req.path || "").split("?")[0];
                if (/^\/api\/v1\/rbac\/catalog\/external-user-role-mappings\/role\/[^/]+$/.test(requestPath)) {
                    return;
                }

                const isGet = req.method === "GET";
                const pathStr = (req.originalUrl || req.path || "").toLowerCase();
                const isDownloadGet = isGet && pathStr.includes("download");

                // For GET, only log download-style endpoints
                if (isGet && !isDownloadGet) {
                    return;
                }

                const responseTime = Date.now() - start;
                const tokenUsername = getTokenUsername(req);
                const isDeleteUserApi = req.method === 'DELETE' && requestPath.startsWith('/api/auth/');
                const isCreateUserApi =
                    req.method === 'POST' &&
                    (requestPath === '/api/auth/register' || requestPath === '/api/auth/signup');
                const isUpdateUserByUsernameApi =
                    req.method === 'PUT' &&
                    /^\/api\/auth\/users\/by-username\/[^/?#]+$/.test(requestPath);
                const isUpdateUserApi =
                    req.method === 'PUT' &&
                    /^\/api\/auth\/[^/?#]+$/.test(requestPath) &&
                    !isUpdateUserByUsernameApi;
                const isUpdateUserStatusApi =
                    req.method === 'PATCH' && /^\/api\/auth\/[^/?#]+\/status$/.test(requestPath);
                const isDeactivateRoleApi =
                    req.method === 'PATCH' &&
                    /^\/api\/v1\/rbac\/roles\/[^/?#]+\/deactivate$/.test(requestPath);
                const isLicenseMutatingApi =
                    /^\/api\/v1\/license/.test(requestPath) &&
                    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method);
                const licenseActionMatch = requestPath.match(
                    /^\/api\/v1\/license\/(?:product-licenses|platform-license|(\d+)\/(activate|deactivate|renew|revoke|expire))$/
                );
                const deletedUserFromPath = isDeleteUserApi
                    ? (requestPath.match(/^\/api\/auth\/([^/?#]+)$/)?.[1] || null)
                    : null;
                const deletedUserIdentifier = isDeleteUserApi
                    ? (
                        req.body?.deletedUsername ||
                        req.body?.username ||
                        req.body?.email ||
                        req.query?.username ||
                        req.query?.email ||
                        req.params?.username ||
                        req.params?.userId ||
                        deletedUserFromPath ||
                        null
                    )
                    : null;

                const actorUsername =
                    req.user?.username ||
                    tokenUsername ||
                    req.body?.currentUsername ||
                    req.body?.currentUserName ||
                    req.body?.requestedBy ||
                    req.body?.updatedBy ||
                    req.body?.username ||
                    req.body?.email ||
                   
                    null;

                let deletedUsername = null;
                let targetUserId = null;
                if (isDeleteUserApi || isUpdateUserApi || isUpdateUserStatusApi || isUpdateUserByUsernameApi) {
                    targetUserId =
                        req.params?.userId ||
                        requestPath.match(/^\/api\/auth\/([^/?#]+)(?:\/status)?$/)?.[1] ||
                        null;
                }
                if (isUpdateUserByUsernameApi) {
                    deletedUsername =
                        req.params?.username ||
                        requestPath.match(/^\/api\/auth\/users\/by-username\/([^/?#]+)$/)?.[1] ||
                        null;
                }
                if (targetUserId) {
                    const targetUserResult = await query(
                        `SELECT user_name FROM users WHERE user_id = $1 LIMIT 1`,
                        [targetUserId]
                    );
                    deletedUsername = targetUserResult.rows?.[0]?.user_name || null;
                }

                const username = actorUsername;

                const userId =
                    req.user?.userId || null;

                let summary = buildSummary(req.method, req.originalUrl, res.statusCode);
                const outcome = res.statusCode >= 200 && res.statusCode < 300 ? 'Success' : 'Failed';
                if (isDeleteUserApi) {
                    const deletedUserSummaryName = deletedUsername || deletedUserIdentifier;
                    summary = deletedUserSummaryName
                        ? `Delete User (${deletedUserSummaryName}) - ${outcome}`
                        : `Delete User - ${outcome}`;
                }
                if (isCreateUserApi) {
                    const createdUsername =
                        req.body?.username ||
                        req.body?.email ||
                        null;
                    summary = createdUsername
                        ? `User Create (${createdUsername}) - ${outcome}`
                        : `User Create - ${outcome}`;
                }
                if (isUpdateUserApi || isUpdateUserByUsernameApi) {
                    const updatedUsername =
                        req.body?.username ||
                        deletedUsername ||
                        targetUserId ||
                        null;
                    summary = updatedUsername
                        ? `Update User (${updatedUsername}) - ${outcome}`
                        : `Update User - ${outcome}`;
                }
                if (isUpdateUserStatusApi) {
                    const statusUsername = deletedUsername || targetUserId || null;
                    summary = statusUsername
                        ? `Update User Status (${statusUsername}) - ${outcome}`
                        : `Update User Status - ${outcome}`;
                }
                if (isDeactivateRoleApi) {
                    const roleName =
                        req.params?.role ||
                        requestPath.match(/^\/api\/v1\/rbac\/roles\/([^/?#]+)\/deactivate$/)?.[1] ||
                        null;
                    summary = roleName
                        ? `Deactivate Role (${roleName}) - ${outcome}`
                        : `Deactivate Role - ${outcome}`;
                }
                if (isLicenseMutatingApi) {
                    if (requestPath.endsWith('/product-licenses')) {
                        summary = `Product License Create - ${outcome}`;
                    } else if (requestPath.endsWith('/platform-license')) {
                        summary = `Platform License Save - ${outcome}`;
                    } else if (licenseActionMatch) {
                        const [, licenseId, action] = licenseActionMatch;
                        const label = action
                            ? action.charAt(0).toUpperCase() + action.slice(1)
                            : 'Update';
                        summary = licenseId
                            ? `Product License ${label} (${licenseId}) - ${outcome}`
                            : `Product License ${label} - ${outcome}`;
                    } else {
                        summary = `License Configuration - ${outcome}`;
                    }
                }
                await query(
                    `
                    INSERT INTO cybersio_audit_logs
                    (user_id, username, product_id, service_name,
                     method, endpoint, status_code,
                     ip_address, user_agent, response_time_ms, metadata, summary)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                    `,
                    [
                        userId,
                        username,
                        productId,
                        serviceName,
                        req.method,
                        req.originalUrl,
                        res.statusCode,
                        req.ip,
                        req.headers["user-agent"],
                        responseTime,
                        {
                            query: req.query,
                            params: req.params,
                            deletedUser: deletedUsername || deletedUserIdentifier,
                            targetUserId
                        },
                        summary
                    ],
                    { isWrite: true }
                );

            } catch (err) {
                console.error("Audit log error:", err);
            }
        });

        next();
    };
};

module.exports = { auditMiddleware };

/***/ }),

/***/ 9438:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const { ensureWithinLimit, ensureWithinLimitSIEM } = __webpack_require__(7515);
const { getUserTypeFromRoles } = __webpack_require__(4547);
const jwt = __webpack_require__(829);
const licenseIntegration = __webpack_require__(9854);
const logger = __webpack_require__(7484);
function enforceLicense(options = {}) {
  const { type, assetKind } = options;
  // console.log("-----------------enforceLicense middleware1--------------------",options , process.env.TBIAM_PRODUCT_ID);
  return async (req, res, next) => {
    try {
      await ensureWithinLimit(req, { type, assetKind });
      next();
    } catch (e) {
      const status = e.status || 403;
      return res.status(status).json({
        error: e.code || 'LICENSE_ENFORCEMENT_FAILED1',
        message: e.message,
        details: e.details ||"no details"
      });
    }
  };
}

function enforceLicenseSIEM(options = {}) {
  const { type, assetKind } = options;
  // console.log("-----------------enforceLicense middleware1--------------------",options , process.env.TBIAM_PRODUCT_ID);
  return async (req, res, next) => {
    try {
      await ensureWithinLimitSIEM(req, { type, assetKind });
      next();
    } catch (e) {
      const status = e.status || 403;
      return res.status(status).json({
        error: e.code || 'LICENSE_ENFORCEMENT_FAILED2',
        message: e.message,
        details: e.details ||"no details siem"
      });
    }
  };
}

// function licenseMiddleware(requiredProductId = null) {
//   return async (req, res, next) => {
//     try {
//       // =============================
//       // 1. Check Authorization Header
//       // =============================
//       const authHeader = req.headers.authorization;

//       if (!authHeader || !authHeader.startsWith("Bearer ")) {
//         return res.status(401).json({
//           message: "Authorization token missing"
//         });
//       }

//       const token = authHeader.split(" ")[1];
//       // =============================
//       // 2. Verify Token
//       // =============================
//       const decoded = jwt.verify(
//         token,
//         process.env.JWT_SECRET || "supersecretkey"
//       );

//       let userId = decoded?.admin_id ;
//       if(!userId){
//         userId = decoded?.user_id;
//       }
//       if (!userId) {
//         return res.status(401).json({
//           message: "Invalid token payload"
//         });
//       }
//       if (!requiredProductId) {
//         return res.status(500).json({
//           message: "Product context missing for license check"
//         });
//       }

//       // =============================
//       // 3. Check Active Product License
//       // =============================
//       const licenseResult = await query(
//         `SELECT *
//          FROM product_licenses
//          WHERE product_id = $1
//            AND status IN ('active', 'validated')
//            AND start_date <= NOW()
//            AND grace_end_date >= NOW()
//          ORDER BY updated_at DESC
//          LIMIT 1`,
//         [requiredProductId]
//       );

//       const activeProductLicense = licenseResult.rows[0];
//       if (!activeProductLicense) {
//         return res.status(403).json({
//           message: "Product license expired or inactive"
//         });
//       }

//       // =============================
//       // 5. Attach License to Request
//       // =============================
//       req.license = activeProductLicense;
//       req.licenseUserId = userId;

//       next();

//     } catch (error) {
//       console.error("License middleware error:", error);

//       if (error.name === "TokenExpiredError") {
//         return res.status(401).json({
//           message: "Token expired"
//         });
//       }

//       if (error.name === "JsonWebTokenError") {
//         return res.status(401).json({
//           message: "Invalid token"
//         });
//       }

//       return res.status(500).json({
//         message: "Internal server error"
//       });
//     }
//   };
// }


const licenseMiddleware = (requiredProductId) => {
  return async (req, res, next) => {
    try {
      if (!requiredProductId) {
        return res.status(500).json({
          message: "Product ID is required"
        });
      }

      // =============================
      // 1. Fetch Active License
      // =============================
      const { rows } = await query(
        `
        SELECT license_id, product_id, license_key, 
               start_date, end_date, grace_end_date,
               status, enforcement_mode
        FROM product_licenses
        WHERE product_id = $1
        AND status IN ('active', 'validated')
        AND start_date <= NOW()
        AND grace_end_date >= NOW()
        ORDER BY updated_at DESC
        LIMIT 1
        `,
        [requiredProductId]
      );

      const license = rows[0];

      if (!license) {
        return res.status(403).json({
          message: "No active license for this product"
        });
      }

      // =============================
      // 2. Enforcement Logic
      // =============================
      const now = new Date();
      const isExpired = new Date(license.end_date) < now;

      if (isExpired && license.enforcement_mode === "hard") {
        return res.status(403).json({
          message: "License expired"
        });
      }

      // =============================
      // 3. Attach to Request
      // =============================
      req.license = license;

      next();

    } catch (error) {
      console.error("License middleware error:", error);

      return res.status(500).json({
        message: "Internal server error"
      });
    }
  };
};


function enforcePlatformProductLicense(options = {}) {
  const { type } = options;

  return async (req, res, next) => {
    try {
      // const platformProductId = process.env.PLATFORM_PRODUCT_ID;
      // if (!platformProductId) {
      //   return res.status(500).json({
      //     error: 'PLATFORM_PRODUCT_ID is not configured',
      //     code: 'PLATFORM_PRODUCT_ID_MISSING'
      //   });
      // }

      // Bootstrap rule: when no users exist, only superAdmin can be created.
      const usersCountResult = await query(
        `SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`
      );
      const usersCount = usersCountResult.rows[0]?.c || 0;
console.log("usersCount:::::::::", usersCount);
      if (type === 'user' && usersCount === 0) {
        const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
        const hasSuperAdmin = roles.some((role) => String(role).toLowerCase() === 'super_admin');

        if (!hasSuperAdmin) {
          return res.status(400).json({
            error: 'First user must be superAdmin',
            code: 'FIRST_USER_MUST_BE_SUPERADMIN'
          });
        }

        req.platformBootstrap = true;
        return next();
      }

      // Enforce platform license for user creation after bootstrap.
      const licenseResult = await query(
        `SELECT *
         FROM platform_license
         WHERE status IN ('active', 'validated')
           AND start_date <= NOW()
           AND grace_end_date >= NOW()
         ORDER BY updated_at DESC
         LIMIT 1`
      );
console.log("licenseResult:::::::::", licenseResult.rows);
      const platformLicense = licenseResult.rows[0];
      if (!platformLicense) {
        return res.status(403).json({
          message: 'No active platform license found',
          code: 'PLATFORM_LICENSE_NOT_ACTIVE'
        });
      }

      if (type === 'user') {
        const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
        const { isAdmin } = await getUserTypeFromRoles(roles);

        if (isAdmin && platformLicense.current_admins >= platformLicense.max_admins) {
          return res.status(platformLicense.enforcement_mode === 'soft' ? 429 : 403).json({
            success: false,
            message: 'Admin license limit exceeded'
          });
        }

        if (!isAdmin && platformLicense.current_users >= platformLicense.max_users) {
          return res.status(platformLicense.enforcement_mode === 'soft' ? 429 : 403).json({
            success: false,
            message: 'User license limit exceeded'
          });
        }
      }

      req.platformLicense = platformLicense;
      // req.platformProductId = platformProductId;
      return next();
    } catch (error) {
      logger.error('Platform product license middleware failed', {
        error: error.message,
        code: error.code || null
      });
      return res.status(error.status || 500).json({
        error: error.message || 'License enforcement failed',
        code: error.code || 'PLATFORM_LICENSE_ENFORCEMENT_FAILED'
      });
    }
  };
}






module.exports = { enforceLicense, enforceLicenseSIEM, licenseMiddleware, enforcePlatformProductLicense };




/***/ }),

/***/ 9466:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const {
  withLdapClient,
  bindServiceAccount,
  searchEntries
} = __webpack_require__(495);
const {
  assertLdapConfigured,
  getLdapConfig,
  getLdapProviderIds,
  resolveLdapProviderId
} = __webpack_require__(4412);
const { mapLdapEntryToUser } = __webpack_require__(3921);
const { groupCnFromDn } = __webpack_require__(939);
const {
  startSyncAudit,
  completeSyncAudit,
  failSyncAudit,
  logLdapEvent
} = __webpack_require__(7208);
const {
  provisionUserFromLdap,
  deactivateUser,
  findUserByLdapDn
} = __webpack_require__(8312);

const USER_SYNC_ATTRS = [
  'dn',
  'sAMAccountName',
  'userPrincipalName',
  'cn',
  'mail',
  'proxyAddresses',
  'memberOf',
  'department',
  'title',
  'userAccountControl'
];

const GROUP_SYNC_ATTRS = ['dn', 'cn', 'description'];

const resolveSyncProviderId = (ldapProviderId) => {
  const providerId = resolveLdapProviderId({ providerId: ldapProviderId });
  if (!providerId) {
    const err = new Error('ldapProviderId is required when multiple LDAP providers are configured');
    err.status = 400;
    err.code = 'LDAP_PROVIDER_REQUIRED';
    throw err;
  }
  return providerId;
};

const deprovisionMissingLdapUsers = async (seenDns, summary, ldapProviderId) => {
  const result = await query(
    `SELECT user_id, ldap_dn FROM users
     WHERE ldap_provider_id = $1 AND ldap_dn IS NOT NULL
       AND is_deleted = false AND user_active_status = true`,
    [ldapProviderId]
  );

  for (const row of result.rows) {
    if (!seenDns.has(row.ldap_dn)) {
      await deactivateUser(row.user_id, 'ldap_user_removed');
      summary.recordsDeactivated += 1;
    }
  }
};

const syncUsersForProvider = async (ldapProviderId, triggeredBy = 'api') => {
  const config = assertLdapConfigured(ldapProviderId);
  const { auditId } = await startSyncAudit('users', triggeredBy, ldapProviderId);

  const summary = {
    ldapProviderId,
    status: 'success',
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsDeactivated: 0
  };

  const seenDns = new Set();

  try {
    const entries = await withLdapClient(async (client) => {
      await bindServiceAccount(client, config);
      return searchEntries(
        client,
        config.userSearchBase,
        config.userSyncFilter,
        USER_SYNC_ATTRS
      );
    }, ldapProviderId);

    const { emailDomain } = getLdapConfig(ldapProviderId);

    for (const entry of entries) {
      summary.recordsProcessed += 1;
      const ldapUser = mapLdapEntryToUser(entry, { emailDomain });
      if (!ldapUser.username || !ldapUser.email) continue;

      seenDns.add(ldapUser.ldap_dn);

      if (ldapUser.disabled) {
        const existing = ldapUser.ldap_dn
          ? await findUserByLdapDn(ldapUser.ldap_dn, ldapProviderId)
          : null;
        if (existing) {
          await deactivateUser(existing.user_id, 'ldap_account_disabled');
          summary.recordsDeactivated += 1;
        }
        continue;
      }

      const before = ldapUser.ldap_dn
        ? await findUserByLdapDn(ldapUser.ldap_dn, ldapProviderId)
        : null;
      await provisionUserFromLdap(ldapUser, ldapProviderId);

      if (!before) summary.recordsCreated += 1;
      else summary.recordsUpdated += 1;
    }

    await deprovisionMissingLdapUsers(seenDns, summary, ldapProviderId);

    await completeSyncAudit(auditId, summary);
    logLdapEvent('info', 'LDAP user sync finished', summary);

    return { success: true, message: 'LDAP users synchronized', summary };
  } catch (error) {
    await failSyncAudit(auditId, error.message);
    const err = new Error(`LDAP user sync failed: ${error.message}`);
    err.status = error.status || 500;
    throw err;
  }
};

const syncUsers = async (triggeredBy = 'api', ldapProviderId) => {
  if (ldapProviderId) {
    return syncUsersForProvider(resolveSyncProviderId(ldapProviderId), triggeredBy);
  }

  const providerIds = getLdapProviderIds();
  if (!providerIds.length) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  if (providerIds.length === 1) {
    return syncUsersForProvider(providerIds[0], triggeredBy);
  }

  const results = [];
  for (const id of providerIds) {
    results.push(await syncUsersForProvider(id, triggeredBy));
  }

  return {
    success: true,
    message: 'LDAP users synchronized for all providers',
    providers: results
  };
};

const syncGroupsForProvider = async (ldapProviderId, triggeredBy = 'api') => {
  const config = assertLdapConfigured(ldapProviderId);
  const { roleMapping } = getLdapConfig(ldapProviderId);
  const { auditId } = await startSyncAudit('groups', triggeredBy, ldapProviderId);

  const summary = {
    ldapProviderId,
    status: 'success',
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsDeactivated: 0
  };

  try {
    const entries = await withLdapClient(async (client) => {
      await bindServiceAccount(client, config);
      return searchEntries(
        client,
        config.groupSearchBase,
        config.groupSyncFilter,
        GROUP_SYNC_ATTRS
      );
    }, ldapProviderId);

    for (const entry of entries) {
      summary.recordsProcessed += 1;
      const groupName = entry.cn || groupCnFromDn(entry.dn);
      if (!groupName) continue;

      const groupResult = await query(
        `INSERT INTO role_groups (group_name, ldap_dn, ldap_provider_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL
         DO UPDATE SET ldap_dn = EXCLUDED.ldap_dn
         RETURNING group_id, group_name`,
        [groupName, entry.dn || null, ldapProviderId],
        { isWrite: true }
      );

      const platformRole = roleMapping[groupName];
      if (platformRole) {
        const roleResult = await query(
          `INSERT INTO roles (role_name)
           VALUES ($1)
           ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
           RETURNING role_id`,
          [platformRole],
          { isWrite: true }
        );

        await query(
          `INSERT INTO role_group_mappings (group_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [groupResult.rows[0].group_id, roleResult.rows[0].role_id],
          { isWrite: true }
        );
      }

      summary.recordsUpdated += 1;
    }

    await completeSyncAudit(auditId, summary);
    logLdapEvent('info', 'LDAP group sync finished', summary);

    return { success: true, message: 'LDAP groups synchronized', summary };
  } catch (error) {
    await failSyncAudit(auditId, error.message);
    const err = new Error(`LDAP group sync failed: ${error.message}`);
    err.status = error.status || 500;
    throw err;
  }
};

const syncGroups = async (triggeredBy = 'api', ldapProviderId) => {
  if (ldapProviderId) {
    return syncGroupsForProvider(resolveSyncProviderId(ldapProviderId), triggeredBy);
  }

  const providerIds = getLdapProviderIds();
  if (!providerIds.length) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  if (providerIds.length === 1) {
    return syncGroupsForProvider(providerIds[0], triggeredBy);
  }

  const results = [];
  for (const id of providerIds) {
    results.push(await syncGroupsForProvider(id, triggeredBy));
  }

  return {
    success: true,
    message: 'LDAP groups synchronized for all providers',
    providers: results
  };
};

module.exports = {
  syncUsers,
  syncGroups,
  syncUsersForProvider,
  syncGroupsForProvider
};


/***/ }),

/***/ 9622:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const { getPrimaryDatabase } = __webpack_require__(4929);
const encryptData = __webpack_require__(8987);
const { createPagination } = __webpack_require__(9952);
const csvParser = __webpack_require__(5457);
const assetService = {};

const REQUIRED_ASSET_FIELDS = ['asset_name', 'user_name', 'ip_address', 'asset_type', 'password'];

function pickAssetRow(raw = {}) {
    return {
        asset_id: raw.asset_id ?? raw.assetId ?? null,
        asset_name: raw.asset_name ?? raw.assetName,
        user_name: raw.user_name ?? raw.userName,
        ip_address: raw.ip_address ?? raw.ipAddress,
        mac_address: raw.mac_address ?? raw.macAddress ?? null,
        asset_type: raw.asset_type ?? raw.assetType,
        password: raw.password,
        operating_system: raw.operating_system ?? raw.operatingSystem ?? null,
        protocol: raw.protocol ?? null,
        last_seen_at: raw.last_seen_at ?? raw.lastSeenAt ?? null,
        created_at: raw.created_at ?? raw.createdAt ?? null,
        updated_at: raw.updated_at ?? raw.updatedAt ?? null
    };
}

function validateBulkRow(row, index) {
    for (const key of REQUIRED_ASSET_FIELDS) {
        if (row[key] === undefined || row[key] === null || String(row[key]).trim() === '') {
            const err = new Error(`Row ${index}: missing required field "${key}"`);
            err.status = 400;
            throw err;
        }
    }
}

assetService.bulkCreateAssets = async (assetsInput) => {
    const list = Array.isArray(assetsInput) ? assetsInput : assetsInput?.assets;
    if (!Array.isArray(list) || list.length === 0) {
        const err = new Error('Request body must include a non-empty "assets" array');
        err.status = 400;
        throw err;
    }

    const pool = await getPrimaryDatabase();
    if (!pool) {
        const err = new Error('Database pool is not available');
        err.status = 503;
        throw err;
    }

    const client = await pool.connect();
    const inserted = [];

    const insertSql = `
        INSERT INTO cybersio_assets (
            asset_id,
            asset_name,
            user_name,
            ip_address,
            mac_address,
            asset_type,
            password,
            operating_system,
            protocol,
            last_seen_at,
            created_at,
            updated_at
        ) VALUES (
            COALESCE($1::uuid, gen_random_uuid()),
            $2,
            $3,
            $4::inet,
            $5,
            $6,
            $7,
            $8,
            $9,
            $10,
            COALESCE($11::timestamp, CURRENT_TIMESTAMP),
            COALESCE($12::timestamp, CURRENT_TIMESTAMP)
        )
        RETURNING *
    `;

    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;

        for (let i = 0; i < list.length; i++) {
            const row = pickAssetRow(list[i]);
            validateBulkRow(row, i);

            const encryptedPassword = encryptData.encrypt(row.password);
            const params = [
                row.asset_id,
                row.asset_name,
                row.user_name,
                row.ip_address,
                row.mac_address,
                row.asset_type,
                encryptedPassword,
                row.operating_system,
                row.protocol,
                row.last_seen_at,
                row.created_at,
                row.updated_at
            ];

            const res = await client.query(insertSql, params);
            inserted.push(res.rows[0]);
        }

        await client.query('COMMIT');
        return { assets: inserted, count: inserted.length };
    } catch (e) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (_) {
                /* ignore rollback errors */
            }
        }
        if (!e.status) {
            e.status = e.code && String(e.code).startsWith('23') ? 409 : 500;
        }
        throw e;
    } finally {
        client.release();
    }
};

assetService.createAsset = async (assetData) => {
    const { asset_name, user_name, ip_address, mac_address, asset_type, password, operating_system, protocol } = assetData;
    if (!asset_name || !user_name || !ip_address || !asset_type || !password) {
        const error = new Error('Missing required fields');
        error.status = 400;
        throw error;
    }
    const encryptedPassword = encryptData.encrypt(password);
    const asset = await query(
        `INSERT INTO cybersio_assets (asset_name, user_name, ip_address, mac_address, asset_type, password, operating_system, protocol) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [asset_name, user_name, ip_address, mac_address, asset_type, encryptedPassword, operating_system, protocol]
    );
    return asset;
};
assetService.getAllAssets = async (page, limit, search) => {
    const offset = page * limit;
    const assets = await query(
        `SELECT * FROM cybersio_assets
         WHERE
           asset_name ILIKE $1 OR
           user_name ILIKE $1 OR
           ip_address::TEXT ILIKE $1 OR
           mac_address ILIKE $1 OR
           asset_type ILIKE $1
         LIMIT $2 OFFSET $3`,
        [`%${search}%`, limit, offset]
    );
    const total = await query(
        `SELECT COUNT(*) FROM cybersio_assets
         WHERE
           asset_name ILIKE $1 OR
           user_name ILIKE $1 OR
           ip_address::TEXT ILIKE $1 OR
           mac_address ILIKE $1 OR
           asset_type ILIKE $1`,
        [`%${search}%`]
    );
    const pagination = createPagination({
        page,
        limit,
        total: parseInt(total.rows[0].count, 10)
    });
    return { data: assets.rows, pagination };

};
assetService.dataForOtherServices = async (ip_address) => {
    const result = await query(
        `SELECT user_name, ip_address, password FROM cybersio_assets WHERE ip_address = $1`,
        [ip_address]
    );

    if (result.rows.length === 0) {
        throw new Error("Asset not found");
    }

    const asset = result.rows[0];

    const decryptedPassword = encryptData.decrypt(asset.password);
    const data = {
        user_name: asset.user_name,
        ip_address: asset.ip_address,
        password: decryptedPassword
    };

    return data;
};
assetService.deleteAsset = async (assetIds = []) => {
    if (assetIds.length === 0) {
        throw new Error("Asset IDs are required");
    }
    const result = await query(
        `DELETE FROM cybersio_assets WHERE asset_id = ANY($1) RETURNING *`,
        [assetIds]
    );
    return result.rows;
};
assetService.importAssets = async (file) => {
    const data = await csvParser.parseCsvFile(file);
    return data;
};

assetService.updateAsset = async (assetId, assetData) => {
    const { asset_name, user_name, ip_address, mac_address, asset_type, password, operating_system, protocol } = assetData;
  
    let queryText;
    let values;
  
    if (password) {
      const encryptedPassword = encryptData.encrypt(password);
  
      queryText = `
        UPDATE cybersio_assets 
        SET asset_name = $1,
            user_name = $2,
            ip_address = $3,
            mac_address = $4,
            asset_type = $5,
            password = $6,
            operating_system = $7,
            protocol = $8
        WHERE asset_id = $9
        RETURNING *;
      `;
  
      values = [
        asset_name,
        user_name,
        ip_address,
        mac_address,
        asset_type,
        encryptedPassword,
        operating_system,
        protocol,
        assetId
      ];
  
    } else {
      queryText = `
        UPDATE cybersio_assets 
        SET asset_name = $1,
            user_name = $2,
            ip_address = $3,
            mac_address = $4,
            asset_type = $5,
            operating_system = $6,
            protocol = $7
        WHERE asset_id = $8
        RETURNING *;
      `;
  
      values = [
        asset_name,
        user_name,
        ip_address,
        mac_address,
        asset_type,
        operating_system,
        protocol,
        assetId
      ];
    }
  
    const result = await query(queryText, values);
    return result.rows[0];
  };
module.exports = assetService;

/***/ }),

/***/ 9719:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { query } = __webpack_require__(6308);
const {
  getMaxConcurrentSessions,
  isConcurrentSessionLimitEnabled
} = __webpack_require__(2683);

const sessionTableForAccount = (accountType) =>
  accountType === 'sso' ? 'sso_user_sessions' : 'user_sessions';

const userIdColumnForAccount = (accountType) =>
  accountType === 'sso' ? 'sso_user_id' : 'user_id';

const activeSessionConditions = (alias) =>
  `${alias}.is_active = true
   AND ${alias}.revoked = false
   AND (${alias}.expires_at IS NULL OR ${alias}.expires_at > CURRENT_TIMESTAMP)`;

/**
 * True when this session row exists, is active, and not expired.
 * When MAX_CONCURRENT_SESSIONS > 0, the session must also be among the N most recent.
 */
async function isAccessTokenSessionValid(userId, sessionId, jwtId, accountType = 'local') {
  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);

  if (!isConcurrentSessionLimitEnabled()) {
    const result = await query(
      `SELECT 1
       FROM ${table} s
       WHERE s.${userCol} = $1::uuid
         AND s.session_id = $2::uuid
         AND s.jwt_id = $3::uuid
         AND ${activeSessionConditions('s')}
       LIMIT 1`,
      [userId, sessionId, jwtId]
    );
    return result.rowCount > 0;
  }

  const maxSessions = getMaxConcurrentSessions();
  const result = await query(
    `SELECT 1
     FROM ${table} s
     WHERE s.${userCol} = $1::uuid
       AND s.session_id = $2::uuid
       AND s.jwt_id = $3::uuid
       AND ${activeSessionConditions('s')}
       AND s.session_id IN (
         SELECT s2.session_id
         FROM ${table} s2
         WHERE s2.${userCol} = $1::uuid
           AND ${activeSessionConditions('s2')}
         ORDER BY s2.created_at DESC, s2.session_id DESC
         LIMIT $4
       )
     LIMIT 1`,
    [userId, sessionId, jwtId, maxSessions]
  );
  return result.rowCount > 0;
}

async function isRefreshTokenSessionValid(userId, sessionId, jwtId, accountType = 'local') {
  return isAccessTokenSessionValid(userId, sessionId, jwtId, accountType);
}

/** Update last_seen after a successful authenticated request. */
async function touchUserSession(userId, sessionId, accountType = 'local') {
  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);

  await query(
    `UPDATE ${table}
     SET last_seen = CURRENT_TIMESTAMP
     WHERE ${userCol} = $1::uuid
       AND session_id = $2::uuid
       AND is_active = true
       AND revoked = false`,
    [userId, sessionId],
    { isWrite: true }
  );
}

/**
 * Before creating a new session, revoke oldest active sessions so the user
 * stays within MAX_CONCURRENT_SESSIONS after insert.
 */
async function trimActiveSessionsForNewLogin(userId, accountType = 'local') {
  if (!isConcurrentSessionLimitEnabled()) {
    return 0;
  }

  const table = sessionTableForAccount(accountType);
  const userCol = userIdColumnForAccount(accountType);
  const maxSessions = getMaxConcurrentSessions();

  const countResult = await query(
    `SELECT COUNT(*)::int AS active_count
     FROM ${table}
     WHERE ${userCol} = $1::uuid
       AND ${activeSessionConditions(table)}`,
    [userId]
  );
  const activeCount = countResult.rows[0]?.active_count ?? 0;
  if (activeCount < maxSessions) {
    return 0;
  }

  const revokeCount = activeCount - maxSessions + 1;
  const revokeResult = await query(
    `UPDATE ${table}
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE session_id IN (
       SELECT session_id
       FROM ${table}
       WHERE ${userCol} = $1::uuid
         AND ${activeSessionConditions(table)}
       ORDER BY created_at ASC, session_id ASC
       LIMIT $2
     )`,
    [userId, revokeCount],
    { isWrite: true }
  );
  return revokeResult.rowCount;
}

/**
 * Revoke sessions past expires_at (housekeeping; optional cron).
 */
async function revokeExpiredSessions() {
  let total = 0;
  for (const table of ['user_sessions', 'sso_user_sessions']) {
    const result = await query(
      `UPDATE ${table}
       SET is_active = false,
           revoked = true,
           last_seen = CURRENT_TIMESTAMP
       WHERE is_active = true
         AND expires_at IS NOT NULL
         AND expires_at <= CURRENT_TIMESTAMP`,
      [],
      { isWrite: true }
    );
    total += result.rowCount;
  }
  return total;
}

module.exports = {
  isAccessTokenSessionValid,
  isRefreshTokenSessionValid,
  touchUserSession,
  trimActiveSessionsForNewLogin,
  revokeExpiredSessions
};


/***/ }),

/***/ 9751:
/***/ ((module) => {

/**
 * Escape special characters in LDAP filter values (RFC 4515).
 * Prevents LDAP injection when substituting user-controlled input.
 */
const escapeLdapFilter = (value) => {
  if (value == null) return '';
  return String(value).replace(/[\\*()\u0000]/g, (char) => {
    const hex = char.charCodeAt(0).toString(16).padStart(2, '0');
    return `\\${hex}`;
  });
};

/**
 * Replace {{username}} placeholder in filter templates safely.
 */
const buildUserSearchFilter = (template, username) => {
  const safeUsername = escapeLdapFilter(username);
  return template.replace(/\{\{username\}\}/gi, safeUsername);
};

module.exports = {
  escapeLdapFilter,
  buildUserSearchFilter
};


/***/ }),

/***/ 9755:
/***/ ((module) => {

"use strict";
module.exports = require("pg-query-stream");

/***/ }),

/***/ 9854:
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const crypto = __webpack_require__(6982);
const logger = __webpack_require__(7484);
const { query } = __webpack_require__(6308);

/**
 * Create a new license
 */

function parseStorageToMB(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return value;

  if (typeof value === 'string') {
    const v = value.toUpperCase().trim();
    if (v.endsWith('GB')) return parseInt(v) * 1024;
    if (v.endsWith('MB')) return parseInt(v);
  }

  throw new Error('Invalid storage_value format. Use MB or GB.');
}

function parseMetaInt(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function buildProductLicenseMetadata({
  metadata,
  max_users,
  max_assets,
  asset_scope
} = {}) {
  return {
    ...(metadata && typeof metadata === 'object' ? metadata : {}),
    ...(max_users != null && { max_users }),
    ...(max_assets != null && { max_assets }),
    ...(asset_scope != null && asset_scope !== '' && { asset_scope })
  };
}

function formatProductLicense(license) {
  if (!license) return license;

  const meta =
    license.metadata && typeof license.metadata === 'object'
      ? license.metadata
      : {};

  return {
    ...license,
    max_users:
      parseMetaInt(meta.max_users) ??
      parseMetaInt(license.max_users),
    max_assets:
      parseMetaInt(meta.max_assets) ??
      parseMetaInt(license.max_assets) ??
      0,
    asset_scope: meta.asset_scope ?? license.asset_scope ?? null
  };
}

const createLicense = async (licenseData) => {
  try {
    const {
      product_id,
      start_date,
      end_date,
      max_users,
      max_assets,
      asset_scope,
      enforcement_mode,
      eps_value,
      storage_value,
      metadata,
      grace_days
    } = licenseData;

    const storageMB = parseStorageToMB(storage_value);

    const licenseKey = crypto
      .createHmac('sha256', process.env.LICENSE_HMAC_SECRET || 'default-secret')
      .update(`${product_id}-${Date.now()}`)
      .digest('hex');

    const mergedMetadata = buildProductLicenseMetadata({
      metadata,
      max_users,
      max_assets,
      asset_scope
    });

    const start = start_date ? new Date(start_date) : new Date();
    const end = end_date
      ? new Date(end_date)
      : new Date(start.getTime() + 365 * 24 * 60 * 60 * 1000);

    const result = await query(
      `
      INSERT INTO product_licenses
      (
        product_id,
        license_key,
        start_date,
        end_date,
        grace_days,
        status,
        enforcement_mode,
        eps_value,
        storage_value,
        max_assets,
        metadata
      )
      VALUES
      (
        $1, $2, $3, $4,
        COALESCE($5, 0),
        'active',
        COALESCE($6, 'hard'),
        COALESCE($7, 0),
        COALESCE($8, 0),
        COALESCE($9, 0),
        COALESCE($10::jsonb, '{}'::jsonb)
      )
      RETURNING *;
      `,
      [
        product_id,
        licenseKey,
        start,
        end,
        grace_days || 0,
        enforcement_mode || 'hard',
        eps_value || 0,
        storageMB,
        max_assets ?? 0,
        mergedMetadata
      ],
      { isWrite: true }
    );

    return {
      message: 'License issued',
      license: formatProductLicense(result.rows[0])
    };

  } catch (error) {
    logger.error('Failed to create license', { error: error.message });
    throw error;
  }
};

/**
 * Create or update the single platform license row.
 */
const createPlatformLicense = async (licenseData) => {
  try {
    const {
      license_key,
      start_date,
      end_date,
      max_users,
      current_users,
      max_assets,
      current_assets,
      grace_days,
      status,
      enforcement_mode,
      metadata,
      max_admins,
      current_admins
    } = licenseData;

    const existingLicenseResult = await query(
      `SELECT current_users, current_admins
       FROM platform_license
       WHERE license_key = $1
       LIMIT 1`,
      [license_key]
    );

    const existingLicense = existingLicenseResult.rows[0];
    const resolvedCurrentUsers = current_users ?? existingLicense?.current_users ?? 0;
    const resolvedCurrentAdmins = current_admins ?? existingLicense?.current_admins ?? 0;

    const result = await query(
      `
      INSERT INTO platform_license
      (
        license_key,
        start_date,
        end_date,
        max_users,
        current_users,
        max_assets,
        current_assets,
        grace_days,
        status,
        enforcement_mode,
        metadata,
        max_admins,
        current_admins,
        updated_at
      )
      VALUES
      (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW()
      )
      ON CONFLICT (license_key)
      DO UPDATE SET
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        max_users = EXCLUDED.max_users,
        current_users = EXCLUDED.current_users,
        max_assets = EXCLUDED.max_assets,
        current_assets = EXCLUDED.current_assets,
        grace_days = EXCLUDED.grace_days,
        status = EXCLUDED.status,
        enforcement_mode = EXCLUDED.enforcement_mode,
        metadata = EXCLUDED.metadata,
        max_admins = EXCLUDED.max_admins,
        current_admins = EXCLUDED.current_admins,
        renewal_count = platform_license.renewal_count + 1,
        updated_at = NOW()
      RETURNING *;
      `,
      [
        license_key,
        start_date || new Date(),
        end_date,
        max_users,
        resolvedCurrentUsers,
        max_assets,
        current_assets || 0,
        grace_days || 0,
        status || 'active',
        enforcement_mode || 'hard',
        metadata || {},
        max_admins || 0,
        resolvedCurrentAdmins
      ],
      { isWrite: true }
    );

    return {
      message: 'Platform license saved successfully',
      license: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to save platform license', { error: error.message });
    throw error;
  }
};

/**
 * Get latest platform license row.
 */
const getPlatformLicense = async () => {
  try {
    const result = await query(
      `SELECT *
       FROM platform_license
       ORDER BY updated_at DESC, created_at DESC
       LIMIT 1`
    );

    if (result.rowCount === 0) {
      const err = new Error('Platform license not found');
      err.status = 404;
      throw err;
    }

    logger.info('Platform license retrieved successfully', {
      licenseKey: result.rows[0]?.license_key
    });

    return {
      license: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to get platform license', { error: error.message });
    throw error;
  }
};

/**
 * Create product license in product_licenses table.
 */
const createProductLicense = async (licenseData) => {
  try {
    const {
      product_id,
      license_key,
      start_date,
      end_date,
      grace_days,
      status,
      enforcement_mode,
      eps_value,
      storage_value,
      max_users,
      max_assets,
      asset_scope,
      metadata,
      support_start_date,
      support_end_date
    } = licenseData;

    const storageMB = parseStorageToMB(storage_value);
    const mergedMetadata = buildProductLicenseMetadata({
      metadata,
      max_users,
      max_assets,
      asset_scope
    });

    const result = await query(
      `
      INSERT INTO product_licenses
      (
        product_id,
        license_key,
        start_date,
        end_date,
        grace_days,
        status,
        enforcement_mode,
        eps_value,
        storage_value,
        max_assets,
        metadata,
        support_start_date,
        support_end_date
      )
      VALUES
      (
        $1, $2, $3, $4,
        COALESCE($5, 0),
        COALESCE($6, 'active'),
        COALESCE($7, 'hard'),
        COALESCE($8, 0),
        COALESCE($9, 0),
        COALESCE($10, 0),
        COALESCE($11, '{}'::jsonb),
        COALESCE($12, CURRENT_TIMESTAMP),
        COALESCE($13, CURRENT_TIMESTAMP)
      )
      RETURNING *;
      `,
      [
        product_id,
        license_key,
        start_date || new Date(),
        end_date,
        grace_days || 0,
        status || 'active',
        enforcement_mode || 'hard',
        eps_value || 0,
        storageMB,
        max_assets ?? 0,
        mergedMetadata,
        support_start_date || new Date(),
        support_end_date || new Date()
      ],
      { isWrite: true }
    );

    return {
      message: 'Product license created successfully',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to create product license', { error: error.message });
    throw error;
  }
};

/**
 * Activate a license
 */
const activateLicense = async (licenseId) => {
  try {
    const result = await query(
      `UPDATE product_licenses
       SET status='active', start_date=NOW(), updated_at=NOW()
       WHERE product_license_id=$1 AND status='issued'
       RETURNING *`,
      [licenseId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found or already active');
      err.status = 404;
      throw err;
    }

    logger.info('License activated successfully', {
      licenseId,
      endDate: result.rows[0]?.end_date
    });

    return {
      message: 'License activated',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to activate license', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Validate a license
 */
const validateLicense = async (licenseData) => {
  try {
    const { license_key, product_id } = licenseData;

    if (!license_key || !product_id) {
      const err = new Error('Missing required fields: license_key, product_id');
      err.status = 400;
      throw err;
    }

    const result = await query(
      `SELECT * FROM product_licenses 
       WHERE license_key = $1 
         AND product_id = $2 
         AND status IN ('active', 'validated')
         AND start_date <= NOW()
         AND grace_end_date >= NOW()`,
      [license_key, product_id]
    );

    if (result.rowCount === 0) {
      const err = new Error('License not valid, expired, or inactive');
      err.status = 404;
      throw err;
    }

    logger.info('License validated successfully', {
      licenseKey: license_key,
      productId: product_id
    });

    return {
      valid: true,
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to validate license', {
      error: error.message,
      licenseKey: licenseData?.license_key,
      productId: licenseData?.product_id
    });
    throw error;
  }
};

/**
 * Renew a license
 */
// const renewLicense = async (licenseId, newEndDate) => {
//   try {
//     const result = await query(
//       `UPDATE licenses
//        SET end_date=$1, renewal_count=renewal_count+1, updated_at=NOW()
//        WHERE license_id=$2 AND status='active'
//        RETURNING *`,
//       [newEndDate, licenseId],
//       { isWrite: true }
//     );

//     if (result.rowCount === 0) {
//       const err = new Error('License not found or not active');
//       err.status = 404;
//       throw err;
//     }

//     logger.info('License renewed successfully', {
//       licenseId,
//       newEndDate
//     });

//     return {
//       message: 'License renewed',
//       license: result.rows[0]
//     };
//   } catch (error) {
//     logger.error('Failed to renew license', {
//       error: error.message,
//       licenseId,
//       newEndDate
//     });
//     throw error;
//   }
// };

const renewLicense = async (licenseId, payload) => {
  try {
    const {
      end_date,
      eps_value,
      storage_value,
      status,
      support_start_date,
      support_end_date,
      max_users,
      max_assets,
      asset_scope
    } = payload;

    let updates = [];
    let values = [];
    let index = 1;
    const metadataPatch = {};

    // Optional updates
    if (end_date !== undefined) {
      updates.push(`end_date = $${index++}`);
      values.push(end_date);
    }

    if (eps_value !== undefined) {
      updates.push(`eps_value = $${index++}`);
      values.push(eps_value);
    }

    if (storage_value !== undefined) {
      const storageMB =
        typeof storage_value === 'string'
          ? parseStorageToMB(storage_value)
          : Number(storage_value);
      updates.push(`storage_value = $${index++}`);
      values.push(storageMB);
    }

    if (status !== undefined) {
      updates.push(`status = $${index++}`);
      values.push(status);
    }

    if (support_start_date !== undefined) {
      updates.push(`support_start_date = $${index++}`);
      values.push(support_start_date);
    }

    if (support_end_date !== undefined) {
      updates.push(`support_end_date = $${index++}`);
      values.push(support_end_date);
    }

    if (max_assets !== undefined) {
      updates.push(`max_assets = $${index++}`);
      values.push(max_assets);
      metadataPatch.max_assets = max_assets;
    }

    if (max_users !== undefined) {
      metadataPatch.max_users = max_users;
    }

    if (asset_scope !== undefined) {
      metadataPatch.asset_scope = asset_scope;
    }

    if (Object.keys(metadataPatch).length > 0) {
      updates.push(
        `metadata = COALESCE(metadata, '{}'::jsonb) || $${index++}::jsonb`
      );
      values.push(JSON.stringify(metadataPatch));
    }

    if (updates.length === 0) {
      const err = new Error('At least one updatable field is required');
      err.status = 400;
      throw err;
    }

    // Always increment renewal + update timestamp
    updates.push(`renewal_count = renewal_count + 1`);
    updates.push(`updated_at = NOW()`);

    const queryText = `
      UPDATE product_licenses
      SET ${updates.join(', ')}
      WHERE license_id = $${index}
    
      RETURNING *;
    `;

    values.push(licenseId);

    const result = await query(queryText, values, { isWrite: true });

    if (result.rowCount === 0) {
      const err = new Error('License not found or not active');
      err.status = 404;
      throw err;
    }

    logger.info('License renewed successfully', {
      licenseId,
      updatedFields: {
        end_date,
        eps_value,
        storage_value,
        status,
        support_start_date,
        support_end_date,
        max_users,
        max_assets,
        asset_scope
      }
    });

    return {
      message: 'License renewed',
      license: formatProductLicense(result.rows[0])
    };

  } catch (error) {
    logger.error('Failed to renew license', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Revoke a license
 */
const revokeLicense = async (licenseId, reason) => {
  try {
    const result = await query(
      `UPDATE product_licenses
       SET status='revoked', revoked_reason=$1, updated_at=NOW()
       WHERE product_license_id=$2::uuid AND status!='revoked'
       RETURNING *`,
      [reason || 'No reason provided', licenseId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found or already revoked');
      err.status = 404;
      throw err;
    }

    logger.info('License revoked successfully', {
      licenseId,
      reason: reason || 'No reason provided'
    });

    return {
      message: 'License revoked',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to revoke license', {
      error: error.message,
      licenseId,
      reason
    });
    throw error;
  }
};

/**
 * Expire a license manually
 */
const expireLicense = async (licenseId) => {
  try {
    const result = await query(
      `UPDATE product_licenses
       SET status='expired', updated_at=NOW()
       WHERE product_license_id=$1::uuid AND status IN ('active', 'validated')
       RETURNING *`,
      [licenseId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found or not active');
      err.status = 404;
      throw err;
    }

    logger.info('License expired manually', {
      licenseId
    });

    return {
      message: 'License expired manually',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to expire license', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Get licenses for a specific user
 */
const getUserLicenses = async (userId) => {
  try {
    const result = await query(`
      SELECT 
        l.*,
        p.name AS product_name
      FROM product_licenses l
      LEFT JOIN products p ON l.product_id = p.product_id
      ORDER BY l.created_at DESC`,
      []
    );

    // console.log("result:::::::",result);

    logger.info('User licenses retrieved successfully', {
      userId,
      licenseCount: result.rows?.length || 0
    });

    return {
      licenses: result.rows.map(formatProductLicense)
    };
  } catch (error) {
    logger.error('Failed to get user licenses', {
      error: error.message,
      userId
    });
    throw error;
  }
};

/**
 * Get all licenses
 */
const getAllLicenses = async () => {
  try {
    const result = await query(
      `SELECT l.*, p.name AS product_name
       FROM product_licenses l
       LEFT JOIN products p ON l.product_id = p.product_id
       ORDER BY l.created_at DESC`
    );
   

    logger.info('All licenses retrieved successfully', {
      licenseCount: result.rows?.length || 0
    });

    return {
      licenses: result.rows.map(formatProductLicense)
    };
  } catch (error) {
    logger.error('Failed to get all licenses', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Get license by ID
 */
const getLicenseById = async (licenseId) => {
  try {
    const result = await query(
      `SELECT l.*, p.name AS product_name
       FROM product_licenses l
       LEFT JOIN products p ON l.product_id = p.product_id
       WHERE l.product_license_id = $1::uuid`,
      [licenseId]
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found');
      err.status = 404;
      throw err;
    }

    logger.info('License retrieved by ID', {
      licenseId
    });

    return {
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to get license by ID', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Create a new product
 */
const createProduct = async (productData) => {
  try {
    const { name, description, price, supports_user_limits, supports_asset_limits, current_users, current_assets } = productData;
    
    const result = await query(
      `INSERT INTO products
        (name, description, price, supports_user_limits, supports_asset_limits, current_users, current_assets)
       VALUES ($1, $2, $3, COALESCE($4, true), COALESCE($5, true), COALESCE($6, 0), COALESCE($7, 0))
       RETURNING *`,
      [name, description || null, price || 0.00, supports_user_limits, supports_asset_limits, 0,0],
      { isWrite: true }
    );

    logger.info('Product created successfully', {
      productId: result.rows[0].product_id,
      productName: name
    });

    return {
      message: 'Product created successfully',
      product: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to create product', {
      error: error.message,
      productName: productData?.name
    });
    throw error;
  }
};

/**
 * Get all products
 */
const getAllProducts = async () => {
  try {
    const result = await query(
      `SELECT product_id,name,description,created_at
       FROM products
       ORDER BY product_id ASC`
    );

    logger.info('All products retrieved successfully', {
      productCount: result.rows?.length || 0
    });

    return {
      products: result.rows
    };
  } catch (error) {
    logger.error('Failed to get all products', {
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  createPlatformLicense,
  getPlatformLicense,
  createProductLicense,
  createLicense,
  activateLicense,
  validateLicense,
  renewLicense,
  revokeLicense,
  expireLicense,
  getUserLicenses,
  getAllLicenses,
  getLicenseById,
  createProduct,
  getAllProducts
};


/***/ }),

/***/ 9896:
/***/ ((module) => {

"use strict";
module.exports = require("fs");

/***/ }),

/***/ 9952:
/***/ ((module) => {

/**
 * Build a consistent pagination response.
 * @param {object} params
 * @param {number} params.page - Zero-based page index.
 * @param {number} params.limit - Page size.
 * @param {number} params.total - Total number of items across all pages.
 * @returns {{page:number, limit:number, total:number, totalPages:number}}
 */
function createPagination({ page = 0, limit = 10, total = 0 } = {}) {
  const safePage = Number.isFinite(Number(page)) ? Number(page) : 0;
  const safeLimit = Number.isFinite(Number(limit)) ? Number(limit) : 10;
  const safeTotal = Number.isFinite(Number(total)) ? Number(total) : 0;

  const totalPages = safeLimit > 0 ? Math.ceil(safeTotal / safeLimit) : 0;

  return {
    page: safePage,
    limit: safeLimit,
    total: safeTotal,
    totalPages
  };
}

module.exports = { createPagination };



/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			id: moduleId,
/******/ 			loaded: false,
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Flag the module as loaded
/******/ 		module.loaded = true;
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/******/ 	// expose the module cache
/******/ 	__webpack_require__.c = __webpack_module_cache__;
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/node module decorator */
/******/ 	(() => {
/******/ 		__webpack_require__.nmd = (module) => {
/******/ 			module.paths = [];
/******/ 			if (!module.children) module.children = [];
/******/ 			return module;
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
/******/ 	
/******/ 	// module cache are used so entry inlining is disabled
/******/ 	// startup
/******/ 	// Load entry module and return exports
/******/ 	var __webpack_exports__ = __webpack_require__(__webpack_require__.s = 44);
/******/ 	module.exports = __webpack_exports__;
/******/ 	
/******/ })()
;
//# sourceMappingURL=bundle.js.map