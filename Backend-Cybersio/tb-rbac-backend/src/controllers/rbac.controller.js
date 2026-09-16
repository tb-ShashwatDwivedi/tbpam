const httpStatus = require('http-status');
const authorizationService = require('../services/AuthorizationService');
const database = require('../config/database');
const ApiResponse = require('../utils/ApiResponse');
const catchAsync = require('../utils/catchAsync');
const logger = require('../utils/logger');

// --- Catalog permissions (Postgres `permissions` table) ---

const createCatalogPermissions = catchAsync(async (req, res) => {
  const { permission_name, permission_names, description = null } = req.body;
  const names = permission_names ?? permission_name;
  if (names === undefined || names === null) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'permission_name or permission_names is required', false)
    );
  }
  const list = Array.isArray(names) ? names : [names];
  const created = await authorizationService.createCatalogPermissions(list, description);
  res.status(httpStatus.CREATED).json(
    new ApiResponse(httpStatus.CREATED, { permissions: created, count: created.length }, 'Catalog permissions created')
  );
});

const listCatalogPermissions = catchAsync(async (req, res) => {
  const { search, limit, offset } = req.query;
  const rows = await authorizationService.listCatalogPermissions({ search, limit, offset });
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { permissions: rows, count: rows.length }, 'Catalog permissions retrieved')
  );
});

const getCatalogPermission = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = await authorizationService.getCatalogPermissionById(id);
  if (!row) {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Permission not found', false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, { permission: row }, 'Permission retrieved'));
});

const updateCatalogPermission = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { permission_name, description } = req.body;
  const updates = {};
  if (permission_name !== undefined) updates.permission_name = permission_name;
  if (description !== undefined) updates.description = description;
  try {
    const row = await authorizationService.updateCatalogPermission(id, updates);
    if (!row) {
      return res.status(httpStatus.NOT_FOUND).json(
        new ApiResponse(httpStatus.NOT_FOUND, null, 'Permission not found', false)
      );
    }
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, { permission: row }, 'Permission updated'));
  } catch (e) {
    if (e.message === 'No valid fields to update') {
      return res.status(httpStatus.BAD_REQUEST).json(
        new ApiResponse(httpStatus.BAD_REQUEST, null, e.message, false)
      );
    }
    throw e;
  }
});

const deleteCatalogPermission = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = await authorizationService.deleteCatalogPermission(id);
  if (!row) {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Permission not found', false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, { permission: row }, 'Permission deleted'));
});

const listRoleCatalogPermissions = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const data = await authorizationService.listCatalogPermissionsForRole(roleId);
  if (!data) {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
  res.status(httpStatus.OK).json(
    new ApiResponse(
      httpStatus.OK,
      { role: data.role, permissions: data.permissions, count: data.permissions.length },
      'Role catalog permissions retrieved'
    )
  );
});

const addRoleCatalogPermissions = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const { perm_ids: permIdsBody, permIds: permIdsCamel } = req.body;
  const permIds = permIdsBody ?? permIdsCamel;
  const result = await authorizationService.addCatalogPermissionsToRole(roleId, permIds);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'Mappings added'));
});

const removeRoleCatalogPermission = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const permId = parseInt(req.params.permId, 10);
  const result = await authorizationService.removeCatalogPermissionFromRole(roleId, permId);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'Mapping removed'));
});

const replaceRoleCatalogPermissions = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const { perm_ids: permIdsBody, permIds: permIdsCamel } = req.body;
  const permIds = permIdsBody ?? permIdsCamel ?? [];
  const result = await authorizationService.replaceCatalogPermissionsForRole(roleId, permIds);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
  if (!result.ok && result.error === 'PERMISSION_NOT_FOUND') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, `Unknown permission id: ${result.permId}`, false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'Role catalog permissions replaced'));
});

const listExternalUserRoles = catchAsync(async (req, res) => {
  const { externalUserId } = req.params;
  const rows = await authorizationService.listExternalUserRoles(externalUserId);
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { externalUserId, roles: rows, count: rows.length }, 'External user roles retrieved')
  );
});

