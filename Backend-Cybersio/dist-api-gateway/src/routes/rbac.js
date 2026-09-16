const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const rbacIntegration = require('../services/rbacIntegration');
const logger = require('../utils/logger');

const router = express.Router();

// Add JSON parsing middleware specifically for RBAC routes
router.use(express.json({ limit: '10mb' }));

// Apply validation middleware
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

/**
 * Authorization Endpoints
 */

// Single authorization check
router.post('/auth/check', [
  body('subject').notEmpty().withMessage('Subject is required'),
  body('object').notEmpty().withMessage('Object is required'),
  body('action').notEmpty().withMessage('Action is required'),
  body('type').optional().isIn(['rbac', 'abac']).withMessage('Type must be rbac or abac'),
  body('environment').optional().isObject().withMessage('Environment must be an object')
], validateRequest, asyncHandler(async (req, res) => {
  const { subject, object, action, type = 'rbac', environment = {} } = req.body;
  
  logger.debug('Authorization check requested', {
    subject,
    object,
    action,
    type,
    environment
  });

  const result = await rbacIntegration.checkAuthorization(
    subject,
    object,
    action,
    type,
    environment
  );

  res.json(result);
}));

// Bulk authorization check
router.post('/auth/check-bulk', [
  body('requests').isArray({ min: 1 }).withMessage('Requests array is required and must not be empty'),
  body('requests.*.subject').notEmpty().withMessage('Subject is required for each request'),
  body('requests.*.object').notEmpty().withMessage('Object is required for each request'),
  body('requests.*.action').notEmpty().withMessage('Action is required for each request'),
  body('requests.*.type').optional().isIn(['rbac', 'abac']).withMessage('Type must be rbac or abac'),
  body('requests.*.environment').optional().isObject().withMessage('Environment must be an object')
], validateRequest, asyncHandler(async (req, res) => {
  const { requests } = req.body;
  
  logger.debug('Bulk authorization check requested', {
    requestCount: requests.length
  });

  const result = await rbacIntegration.checkBulkAuthorization(requests);
  res.json(result);
}));

// Get user permissions
router.get('/auth/permissions/:userId', [
  param('userId').notEmpty().withMessage('User ID is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  
  logger.debug('User permissions requested', { userId });

  const result = await rbacIntegration.getUserPermissions(userId);
  res.json(result);
}));

// Get system statistics
router.get('/auth/stats', asyncHandler(async (req, res) => {
  logger.debug('System stats requested');

  const result = await rbacIntegration.getSystemStats();
  res.json(result);
}));

// Clear cache
router.post('/auth/cache/clear', asyncHandler(async (req, res) => {
  logger.debug('Cache clear requested');

  const result = await rbacIntegration.clearCache();
  res.json(result);
}));

// Get audit logs
router.get('/auth/audit-logs', [
  query('limit').optional().isInt({ min: 1, max: 1000 }).withMessage('Limit must be between 1 and 1000'),
  query('subject').optional().isString().withMessage('Subject must be a string')
], validateRequest, asyncHandler(async (req, res) => {
  const options = {
    limit: req.query.limit,
    subject: req.query.subject
  };

  logger.debug('Audit logs requested', options);

  const result = await rbacIntegration.getAuditLogs(options);
  res.json(result);
}));

/**
 * RBAC Management Endpoints
 */

// Role Management

// Get all roles
router.get('/rbac/roles', asyncHandler(async (req, res) => {
  logger.debug('All roles requested');

  const result = await rbacIntegration.getAllRoles();
  res.json(result);
}));

// Create role
router.post('/rbac/roles', [
  body('role').notEmpty().withMessage('Role is required'),
  // body('inheritedRole').optional().isString().withMessage('Inherited role must be a string'),
  // body('product').optional().isString().withMessage('Product must be a string'),
  body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
  body('description').optional().isString().withMessage('Description must be a string')
], validateRequest, asyncHandler(async (req, res) => {
  const { role, inheritedRole, product, status, description } = req.body;
  
  logger.debug('Role creation requested', {
    role,
    inheritedRole,
    product,
    status,
    description
  });

  const result = await rbacIntegration.addRole(role, inheritedRole, product, status, description);
  res.json(result);
}));

// Get specific role
router.get('/rbac/roles/:role', [
  param('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { role } = req.params;
  
  logger.debug('Role details requested', { role });

  const result = await rbacIntegration.getRole(role);
  res.json(result);
}));

