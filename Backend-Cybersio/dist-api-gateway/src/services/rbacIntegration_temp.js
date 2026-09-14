const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');
const { getServiceUrl, isServiceHealthy } = require('./ServiceDiscovery');

/**
 * Get RBAC service URL
 */
const getRbacServiceUrl = async () => {
  try {
    const isHealthy = await isServiceHealthy('rbac');
    if (!isHealthy) {
      throw new Error('RBAC service is not healthy');
    }
    return getServiceUrl('rbac');
  } catch (error) {
    logger.warn('Service discovery failed, using fallback URL', { error: error.message });
    // Fallback to direct URL from environment variable
    return process.env.RBAC_SERVICE_URL || 'https://localhost:8081';
  }
};

/**
 * Check user permissions using RBAC service
 */
const checkUserPermission = async (userId, resource, action) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    console.log('user id', userId);
    console.log('resource', resource);
    console.log('action', action);
    const response = await axios.post(`${rbacUrl}/api/v1/auth/check`, {
      subject: userId,
      object: resource,
      action: action
    }, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });
    console.log('response of rbac check', response.data);

    // Handle nested response structure from RBAC service
    const authorized = response.data.data ? response.data.data.authorized : response.data.authorized;
    
    logger.debug('Permission check completed', {
      userId,
      resource,
      action,
      authorized: authorized
    });

    return {
      authorized: authorized,
      subject: response.data.data ? response.data.data.subject : response.data.subject,
      object: response.data.data ? response.data.data.object : response.data.object,
      action: response.data.data ? response.data.data.action : response.data.action
    };
  } catch (error) {
    logger.error('Failed to check user permission', {
      error: error.message,
      userId,
      resource,
      action
    });
    throw error;
  }
};

/**
 * Check authorization (alias for checkUserPermission)
 */
const checkAuthorization = async (subject, object, action, type = 'rbac', environment = {}) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/auth/check`, {
      subject,
      object,
      action,
      type,
      environment
    }, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const authorized = response.data.data ? response.data.data.authorized : response.data.authorized;
    
    logger.debug('Authorization check completed', {
      subject,
      object,
      action,
      type,
      authorized: authorized
    });

    return {
      authorized: authorized,
      subject: response.data.data ? response.data.data.subject : response.data.subject,
      object: response.data.data ? response.data.data.object : response.data.object,
      action: response.data.data ? response.data.data.action : response.data.action,
      type,
      environment
    };
  } catch (error) {
    logger.error('Failed to check authorization', {
      error: error.message,
      subject,
      object,
      action,
      type
    });
    throw error;
  }
};

/**
 * Check multiple permissions at once
 */
const checkBulkPermissions = async (permissions) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/auth/check-bulk`, {
      requests: permissions
    }, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const results = response.data.data ? response.data.data.results : response.data.results;
    
    logger.debug('Bulk permission check completed', {
      requestCount: permissions.length,
      resultsCount: results?.length || 0
    });

    return {
      results: results || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to check bulk permissions', {
      error: error.message,
      requestCount: permissions.length
    });
    throw error;
  }
};

/**
 * Check bulk authorization (alias for checkBulkPermissions)
 */
const checkBulkAuthorization = async (requests) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/auth/check-bulk`, {
      requests
    }, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const results = response.data.data ? response.data.data.results : response.data.results;
    
    logger.debug('Bulk authorization check completed', {
      requestCount: requests.length,
      resultsCount: results?.length || 0
    });

    return {
      results: results || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to check bulk authorization', {
      error: error.message,
      requestCount: requests.length
    });
    throw error;
  }
};

/**
 * Get user permissions
 */
const getUserPermissions = async (userId) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/auth/permissions/${userId}`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const permissions = response.data.data ? response.data.data.permissions : response.data.permissions;
    
    logger.debug('User permissions retrieved', {
      userId,
      permissionCount: permissions?.length || 0
    });

    return {
      permissions: permissions || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get user permissions', {
      error: error.message,
      userId
    });
    throw error;
  }
};

/**
 * Get all roles from RBAC service
 */
const getAllRoles = async () => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/rbac/roles`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const roles = response.data.data ? response.data.data.roles : response.data.roles;
    
    logger.debug('All roles retrieved from RBAC service', {
      roleCount: roles?.length || 0
    });

    return {
      roles: roles || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get all roles from RBAC service', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Create a new role
 */
const createRole = async (roleData) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/rbac/roles`, roleData, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const role = response.data.data ? response.data.data.role : response.data.role;
    
    logger.info('Role created successfully', {
      roleName: roleData.name,
      roleId: role?.id
    });

    return {
      role: role,
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to create role', {
      error: error.message,
      roleName: roleData.name
    });
    throw error;
  }
};

