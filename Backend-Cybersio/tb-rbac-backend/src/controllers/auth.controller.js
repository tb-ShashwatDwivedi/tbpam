const httpStatus = require('http-status');
const authorizationService = require('../services/AuthorizationService');
const ApiResponse = require('../utils/ApiResponse');
const catchAsync = require('../utils/catchAsync');
const logger = require('../utils/logger');

const checkAuthorization = catchAsync(async (req, res) => {
  const { subject, object, action, type = 'rbac', environment = {} } = req.body;

  logger.info(`Authorization check: ${type.toUpperCase()} - ${subject} -> ${object} -> ${action}`);

  let result;
  if (type === 'rbac') {
    result = await authorizationService.enforceRBAC(subject, object, action, environment);
  } else if (type === 'abac') {
    result = await authorizationService.enforceABAC(subject, object, action, environment);
  } else {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Invalid authorization type. Must be "rbac" or "abac"', false)
    );
  }

  const responseData = {
    authorized: result,
    subject,
    object,
    action,
    type,
    environment,
    timestamp: new Date().toISOString()
  };

  logger.info(`Authorization result: ${result ? 'ALLOWED' : 'DENIED'}`);

  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, responseData, `Authorization check completed - ${result ? 'Allowed' : 'Denied'}`)
  );
});

const checkBulkAuthorization = catchAsync(async (req, res) => {
  const { requests } = req.body;
  
  if (!Array.isArray(requests) || requests.length === 0) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Requests must be a non-empty array', false)
    );
  }

  logger.info(`Bulk authorization check: ${requests.length} requests`);

  const results = await authorizationService.checkBulkPermissions(requests);

  const summary = {
    total: results.length,
    authorized: results.filter(r => r.authorized).length,
    denied: results.filter(r => !r.authorized).length,
    results
  };

  logger.info(`Bulk authorization completed: ${summary.authorized}/${summary.total} authorized`);

  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, summary, 'Bulk authorization check completed')
  );
});

const getUserPermissions = catchAsync(async (req, res) => {
  const { userId } = req.params;
  
  logger.info(`Getting permissions for user: ${userId}`);

  const roles = await authorizationService.getUserRoles(userId);
  
  const permissions = await Promise.all(
    roles.map(role => authorizationService.getPermissionsForRole(role))
  );

  const flatPermissions = permissions.flat();

  const responseData = {
    userId,
    roles,
    permissions: flatPermissions,
    permissionCount: flatPermissions.length,
    timestamp: new Date().toISOString()
  };

  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, responseData, 'User permissions retrieved successfully')
  );
});

const getSystemStats = catchAsync(async (req, res) => {
  const cacheStats = authorizationService.getCacheStats();
  const allPolicies = await authorizationService.getAllPolicies();
  const allRoles = await authorizationService.getAllRoles();
  const dbStats = await authorizationService.getDatabaseStats();

  const stats = {
    service: {
      healthy: authorizationService.isHealthy(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      timestamp: new Date().toISOString()
    },
    cache: cacheStats,
    database: dbStats,
    policies: {
      rbac: {
        roles: allRoles.length,
        policies: allPolicies.rbac.policies.length,
        groupings: allPolicies.rbac.grouping.length
      },
      abac: {
        policies: allPolicies.abac.policies.length
      }
    }
  };

  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, stats, 'System statistics retrieved successfully')
  );
});

const clearCache = catchAsync(async (req, res) => {
  authorizationService.clearCache();
  
  logger.info('Authorization cache cleared by admin request');

  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { cleared: true, timestamp: new Date().toISOString() }, 'Cache cleared successfully')
  );
});

const getAuditLogs = catchAsync(async (req, res) => {
  const { 
    limit = 100, 
    offset = 0, 
    subject, 
    action, 
    dateFrom, 
    dateTo 
  } = req.query;

  const filters = {};
  if (subject) filters.subject = subject;
  if (action) filters.action = action;
  if (dateFrom) filters.dateFrom = dateFrom;
  if (dateTo) filters.dateTo = dateTo;

  const logs = await authorizationService.getAuditLogs(
    parseInt(limit), 
    parseInt(offset), 
    filters
  );

  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, {
      logs,
      count: logs.length,
      limit: parseInt(limit),
      offset: parseInt(offset),
      filters
    }, 'Audit logs retrieved successfully')
  );
});

module.exports = {
  checkAuthorization,
  checkBulkAuthorization,
  getUserPermissions,
  getSystemStats,
  clearCache,
  getAuditLogs
};
