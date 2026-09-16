const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');
const { getServiceUrl, isServiceHealthy } = require('./ServiceDiscovery');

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
