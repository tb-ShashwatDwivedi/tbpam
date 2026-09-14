const jwt = require('jsonwebtoken');
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

// Load environment variables directly from .env
require('dotenv').config();

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new ApiError(httpStatus.UNAUTHORIZED, 'Access token required'));
  }

  const token = authHeader.substring(7); // Remove 'Bearer ' prefix

  try {
    const jwtSecret = process.env.JWT_SECRET || 'default-secret';
    const jwtAlgorithm = process.env.JWT_ALGORITHM || 'HS256';
    
    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: [jwtAlgorithm]
    });
    
    req.user = decoded;
    next();
  } catch (error) {
    logger.error('Token verification failed:', error);
    
    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Token expired'));
    } else if (error.name === 'JsonWebTokenError') {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Invalid token'));
    } else {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Token verification failed'));
    }
  }
};

// Optional auth middleware - doesn't fail if no token
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.substring(7);

  try {
    const jwtSecret = process.env.JWT_SECRET || 'default-secret';
    const jwtAlgorithm = process.env.JWT_ALGORITHM || 'HS256';
    
    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: [jwtAlgorithm]
    });
    req.user = decoded;
  } catch (error) {
    req.user = null;
  }
  
  next();
};

module.exports = {
  verifyToken,
  optionalAuth
};
