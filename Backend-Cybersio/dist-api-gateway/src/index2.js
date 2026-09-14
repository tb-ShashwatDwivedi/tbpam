// const express = require('express');
// const cors = require('cors');
// const helmet = require('helmet');
// const compression = require('compression');
// const rateLimit = require('express-rate-limit');
// const morgan = require('morgan');
// const https = require('https');
// const http = require('http');
// const fs = require('fs');
// const { initializeDatabase } = require('./database/db');
// const { startUserCountUpdate } = require('./services/tbiamIntegration');
// require('./utils/backgroundJobs');

// // Load environment variables directly from .env
// require('dotenv').config();
// const logger = require('./utils/logger');
// const routes = require('./routes');
// const { createRouteProxies } = require('./middleware/proxy');
// const { initializeServiceDiscovery } = require('./services/ServiceDiscovery');
// const { 
//   errorConverter, 
//   errorHandler, 
//   notFoundHandler,
//   validationErrorHandler,
//   rateLimitErrorHandler
// } = require('./middleware/errorHandler');

// const app = express();

// // Initialize service discovery
// initializeServiceDiscovery();

// // Security middleware
// app.use(helmet({
//   contentSecurityPolicy: false, // Disable for development
//   crossOriginEmbedderPolicy: false
// }));

// // CORS configuration
// const allowedOrigins = process.env.ALLOWED_ORIGINS ? 
//   process.env.ALLOWED_ORIGINS.split(',') : 
//   ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'];

// // app.use(cors({
// //   // origin: allowedOrigins,
// //   origin: true,
// //   credentials: true,
// //   methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
// //   allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
// // }));

// app.use(cors());

// // Rate limiting
// const rateLimitWindowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000; // 15 minutes
// const rateLimitMaxRequests = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 1000;

// const limiter = rateLimit({
//   windowMs: rateLimitWindowMs,
//   max: rateLimitMaxRequests,
//   message: {
//     error: 'Too many requests from this IP',
//     code: 'RATE_LIMIT_EXCEEDED',
//     retryAfter: Math.ceil(rateLimitWindowMs / 1000)
//   },
//   standardHeaders: true,
//   legacyHeaders: false,
//   handler: (req, res) => {
//     logger.warn('Rate limit exceeded', {
//       ip: req.ip,
//       userAgent: req.get('User-Agent'),
//       url: req.originalUrl
//     });
    
//     res.status(429).json({
//       error: 'Too many requests from this IP',
//       code: 'RATE_LIMIT_EXCEEDED',
//       retryAfter: Math.ceil(rateLimitWindowMs / 1000)
//     });
//   }
// });
// app.use(limiter);

// // Body parsing middleware
// app.use(express.json({ limit: '10mb' }));
// app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// app.use(compression());

// // Request logging middleware
// const nodeEnv = process.env.NODE_ENV || 'development';
// if (nodeEnv !== 'test') {
//   app.use(morgan('combined', { 
//     stream: { 
//       write: message => logger.info(message.trim()) 
//     } 
//   }));
// }

// // Add request ID to each request
// app.use((req, res, next) => {
//   req.id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
//   res.setHeader('X-Request-ID', req.id);
//   next();
// });

// // Gateway routes
// app.use('', routes);

// // Create and apply proxy routes
// const routeProxies = createRouteProxies();
// Object.entries(routeProxies).forEach(([route, proxy]) => {
//   app.use(route, proxy);
// });

// // API documentation endpoint
// app.get('/api/docs', (req, res) => {
//   const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
//   const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
  