// Update role
router.put('/rbac/roles/:role', [
  param('role').notEmpty().withMessage('Role is required'),
  // body('product').optional().isString().withMessage('Product must be a string'),
  body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
  body('description').optional().isString().withMessage('Description must be a string'),
  body('inheritedRole').optional().isString().withMessage('Inherited role must be a string')
], validateRequest, asyncHandler(async (req, res) => {
  const { role } = req.params;
  const updates = req.body;
  
  logger.debug('Role update requested', { role, updates });

  const result = await rbacIntegration.updateRole(role, updates);
  res.json(result);
}));

// Activate role
router.patch('/rbac/roles/:role/activate', [
  param('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { role } = req.params;
  
  logger.debug('Role activation requested', { role });

  const result = await rbacIntegration.activateRole(role);
  res.json(result);
}));

// Deactivate role
router.patch('/rbac/roles/:role/deactivate', [
  param('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { role } = req.params;
  
  logger.debug('Role deactivation requested', { role });

  const result = await rbacIntegration.deactivateRole(role);
  res.json(result);
}));

// Delete role
router.delete('/rbac/roles/:role', [
  param('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { role } = req.params;
  
  logger.debug('Role deletion requested', { role });

  const result = await rbacIntegration.removeRole(role);
  res.json(result);
}));

// User Role Assignment

// Assign role to user
router.post('/rbac/users/:userId/roles', [
  param('userId').notEmpty().withMessage('User ID is required'),
  body('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  
  logger.debug('User role assignment requested', { userId, role });

  const result = await rbacIntegration.assignUserRole(userId, role);
  res.json(result);
}));

// Get user roles
router.get('/rbac/users/:userId/roles', [
  param('userId').notEmpty().withMessage('User ID is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  
  logger.debug('User roles requested', { userId });

  const result = await rbacIntegration.getUserRoles(userId);
  res.json(result);
}));

// Remove role from user
router.delete('/rbac/users/:userId/roles/:role', [
  param('userId').notEmpty().withMessage('User ID is required'),
  param('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { userId, role } = req.params;
  
  logger.debug('User role removal requested', { userId, role });

  const result = await rbacIntegration.removeUserRole(userId, role);
  res.json(result);
}));

// Permission Management

// Add permission
router.post('/rbac/permissions', [
  body('subject').notEmpty().withMessage('Subject is required'),
  body('object').notEmpty().withMessage('Object is required'),
  body('action').notEmpty().withMessage('Action is required'),
  body('effect').optional().isIn(['allow', 'deny']).withMessage('Effect must be allow or deny')
], validateRequest, asyncHandler(async (req, res) => {
  const { subject, object, action, effect = 'allow' } = req.body;
  
  logger.debug('Permission addition requested', {
    subject,
    object,
    action,
    effect
  });

  const result = await rbacIntegration.addPermission(subject, object, action, effect);
  res.json(result);
}));

// Remove permission
router.delete('/rbac/permissions', [
  body('subject').notEmpty().withMessage('Subject is required'),
  body('object').notEmpty().withMessage('Object is required'),
  body('action').notEmpty().withMessage('Action is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { subject, object, action } = req.body;
  
  logger.debug('Permission removal requested', {
    subject,
    object,
    action
  });

  const result = await rbacIntegration.removePermission(subject, object, action);
  res.json(result);
}));

// Get role permissions
router.get('/rbac/roles/:role/permissions', [
  param('role').notEmpty().withMessage('Role is required')
], validateRequest, asyncHandler(async (req, res) => {
  const { role } = req.params;
  
  logger.debug('Role permissions requested', { role });

  const result = await rbacIntegration.getRolePermissions(role);
  res.json(result);
}));

// Get all policies
router.get('/rbac/policies', asyncHandler(async (req, res) => {
  logger.debug('All policies requested');

  const result = await rbacIntegration.getAllPolicies();
  res.json(result);
}));

// Get dropdown roles
router.get('/rbac/dropdown-roles', asyncHandler(async (req, res) => {
  logger.debug('Dropdown roles requested');

  const result = await rbacIntegration.getDropdownRoles();
  res.json(result);
}));

/**
 * System Endpoints
 */

// Health check
router.get('/health', asyncHandler(async (req, res) => {
  logger.debug('Health check requested');

  const result = await rbacIntegration.getHealthStatus();
  res.json(result);
}));

// API documentation
router.get('/api/docs', asyncHandler(async (req, res) => {
  logger.debug('API docs requested');

  const result = await rbacIntegration.getApiDocs();
  res.json(result);
}));

module.exports = router;
