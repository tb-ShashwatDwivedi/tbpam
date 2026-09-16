const { createProxyMiddleware } = require('http-proxy-middleware');
const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');
const { getServiceUrl, isServiceHealthy } = require('../services/ServiceDiscovery');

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
        logLevel: 'silent',
        // Handle self-signed certificates for HTTPS services
        ...(serviceUrl.startsWith('https://') && {
          agent: require('https').globalAgent,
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
        axiosConfig.httpsAgent = new (require('https').Agent)({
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
  const { getServiceStats } = require('../services/ServiceDiscovery');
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