const getExternalUserProfile = catchAsync(async (req, res) => {
  const { externalUserId } = req.params;
  const profile = await authorizationService.getExternalUserProfile(externalUserId);
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, profile, 'External user profile retrieved')
  );
});

const syncExternalUserCatalogRoles = catchAsync(async (req, res) => {
  const { externalUserId } = req.params;
  const roleNames =
    req.body.role_names ?? req.body.roleNames ?? req.body.roles ?? req.body.iam_roles ?? [];
  const result = await authorizationService.syncExternalUserCatalogRoles(externalUserId, roleNames);
  if (!result.ok && result.error === 'EXTERNAL_USER_ID_REQUIRED') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'external_user_id is required', false)
    );
  }
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, result, 'External user catalog roles synced')
  );
});

const getSsoUserProfile = catchAsync(async (req, res) => {
  const { ssoUserId } = req.params;
  const realm = req.query.realm;
  const profile = await authorizationService.getSsoUserProfile(ssoUserId, realm);
  if (profile?.error === 'SSO_USER_ID_AND_REALM_REQUIRED') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'sso_user_id and realm are required', false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, profile, 'SSO user profile retrieved'));
});

const syncSsoUserCatalogRoles = catchAsync(async (req, res) => {
  const result = await authorizationService.syncSsoUserCatalogRoles({
    sso_user_id: req.body.sso_user_id ?? req.body.ssoUserId,
    realm: req.body.realm,
    keycloak_id: req.body.keycloak_id ?? req.body.keycloakId,
    username: req.body.username ?? req.body.user_name,
    role_names: req.body.role_names ?? req.body.roleNames ?? req.body.roles ?? []
  });
  if (!result.ok && result.error === 'SSO_USER_ID_AND_REALM_REQUIRED') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'sso_user_id and realm are required', false)
    );
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'SSO user catalog roles synced'));
});

const listSsoUserRoleMappings = catchAsync(async (req, res) => {
  const rows = await database.listSsoUserRoleMappings({
    sso_user_id: req.query.sso_user_id ?? req.query.ssoUserId,
    realm: req.query.realm,
    limit: req.query.limit,
    offset: req.query.offset
  });
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { mappings: rows, count: rows.length }, 'SSO user role mappings retrieved')
  );
});

const assignExternalUserRole = catchAsync(async (req, res) => {
  const { externalUserId } = req.params;
  const roleIdRaw =
    req.body.role_id ??
    req.body.roleId ??
    req.body.role_name ??
    req.body.roleName;
  const roleId = await authorizationService.resolveCatalogRoleId(roleIdRaw);
  if (roleId === null) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'role_id or role_name is invalid', false)
    );
  }
  const result = await authorizationService.assignExternalUserRole(externalUserId, roleId);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
  res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, result, 'External user role assigned'));
});

const removeExternalUserRole = catchAsync(async (req, res) => {
  const { externalUserId, roleId } = req.params;
  const rid = parseInt(roleId, 10);
  const result = await authorizationService.removeExternalUserRole(externalUserId, rid);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'External user role removed'));
});

// CRUD: external_user_role_mappings (id | external_user_id | role_id | created_at)
const createExternalUserRoleMapping = catchAsync(async (req, res) => {
  const externalUserId =
    req.body.external_user_id ??
    req.body.user_id ??
    req.body.externalUserId ??
    req.body.userId;
  const roleIdRaw =
    req.body.role_id ??
    req.body.roleId ??
    req.body.role_name ??
    req.body.roleName;
  if (externalUserId === undefined || externalUserId === null || String(externalUserId).trim() === '') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'external_user_id or user_id is required', false)
    );
  }
  const roleId = await authorizationService.resolveCatalogRoleId(roleIdRaw);
  if (roleId === null) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'role_id or role_name is invalid', false)
    );
  }
  const result = await authorizationService.createExternalUserRoleMappingRecord(
    String(externalUserId).trim(),
    roleId
  );
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  if (!result.ok && result.code === 'DUPLICATE') {
    return res.status(httpStatus.CONFLICT).json(new ApiResponse(httpStatus.CONFLICT, null, result.error, false));
  }
  if (!result.ok && result.code === 'FK_VIOLATION') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, result.error, false));
  }
  res.status(httpStatus.CREATED).json(
    new ApiResponse(httpStatus.CREATED, { mapping: result.mapping }, 'External user role mapping created')
  );
});