/**
 * Add a new role (alias for createRole)
 */
const addRole = async (role, inheritedRole = null, product = null, status = 'active', description = null) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const roleData = {
      role,
      inheritedRole,
      product,
      status,
      description
    };
    
    const response = await axios.post(`${rbacUrl}/api/v1/rbac/roles`, roleData, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const createdRole = response.data.data ? response.data.data.role : response.data.role;
    
    logger.info('Role added successfully', {
      roleName: role,
      inheritedRole,
      product,
      status
    });

    return {
      role: createdRole,
      success: response.data.success || true,
      message: response.data.message || 'Role added successfully'
    };
  } catch (error) {
    logger.error('Failed to add role', {
      error: error.message,
      roleName: role,
      inheritedRole
    });
    throw error;
  }
};

/**
 * Delete a role
 */
const deleteRole = async (roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.delete(`${rbacUrl}/api/v1/rbac/roles/${roleName}`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Role deleted successfully', {
      roleName
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Role deleted successfully'
    };
  } catch (error) {
    logger.error('Failed to delete role', {
      error: error.message,
      roleName
    });
    throw error;
  }
};

/**
 * Remove a role (alias for deleteRole)
 */
const removeRole = async (roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.delete(`${rbacUrl}/api/v1/rbac/roles/${roleName}`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Role removed successfully', {
      roleName
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Role removed successfully'
    };
  } catch (error) {
    logger.error('Failed to remove role', {
      error: error.message,
      roleName
    });
    throw error;
  }
};

/**
 * Assign role to user
 */
const assignUserRole = async (userId, roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/rbac/users/${userId}/roles`, {
      role: roleName
    }, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Role assigned to user successfully', {
      userId,
      roleName
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Role assigned successfully'
    };
  } catch (error) {
    logger.error('Failed to assign role to user', {
      error: error.message,
      userId,
      roleName
    });
    throw error;
  }
};

/**
 * Remove role from user
 */
const removeUserRole = async (userId, roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.delete(`${rbacUrl}/api/v1/rbac/users/${userId}/roles/${roleName}`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Role removed from user successfully', {
      userId,
      roleName
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Role removed successfully'
    };
  } catch (error) {
    logger.error('Failed to remove role from user', {
      error: error.message,
      userId,
      roleName
    });
    throw error;
  }
};

/**
 * Get user roles
 */
const getUserRoles = async (userId) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/rbac/users/${userId}/roles`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const roles = response.data.data ? response.data.data.roles : response.data.roles;
    
    logger.debug('User roles retrieved', {
      userId,
      roleCount: roles?.length || 0
    });

    return {
      roles: roles || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get user roles', {
      error: error.message,
      userId
    });
    throw error;
  }
};

/**
 * Get specific role details
 */
const getRole = async (roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/rbac/roles/${roleName}`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const role = response.data.data ? response.data.data.role : response.data.role;
    
    logger.debug('Role details retrieved', {
      roleName,
      role: role?.name
    });

    return {
      role: role,
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get role details', {
      error: error.message,
      roleName
    });
    throw error;
  }
};

/**
 * Update role
 */
const updateRole = async (roleName, roleData) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.put(`${rbacUrl}/api/v1/rbac/roles/${roleName}`, roleData, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const role = response.data.data ? response.data.data.role : response.data.role;
    
    logger.info('Role updated successfully', {
      roleName,
      updates: roleData
    });

    return {
      role: role,
      success: response.data.success || true,
      message: response.data.message || 'Role updated successfully'
    };
  } catch (error) {
    logger.error('Failed to update role', {
      error: error.message,
      roleName,
      updates: roleData
    });
    throw error;
  }
};

/**
 * Activate role
 */
const activateRole = async (roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.patch(`${rbacUrl}/api/v1/rbac/roles/${roleName}/activate`, {}, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Role activated successfully', {
      roleName
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Role activated successfully'
    };
  } catch (error) {
    logger.error('Failed to activate role', {
      error: error.message,
      roleName
    });
    throw error;
  }
};

/**
 * Deactivate role
 */
const deactivateRole = async (roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.patch(`${rbacUrl}/api/v1/rbac/roles/${roleName}/deactivate`, {}, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Role deactivated successfully', {
      roleName
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Role deactivated successfully'
    };
  } catch (error) {
    logger.error('Failed to deactivate role', {
      error: error.message,
      roleName
    });
    throw error;
  }
};

/**
 * Get role permissions
 */
const getRolePermissions = async (roleName) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/rbac/roles/${roleName}/permissions`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const permissions = response.data.data ? response.data.data.permissions : response.data.permissions;
    
    logger.debug('Role permissions retrieved', {
      roleName,
      permissionCount: permissions?.length || 0
    });

    return {
      permissions: permissions || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get role permissions', {
      error: error.message,
      roleName
    });
    throw error;
  }
};