//   res.json({
//     service: `${gatewayName} API Documentation`,
//     version: gatewayVersion,
//     description: 'API Gateway for Cybersio Microservices Architecture',
//     timestamp: new Date().toISOString(),
//     endpoints: {
//       'GET /api/v1/health': 'Gateway health check',
//       'GET /api/v1/stats': 'Gateway statistics',
//       'GET /api/v1/health/:service': 'Individual service health check',
//       'POST /api/v1/cache/clear': 'Clear service health cache',
//       'GET /api/v1/circuit-breakers': 'Get circuit breaker status',
//       'GET /api/v1/docs': 'This documentation'
//     },
//     services: {
//       rbac: {
//         name: 'rbac-service',
//         url: process.env.RBAC_SERVICE_URL || 'https://192.168.0.19:8081'
//       },
//       tbsiem: {
//         name: 'tbsiem-service', 
//         url: process.env.TBSIEM_SERVICE_URL || 'https://192.168.1.88:5001'
//       },
//       tbpam: {
//         name: 'tbpam-service',
//         url: process.env.TBPAM_SERVICE_URL || 'http://192.168.0.81:9001'
//       },
//       syslog: {
//         name: 'syslog-service',
//         url: process.env.SYSLOG_SERVICE_URL || 'https://192.168.1.88:5104'
//       },
//       tbiam: {
//         name: 'tbiam-service',
//         url: process.env.TBIAM_SERVICE_URL || 'https://192.168.0.49:9001'
//       },
//       tbueba: {
//         name: 'tbueba-service',
//         url: process.env.TBUEBA_SERVICE_URL || 'https://192.168.0.34:443'
//       }
//     }
//   });
// });

// // Root endpoint
// app.get('/', (req, res) => {
//   const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
//   const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
  
//   res.json({
//     service: gatewayName,
//     version: gatewayVersion,
//     description: 'API Gateway for Cybersio Microservices Architecture',
//     status: 'running',
//     timestamp: new Date().toISOString(),
//     documentation: '/api/docs',
//     health: '/api/v1/health'
//   });
// });

// // Error handling middleware
// app.use(validationErrorHandler);
// app.use(rateLimitErrorHandler);
// app.use(errorConverter);
// app.use(errorHandler);

// // 404 handler for undefined routes
// app.use('*', notFoundHandler);

// // Initialize and start server
// async function startServer() {
//   try {
//     const port = process.env.PORT || 8080;
//     const nodeEnv = process.env.NODE_ENV || 'development';
    
//     logger.info('🚀 Starting Cybersio API Gateway...');
//     logger.info(`📊 Environment: ${nodeEnv}`);
//     logger.info(`🔒 Security: Helmet enabled`);
//     logger.info(`⚡ Rate limiting: ${rateLimitMaxRequests} requests per ${rateLimitWindowMs}ms`);
//     logger.info(`🌐 CORS origins: ${allowedOrigins.join(', ')}`);
    
//     // Log configured services
//     logger.info('🔧 Configured services:');
//     logger.info(`  - rbac: ${process.env.RBAC_SERVICE_URL || 'http://localhost:8081'}`);
//     logger.info(`  - tbsiem: ${process.env.TBSIEM_SERVICE_URL || 'https://192.168.1.88:5001'}`);
//     logger.info(`  - tbpam: ${process.env.TBPAM_SERVICE_URL || 'http://192.168.0.81:9001'}`);
//     logger.info(`  - tbiam: ${process.env.TBIAM_SERVICE_URL || 'https://192.168.0.49:9001'}`);
//     logger.info(`  - tbueba: ${process.env.TBUEBA_SERVICE_URL || 'https://192.168.0.34:443'}`);

//     // Create HTTPS or HTTP server
//     let server;
//     if (process.env.HTTPS_KEY && process.env.HTTPS_CERT) {
//       try {
//         const options = {
//           key: fs.readFileSync(process.env.HTTPS_KEY),
//           cert: fs.readFileSync(process.env.HTTPS_CERT),
//         };
//         server = https.createServer(options, app);
//         logger.info('HTTPS server initialized');
//       } catch (error) {
//         logger.error('Failed to initialize HTTPS server:', error);
//         process.exit(1); // Exit if HTTPS setup fails
//       }
//     } else {
//       logger.warn('HTTPS_KEY or HTTPS_CERT not defined. Falling back to HTTP');
//       server = http.createServer(app);
//     }

