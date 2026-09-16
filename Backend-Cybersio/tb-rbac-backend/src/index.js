const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const https = require('https');
const http = require('http');
const fs = require('fs');

// Load environment variables directly from .env
require('dotenv').config();
const logger = require('./utils/logger');
const database = require('./config/database');
const authorizationService = require('./services/AuthorizationService');
const routes = require('./routes');
const { errorConverter, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for development
  crossOriginEmbedderPolicy: false
}));

// CORS configuration
// const allowedOrigins = process.env.ALLOWED_ORIGINS ? 
//   process.env.ALLOWED_ORIGINS.split(',') : 
//   ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002', 'http://192.168.0.26:9000'];

// app.use(cors({
//   origin: allowedOrigins,
//   credentials: true,
//   methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS' , 'PATCH'],
//   allowedHeaders: ['Content-Type', 'Authorization']
// }));

// Rate limiting
const rateLimitWindowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000; // 15 minutes
const rateLimitMaxRequests = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100;

const limiter = rateLimit({
  windowMs: rateLimitWindowMs,
  max: rateLimitMaxRequests,
  message: {
    error: 'Too many requests from this IP',
    retryAfter: Math.ceil(rateLimitWindowMs / 1000)
  },
  standardHeaders: true,
  legacyHeaders: false
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(compression());

// Logging middleware
const nodeEnv = process.env.NODE_ENV || 'development';
if (nodeEnv !== 'test') {
  app.use(morgan('combined', { 
    stream: { 
      write: message => logger.info(message.trim()) 
    } 
  }));
}

// Routes
app.use('/api/v1', routes);

// Health check endpoint
app.get('/health', (req, res) => {
  const healthData = {
    service: 'RBAC/ABAC Authorization Service',
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: nodeEnv,
    version: '1.0.0',
    checks: {
      database: 'connected',
      authorization: authorizationService.isHealthy() ? 'healthy' : 'unhealthy',
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
        unit: 'MB'
      }
    }
  };

  const statusCode = authorizationService.isHealthy() ? 200 : 503;
  res.status(statusCode).json(healthData);
});

// API documentation endpoint
app.get('/api/docs', (req, res) => {
  res.json({
    service: 'RBAC/ABAC Authorization Service API',
    version: '1.0.0',
    documentation: {
      endpoints: {
        'POST /api/v1/auth/check': 'Check single authorization',
        'POST /api/v1/auth/check-bulk': 'Check multiple authorizations',
        'GET /api/v1/auth/permissions/:userId': 'Get user permissions',
        'GET /api/v1/auth/stats': 'Get system statistics',
        'POST /api/v1/auth/cache/clear': 'Clear authorization cache',
        'GET /api/v1/rbac/roles': 'Get all roles',
        'POST /api/v1/rbac/roles': 'Add new role',
        'DELETE /api/v1/rbac/roles/:role': 'Remove role',
        'GET /api/v1/rbac/users/:userId/roles': 'Get user roles',
        'POST /api/v1/rbac/users/:userId/roles': 'Assign role to user',
        'DELETE /api/v1/rbac/users/:userId/roles/:role': 'Remove role from user',
        'GET /api/v1/rbac/catalog/permissions': 'List catalog permission definitions',
        'POST /api/v1/rbac/catalog/permissions': 'Create catalog permission(s)',
        'GET /api/v1/rbac/catalog/permissions/:id': 'Get catalog permission by id',
        'PATCH /api/v1/rbac/catalog/permissions/:id': 'Update catalog permission',
        'DELETE /api/v1/rbac/catalog/permissions/:id': 'Delete catalog permission',
        'GET /api/v1/rbac/catalog/roles/:roleId/permissions': 'List catalog permissions mapped to role id',
        'POST /api/v1/rbac/catalog/roles/:roleId/permissions': 'Add perm_ids to role',
        'PUT /api/v1/rbac/catalog/roles/:roleId/permissions': 'Replace all catalog perm mappings for role',
        'DELETE /api/v1/rbac/catalog/roles/:roleId/permissions/:permId': 'Remove one catalog perm from role',
        'GET /api/v1/rbac/catalog/external-users/:externalUserId/profile': 'Full profile: roles, products, catalog permissions, Casbin roles/policies',
        'POST /api/v1/rbac/catalog/external-users/:externalUserId/sync-roles': 'Sync IAM role names (tbiam-*) into catalog mappings (body: role_names)',
        'GET /api/v1/rbac/catalog/external-users/:externalUserId/roles': 'List roles mapped to external user id',
        'POST /api/v1/rbac/catalog/external-users/:externalUserId/roles': 'Map external user id to role_id',
        'DELETE /api/v1/rbac/catalog/external-users/:externalUserId/roles/:roleId': 'Remove external user to role mapping',
        'POST /api/v1/rbac/catalog/external-user-role-mappings': 'Create mapping (body: external_user_id or user_id, role_id)',
        'GET /api/v1/rbac/catalog/external-user-role-mappings': 'List mappings (query: external_user_id or user_id, role_id, limit, offset)',
        'GET /api/v1/rbac/catalog/external-user-role-mappings/:id': 'Get mapping by id',
        'PATCH /api/v1/rbac/catalog/external-user-role-mappings/role/:role_id': 'Change user role: path = current role_id; body user_id + role_id (new)',
        'DELETE /api/v1/rbac/catalog/external-user-role-mappings/:id': 'Delete mapping by id',
        'DELETE /api/v1/rbac/catalog/external-user-role-mappings?external_user_id=&role_id=': 'Delete mapping by external user + role',
        'GET /api/v1/rbac/roles/:role/permissions': 'Get role permissions',
        'POST /api/v1/rbac/permissions': 'Add permission',
        'DELETE /api/v1/rbac/permissions': 'Remove permission',
        'GET /api/v1/rbac/policies': 'Get all policies'
      },
      examples: {
        'Authorization Check': {
          method: 'POST',
          url: '/api/v1/auth/check',
          body: {
            subject: 'user123',
            object: '/api/v1/users',
            action: 'GET',
            type: 'rbac'
          }
        },
        'Assign Role': {
          method: 'POST',
          url: '/api/v1/rbac/users/123/roles',
          body: {
            role: 'admin'
          }
        }
      }
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    method: req.method,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
    availableEndpoints: '/api/docs'
  });
});

// Error handling middleware
app.use(errorConverter);
app.use(errorHandler);

// Initialize service and start server
async function startServer() {
  try {
    const port = parseInt(process.env.PORT, 10) || 8081;
    const nodeEnv = process.env.NODE_ENV || 'development';
    const dbHost = process.env.DB_HOST || 'localhost';
    const dbPort = parseInt(process.env.DB_PORT, 10) || 5432;
    
    logger.info('🚀 Starting RBAC/ABAC Authorization Service...');
    
    // Initialize database
    logger.info('📊 Initializing database connection...');
    await database.initialize();
    
    // Initialize authorization service
    logger.info('🔐 Initializing authorization service...');
    await authorizationService.initialize();
    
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
      logger.info(`🚀 Authorization Service running on ${protocol} at port ${port}`);
      logger.info(`📊 Environment: ${nodeEnv}`);
      logger.info(`🔒 Security: Helmet enabled`);
      logger.info(`⚡ Rate limiting: ${rateLimitMaxRequests} requests per ${rateLimitWindowMs}ms`);
      logger.info(`💾 Database: PostgreSQL at ${dbHost}:${dbPort}`);
      logger.info(`📝 Health check: ${protocol.toLowerCase()}://localhost:${port}/health`);
      logger.info(`📚 API docs: ${protocol.toLowerCase()}://localhost:${port}/api/docs`);
    });

    // Graceful shutdown
    const gracefulShutdown = (signal) => {
      logger.info(`${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        try {
          // Close database connections
          await database.close();
          logger.info('Database connections closed');
          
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