/**
 * Get all policies
 */
const getAllPolicies = async () => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/rbac/policies`, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const policies = response.data.data ? response.data.data.policies : response.data.policies;
    
    logger.debug('All policies retrieved', {
      policyCount: policies?.rbac?.policies?.length || 0
    });

    return {
      policies: policies || { rbac: { policies: [], grouping: [] }, abac: { policies: [] } },
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get all policies', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Add permission
 */
const addPermission = async (subject, object, action, effect = 'allow') => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/rbac/permissions`, {
      subject,
      object,
      action,
      effect
    }, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Permission added successfully', {
      subject,
      object,
      action,
      effect
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Permission added successfully'
    };
  } catch (error) {
    logger.error('Failed to add permission', {
      error: error.message,
      subject,
      object,
      action,
      effect
    });
    throw error;
  }
};

/**
 * Remove permission
 */
const removePermission = async (subject, object, action) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.delete(`${rbacUrl}/api/v1/rbac/permissions`, {
      data: {
        subject,
        object,
        action
      },
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Permission removed successfully', {
      subject,
      object,
      action
    });

    return {
      success: response.data.success || true,
      message: response.data.message || 'Permission removed successfully'
    };
  } catch (error) {
    logger.error('Failed to remove permission', {
      error: error.message,
      subject,
      object,
      action
    });
    throw error;
  }
};

/**
 * Get system statistics
 */
const getSystemStats = async () => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.get(`${rbacUrl}/api/v1/auth/stats`, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const stats = response.data.data ? response.data.data.stats : response.data.stats;
    
    logger.debug('System statistics retrieved');

    return {
      stats: stats || {},
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get system statistics', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Clear cache
 */
const clearCache = async () => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const response = await axios.post(`${rbacUrl}/api/v1/auth/cache/clear`, {}, {
      timeout: 5000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Cache cleared successfully');

    return {
      success: response.data.success || true,
      message: response.data.message || 'Cache cleared successfully'
    };
  } catch (error) {
    logger.error('Failed to clear cache', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Get audit logs
 */
const getAuditLogs = async (options = {}) => {
  try {
    const rbacUrl = await getRbacServiceUrl();
    
    const queryParams = new URLSearchParams();
    if (options.limit) queryParams.append('limit', options.limit);
    if (options.offset) queryParams.append('offset', options.offset);
    if (options.subject) queryParams.append('subject', options.subject);
    if (options.action) queryParams.append('action', options.action);
    if (options.startDate) queryParams.append('startDate', options.startDate);
    if (options.endDate) queryParams.append('endDate', options.endDate);

    const url = `${rbacUrl}/api/v1/auth/audit-logs${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
    
    const response = await axios.get(url, {
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    // Handle nested response structure from RBAC service
    const logs = response.data.data ? response.data.data.logs : response.data.logs;
    
    logger.debug('Audit logs retrieved', {
      logCount: logs?.length || 0,
      options
    });

    return {
      logs: logs || [],
      success: response.data.success || true
    };
  } catch (error) {
    logger.error('Failed to get audit logs', {
      error: error.message,
      options
    });
    throw error;
  }
};

module.exports = {
  getRbacServiceUrl,
  checkUserPermission,
  checkAuthorization,
  checkBulkPermissions,
  checkBulkAuthorization,
  getUserPermissions,
  getAllRoles,
  createRole,
  addRole,
  deleteRole,
  removeRole,
  assignUserRole,
  removeUserRole,
  getUserRoles,
  getRole,
  updateRole,
  activateRole,
  deactivateRole,
  getRolePermissions,
  getAllPolicies,
  addPermission,
  removePermission,
  getSystemStats,
  clearCache,
  getAuditLogs
};