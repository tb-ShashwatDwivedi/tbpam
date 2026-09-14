const httpStatus = require('http-status');
const logger = require('../utils/logger');
const config = require('../config/config');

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
