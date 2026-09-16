require('./loadEnv');
const { parseServiceBaseUrl } = require('../utils/serviceEnvUrl');

const config = {
  // Server Configuration
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  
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
      url: parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://192.168.0.178:9006'),
      healthEndpoint: '/health',
      timeout: 5000,
      retries: 3,
      secure: true
    },
    tbsiem: {
      name: 'tbsiem-service',
      url: parseServiceBaseUrl(process.env.TBSIEM_SERVICE_URL, 'https://192.168.0.20:5001'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbpam: {
      name: 'tbpam-service',
      url: parseServiceBaseUrl(process.env.TBPAM_SERVICE_URL, 'https://192.168.0.81:9003'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    syslog: {
      name: 'syslog-service',
      url: parseServiceBaseUrl(process.env.SYSLOG_SERVICE_URL, 'https://192.168.0.20:5204'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbiam: {
      name: 'tbiam',
      url: parseServiceBaseUrl(process.env.TBIAM_SERVICE_URL, 'https://192.168.0.34:9001'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbueba: {
      name: 'tbueba-service',
      url: parseServiceBaseUrl(process.env.TBUEBA_SERVICE_URL, 'https://192.168.0.20:1443'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbpatch: {
      name: 'tbpatch-service',
      url: parseServiceBaseUrl(process.env.TBPATCH_SERVICE_URL, 'https://192.168.0.19:8084'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbva: {
      name: 'tbva-service',
      url: parseServiceBaseUrl(process.env.TBVA_SERVICE_URL, 'https://192.168.0.33:3001/api/v1'),
      healthEndpoint: '/api/v1/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbnac: {
      name: 'tbnac-service',
      url: parseServiceBaseUrl(process.env.TBNAC_SERVICE_URL, 'https://192.168.0.61:9005'),
      healthEndpoint: '/',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbchatbot: {
      name: 'tbchatbot-service',
      url: parseServiceBaseUrl(process.env.TBCHATBOT_SERVICE_URL, 'https://192.168.0.72:443'),
      healthEndpoint: '/mcp/agent/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tba: {
      name: 'tba-service',
      url: parseServiceBaseUrl(process.env.TBA_SERVICE_URL, 'https://192.168.0.72:8443'),
      healthEndpoint: '/auto/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbsoar: {
      name: 'tbsoar-service',
      url: parseServiceBaseUrl(process.env.TBSOAR_SERVICE_URL, 'https://192.168.0.34:8001'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    tbconnector: {
      name: 'tbconnector-service',
      url: parseServiceBaseUrl(process.env.TBCONNECTOR_SERVICE_URL, 'https://192.168.0.188:8080'),
      healthEndpoint: '/health',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    log_forwarding: {
      name: 'log-forwarding-service',
      url: parseServiceBaseUrl(process.env.LOG_FORWARDING_SERVICE_URL, 'https://192.168.0.62:8080'),
      healthEndpoint: '/api/logforwarder/status',
      timeout: 30000,
      retries: 3,
      secure: true
    },
    aisoc: {
      name: 'aisoc-service',
      url: parseServiceBaseUrl(process.env.AISOC_SERVICE_URL, 'https://192.168.0.20:3001'),
      healthEndpoint: '/ai-soc/health',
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