const listExternalUserRoleMappings = catchAsync(async (req, res) => {
  const { external_user_id, user_id, role_id, limit, offset } = req.query;
  const externalUserId = external_user_id ?? user_id;
  const result = await authorizationService.listExternalUserRoleMappingRecords({
    external_user_id: externalUserId,
    role_id,
    limit,
    offset
  });
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { mappings: result.mappings, count: result.count }, 'Mappings retrieved')
  );
});

const getExternalUserRoleMapping = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await authorizationService.getExternalUserRoleMappingRecord(id);
  if (!result.ok) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found', false));
  }
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { mapping: result.mapping }, 'Mapping retrieved')
  );
});

const updateExternalUserRoleMapping = catchAsync(async (req, res) => {
  console.log("req.params.role_id" , req.params.role_id)
  if (req.params.role_id === 'admin' || req.params.role_id === 'user') {
    console.log("inside admin or user")
    const result = await authorizationService.createExternalUserRoleMappingRecord(
      String(req.body.user_id).trim(),
      req.body.role_id )
   console.log("result" , result)
      return res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, { mapping: result.mapping }, 'External user role mapping created'));
  }
  const currentRoleId = parseInt(req.params.role_id, 10);
  const result = await authorizationService.updateExternalUserRoleMappingByPathRole(currentRoleId, req.body);
  if (!result.ok && result.error === 'NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found for this user_id and role_id', false));
  }
  if (!result.ok && (result.error === 'USER_ID_REQUIRED' || result.error === 'NEW_ROLE_REQUIRED')) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, result.message || result.error, false)
    );
  }
  if (!result.ok && result.error === 'INVALID_PATH_ROLE') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'role_id path param must be an integer', false)
    );
  }
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'New role not found', false));
  }
  if (!result.ok && result.code === 'DUPLICATE') {
    return res.status(httpStatus.CONFLICT).json(new ApiResponse(httpStatus.CONFLICT, null, result.error, false));
  }
  if (!result.ok && result.code === 'FK_VIOLATION') {  
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, result.error, false));
  }
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { mapping: result.mapping }, 'Mapping updated')
  );
});

const deleteExternalUserRoleMappingById = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await authorizationService.deleteExternalUserRoleMappingRecord(id);
  if (!result.ok) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found', false));
  }
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { deleted: result.deleted }, 'Mapping deleted')
  );
});

const deleteExternalUserRoleMappingByPair = catchAsync(async (req, res) => {
  const externalUserId = req.query.external_user_id ?? req.query.user_id;
  const roleId = parseInt(req.query.role_id ?? req.query.roleId, 10);
  if (externalUserId === undefined || externalUserId === null || String(externalUserId).trim() === '') {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Query external_user_id (or user_id) and role_id are required', false)
    );
  }
  if (Number.isNaN(roleId)) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Query role_id is required', false)
    );
  }
  const result = await authorizationService.deleteExternalUserRoleMappingByPair(
    String(externalUserId).trim(),
    roleId
  );
  if (!result.ok) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found', false));
  }
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { deleted: result.deleted }, 'Mapping deleted')
  );
});