//     // Start server
//     server.listen(port, () => {
//       const protocol = server instanceof https.Server ? 'HTTPS' : 'HTTP';
//       logger.info(`🚀 API Gateway running on ${protocol} at port ${port}`);
//       logger.info(`📝 Health check: ${protocol.toLowerCase()}://localhost:${port}/api/v1/health`);
//       logger.info(`📚 API docs: ${protocol.toLowerCase()}://localhost:${port}/api/docs`);
//       logger.info(`🏠 Root: ${protocol.toLowerCase()}://localhost:${port}/`);
      
//       // Start periodic user count updates
//       // startUserCountUpdate();
//     });

//     // Graceful shutdown
//     const gracefulShutdown = (signal) => {
//       logger.info(`${signal} received. Shutting down gracefully...`);
//       server.close(async () => {
//         try {
//           logger.info('Process terminated gracefully');
//           process.exit(0);
//         } catch (error) {
//           logger.error('Error during shutdown:', error);
//           process.exit(1);
//         }
//       });
//     };

//     process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
//     process.on('SIGINT', () => gracefulShutdown('SIGINT'));

//     // Handle uncaught exceptions
//     process.on('uncaughtException', (error) => {
//       logger.error('Uncaught Exception:', error);
//       process.exit(1);
//     });

//     process.on('unhandledRejection', (reason, promise) => {
//       logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
//       process.exit(1);
//     });

//     return server;

//   } catch (error) {
//     logger.error('Failed to start server:', error);
//     process.exit(1);
//   }
// }

// // Start the server if this file is run directly
// if (require.main === module) {
//   startServer();
// }

// module.exports = app;

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const https = require('https');
const http = require('http');
const { buildHttpsOptions } = require('./utils/tlsOptions');
const { initializeDatabase } = require('./database/db');
const { startUserCountUpdate } = require('./services/tbiamIntegration');
require('./utils/backgroundJobs');

// Load environment variables directly from .env
require('dotenv').config();
const logger = require('./utils/logger');
const routes = require('./routes');
const { createRouteProxies } = require('./middleware/proxy');
const { initializeServiceDiscovery } = require('./services/ServiceDiscovery');
const { 
  errorConverter, 
  errorHandler, 
  notFoundHandler,
  validationErrorHandler,
  rateLimitErrorHandler
} = require('./middleware/errorHandler');

const app = express();

// Initialize service discovery
initializeServiceDiscovery();

// Security middleware — frameguard + CSP frame-ancestors block clickjacking
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: helmet.contentSecurityPolicy.dangerouslyDisableDefaultSrc,
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  frameguard: { action: 'deny' },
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

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(compression());

// Request logging middleware
const nodeEnv = process.env.NODE_ENV || 'development';
if (nodeEnv !== 'test') {
  app.use(morgan('combined', { 
    stream: { 
      write: message => logger.info(message.trim()) 
    } 
  }));
}

// Add request ID to each request
app.use((req, res, next) => {
  req.id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
  res.setHeader('X-Request-ID', req.id);
  next();
});

// Gateway routes
app.use('', routes);

// Create and apply proxy routes
const routeProxies = createRouteProxies();
Object.entries(routeProxies).forEach(([route, proxy]) => {
  app.use(route, proxy);
});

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
    const nodeEnv = process.env.NODE_ENV || 'development';
    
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

    // Create HTTPS or HTTP server
    let server;
    if (process.env.HTTPS_KEY && process.env.HTTPS_CERT) {
      try {
        const options = buildHttpsOptions(process.env.HTTPS_KEY, process.env.HTTPS_CERT);
        server = https.createServer(options, app);
        logger.info('HTTPS server initialized (TLS 1.2+ with strong ciphers; CCM_8 disabled)');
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
if (require.main === module) {
  startServer();
}

module.exports = app;
