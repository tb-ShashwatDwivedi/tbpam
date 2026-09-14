const axios = require('axios');
const NodeCache = require('node-cache');
const config = require('../config/config');
const logger = require('../utils/logger');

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
      axiosConfig.httpsAgent = new (require('https').Agent)({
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