// Role Management
const addRole = catchAsync(async (req, res) => {
  const {
    role,
    inheritedRole,
    product,
    status = 'active',
    description,
    permission_ids: permissionIdsSnake,
    perm_ids: permIdsSnake,
    permissionIds: permissionIdsCamel,
    permIds: permIdsCamel
  } = req.body;

  const rawPermField =
    permissionIdsSnake ?? permIdsSnake ?? permissionIdsCamel ?? permIdsCamel;
  if (rawPermField !== undefined && rawPermField !== null && !Array.isArray(rawPermField)) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'permission_ids must be an array of integers', false)
    );
  }
  const catalogPermissionIds =
    rawPermField === undefined || rawPermField === null
      ? undefined
      : authorizationService.normalizeCatalogPermissionIds(rawPermField);

  // Convert product to array if it's a string
  let productArray = product;
  if (typeof product === 'string') {
    productArray = [product];
  } else if (Array.isArray(product)) {
    productArray = product;
  } else if (product === null || product === undefined) {
    productArray = null;
  }

  logger.info(`Adding role: ${role}${inheritedRole ? ` (inherits from ${inheritedRole})` : ''}${productArray ? ` (products: ${JSON.stringify(productArray)})` : ''} (status: ${status})`);

  const result = await authorizationService.addRole(
    role,
    inheritedRole,
    productArray,
    status,
    description,
    catalogPermissionIds
  );

  if (result.success) {
    const roleData = await authorizationService.getRole(role);
    res.status(httpStatus.CREATED).json(
      new ApiResponse(
        httpStatus.CREATED,
        { role: roleData, inheritedRole, product: productArray, status, description },
        'Role added successfully'
      )
    );
  } else {
    const statusCode =
      result.code === 'ROLE_EXISTS'
        ? httpStatus.CONFLICT
        : result.code === 'PERMISSION_NOT_FOUND'
          ? httpStatus.BAD_REQUEST
          : httpStatus.BAD_REQUEST;
    res.status(statusCode).json(new ApiResponse(statusCode, null, result.error, false));
  }
});

const removeRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  logger.info(`Removing role: ${role}`);

  const success = await authorizationService.removeRole(role);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role }, 'Role removed successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove role', false)
    );
  }
});

const getAllRoles = catchAsync(async (req, res) => {
  const { product, status } = req.query;
  const filters = {};
  
  if (product) {
    // Handle both comma-separated string and array
    if (typeof product === 'string') {
      filters.product = product.includes(',') ? product.split(',').map(p => p.trim()) : [product];
    } else if (Array.isArray(product)) {
      filters.product = product;
    }
  }
  if (status) filters.status = status;
  
  const roles = await authorizationService.getAllRoles(filters);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { roles, count: roles.length, filters }, 'Roles retrieved successfully')
  );
});
const dropdownRoles = catchAsync(async (req, res) => {
  const { product, status } = req.query;
  const filters = {};
  
  if (product) {
    // Handle both comma-separated string and array
    if (typeof product === 'string') {
      filters.product = product.includes(',') ? product.split(',').map(p => p.trim()) : [product];
    } else if (Array.isArray(product)) {
      filters.product = product;
    }
  }
  if (status) filters.status = status;
  
  const roles = await authorizationService.dropdownRoles(filters);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { roles, count: roles.length, filters }, 'Roles retrieved successfully')
  );
});

const getRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  const roleData = await authorizationService.getRole(role);
  
  if (roleData) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role: roleData }, 'Role retrieved successfully')
    );
  } else {
    res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
});

const updateRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  const {
    product,
    status,
    description,
    inheritedRole,
    permission_ids: permissionIdsSnake,
    perm_ids: permIdsSnake,
    permissionIds: permissionIdsCamel,
    permIds: permIdsCamel
  } = req.body;

  const rawPermField =
    permissionIdsSnake ?? permIdsSnake ?? permissionIdsCamel ?? permIdsCamel;
  if (rawPermField !== undefined && rawPermField !== null && !Array.isArray(rawPermField)) {
    return res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'permission_ids must be an array of integers', false)
    );
  }
  const catalogPermissionIds =
    rawPermField === undefined || rawPermField === null
      ? undefined
      : authorizationService.normalizeCatalogPermissionIds(rawPermField);

  // Convert product to array if it's a string
  let productArray = product;
  if (typeof product === 'string') {
    productArray = [product];
  } else if (Array.isArray(product)) {
    productArray = product;
  } else if (product === null || product === undefined) {
    productArray = product; // Keep as is for null/undefined
  }

  logger.info(`Updating role: ${role} with products: ${JSON.stringify(productArray)}, status: ${status}, inheritedRole: ${inheritedRole}`);

  const updates = {};
  if (product !== undefined) updates.product = productArray;
  if (status !== undefined) updates.status = status;
  if (description !== undefined) updates.description = description;
  if (inheritedRole !== undefined) updates.inheritedRole = inheritedRole;
  if (catalogPermissionIds !== undefined) updates.permission_ids = catalogPermissionIds;

  const success = await authorizationService.updateRole(role, updates);

  if (success) {
    const roleData = await authorizationService.getRole(role);
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role: roleData, updates: req.body }, 'Role updated successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to update role', false)
    );
  }
});

const activateRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  logger.info(`Activating role: ${role}`);
  
  const success = await authorizationService.activateRole(role);
  
  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role, status: 'active' }, 'Role activated successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to activate role', false)
    );
  }
});

const deactivateRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  logger.info(`Deactivating role: ${role}`);
  
  const success = await authorizationService.deactivateRole(role);
  
  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role, status: 'inactive' }, 'Role deactivated successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to deactivate role', false)
    );
  }
});

// User Role Assignment
const assignUserRole = catchAsync(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  
  logger.info(`Assigning role ${role} to user ${userId}`);

  const success = await authorizationService.assignUserRole(userId, role);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { userId, role }, 'Role assigned to user successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to assign role to user', false)
    );
  }
});

const removeUserRole = catchAsync(async (req, res) => {
  const { userId, role } = req.params;
  
  logger.info(`Removing role ${role} from user ${userId}`);

  const success = await authorizationService.removeUserRole(userId, role);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { userId, role }, 'Role removed from user successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove role from user', false)
    );
  }
});

const getUserRoles = catchAsync(async (req, res) => {
  const { userId } = req.params;
  
  const roles = await authorizationService.getUserRoles(userId);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { userId, roles, count: roles.length }, 'User roles retrieved successfully')
  );
});

// Permission Management
const addPermission = catchAsync(async (req, res) => {
  const { subject, object, action, effect = 'allow' } = req.body;
  
  logger.info(`Adding permission: ${subject} -> ${object} -> ${action} (${effect})`);

  const success = await authorizationService.addPermission(subject, object, action, effect);

  if (success) {
    res.status(httpStatus.CREATED).json(
      new ApiResponse(httpStatus.CREATED, { subject, object, action, effect }, 'Permission added successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to add permission', false)
    );
  }
});

const removePermission = catchAsync(async (req, res) => {
  const { subject, object, action } = req.body;
  
  logger.info(`Removing permission: ${subject} -> ${object} -> ${action}`);

  const success = await authorizationService.removePermission(subject, object, action);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { subject, object, action }, 'Permission removed successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove permission', false)
    );
  }
});

const getRolePermissions = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  const permissions = await authorizationService.getPermissionsForRole(role);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { role, permissions, count: permissions.length }, 'Role permissions retrieved successfully')
  );
});

const getAllPolicies = catchAsync(async (req, res) => {
  const policies = await authorizationService.getAllPolicies();
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, policies, 'All policies retrieved successfully')
  );
});

module.exports = {
  createCatalogPermissions,
  listCatalogPermissions,
  getCatalogPermission,
  updateCatalogPermission,
  deleteCatalogPermission,
  listRoleCatalogPermissions,
  addRoleCatalogPermissions,
  removeRoleCatalogPermission,
  replaceRoleCatalogPermissions,
  listExternalUserRoles,
  getExternalUserProfile,
  syncExternalUserCatalogRoles,
  getSsoUserProfile,
  syncSsoUserCatalogRoles,
  listSsoUserRoleMappings,
  assignExternalUserRole,
  removeExternalUserRole,
  createExternalUserRoleMapping,
  listExternalUserRoleMappings,
  getExternalUserRoleMapping,
  updateExternalUserRoleMapping,
  deleteExternalUserRoleMappingById,
  deleteExternalUserRoleMappingByPair,
  addRole,
  removeRole,
  getAllRoles,
  dropdownRoles,
  getRole,
  updateRole,
  activateRole,
  deactivateRole,
  assignUserRole,
  removeUserRole,
  getUserRoles,
  addPermission,
  removePermission,
  getRolePermissions,
  getAllPolicies
};
