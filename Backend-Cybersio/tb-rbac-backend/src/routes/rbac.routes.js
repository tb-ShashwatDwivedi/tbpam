const express = require('express');
const { body, param, query } = require('express-validator');
const rbacController = require('../controllers/rbac.controller');
const validate = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Catalog: SQL-backed permission definitions, role↔perm mappings, external user↔role
router.post(
  '/catalog/permissions',
  optionalAuth,
  validate([
    body().custom((_, { req }) => {
      if (req.body.permission_name === undefined && req.body.permission_names === undefined) {
        throw new Error('permission_name or permission_names is required');
      }
      return true;
    }),
    body('permission_name').optional(),
    body('permission_names').optional().isArray(),
    body('description').optional().isString()
  ]),
  rbacController.createCatalogPermissions
);

router.get(
  '/catalog/permissions',
  optionalAuth,
  validate([
    query('search').optional().isString(),
    query('limit').optional().isInt({ min: 1, max: 500 }),
    query('offset').optional().isInt({ min: 0 })
  ]),
  rbacController.listCatalogPermissions
);

router.get(
  '/catalog/permissions/:id',
  optionalAuth,
  validate([param('id').isInt().withMessage('id must be an integer')]),
  rbacController.getCatalogPermission
);

router.patch(
  '/catalog/permissions/:id',
  optionalAuth,
  validate([
    param('id').isInt().withMessage('id must be an integer'),
    body('permission_name').optional().isString().isLength({ min: 1, max: 255 }),
    body('description').optional()
  ]),
  rbacController.updateCatalogPermission
);

router.delete(
  '/catalog/permissions/:id',
  optionalAuth,
  validate([param('id').isInt().withMessage('id must be an integer')]),
  rbacController.deleteCatalogPermission
);

router.get(
  '/catalog/roles/:roleId/permissions',
  optionalAuth,
  validate([param('roleId').isInt().withMessage('roleId must be an integer')]),
  rbacController.listRoleCatalogPermissions
);

router.post(
  '/catalog/roles/:roleId/permissions',
  optionalAuth,
  validate([
    param('roleId').isInt().withMessage('roleId must be an integer'),
    body().custom((_, { req }) => {
      const p = req.body.perm_ids ?? req.body.permIds;
      if (!Array.isArray(p)) throw new Error('perm_ids (array) is required');
      return true;
    }),
    body('perm_ids').optional().isArray(),
    body('permIds').optional().isArray()
  ]),
  rbacController.addRoleCatalogPermissions
);

router.put(
  '/catalog/roles/:roleId/permissions',
  optionalAuth,
  validate([
    param('roleId').isInt().withMessage('roleId must be an integer'),
    body('perm_ids').optional().isArray(),
    body('permIds').optional().isArray()
  ]),
  rbacController.replaceRoleCatalogPermissions
);

router.delete(
  '/catalog/roles/:roleId/permissions/:permId',
  optionalAuth,
  validate([
    param('roleId').isInt().withMessage('roleId must be an integer'),
    param('permId').isInt().withMessage('permId must be an integer')
  ]),
  rbacController.removeRoleCatalogPermission
);

// CRUD: external_user_role_mappings
router.delete(
  '/catalog/external-user-role-mappings',
  optionalAuth,
  validate([
    query('role_id').optional().isInt(),
    query('roleId').optional().isInt(),
    query().custom((_, { req }) => {
      const ext = req.query.external_user_id ?? req.query.user_id;
      const rid = req.query.role_id ?? req.query.roleId;
      if (ext === undefined || ext === null || String(ext).trim() === '') {
        throw new Error('external_user_id or user_id query param is required');
      }
      if (rid === undefined || rid === null || String(rid).trim() === '') {
        throw new Error('role_id query param is required');
      }
      return true;
    })
  ]),
  rbacController.deleteExternalUserRoleMappingByPair
);

router.post(
  '/catalog/external-user-role-mappings',
  optionalAuth,
  validate([
    body().custom((_, { req }) => {
      const ext =
        req.body.external_user_id ??
        req.body.user_id ??
        req.body.externalUserId ??
        req.body.userId;
      if (ext === undefined || ext === null || String(ext).trim() === '') {
        throw new Error('external_user_id or user_id is required');
      }
      const roleRef =
        req.body.role_id ??
        req.body.roleId ??
        req.body.role_name ??
        req.body.roleName;
      if (roleRef === undefined || roleRef === null || String(roleRef).trim() === '') {
        throw new Error('role_id or role_name is required');
      }
      return true;
    }),
    body('external_user_id').optional(),
    body('user_id').optional(),
    body('role_id').optional(),
    body('roleId').optional(),
    body('role_name').optional().isString(),
    body('roleName').optional().isString()
  ]),
  rbacController.createExternalUserRoleMapping
);

router.get(
  '/catalog/external-user-role-mappings',
  optionalAuth,
  validate([
    query('external_user_id').optional().isString(),
    query('user_id').optional().isString(),
    query('role_id').optional().isInt(),
    query('limit').optional().isInt({ min: 1, max: 500 }),
    query('offset').optional().isInt({ min: 0 })
  ]),
  rbacController.listExternalUserRoleMappings
);

router.patch(
  '/catalog/external-user-role-mappings/role/:role_id',
  optionalAuth,
  rbacController.updateExternalUserRoleMapping
);

router.get(
  '/catalog/external-user-role-mappings/:id',
  optionalAuth,
  validate([param('id').isInt().withMessage('id must be an integer')]),
  rbacController.getExternalUserRoleMapping
);

router.delete(
  '/catalog/external-user-role-mappings/:id',
  optionalAuth,
  validate([param('id').isInt().withMessage('id must be an integer')]),
  rbacController.deleteExternalUserRoleMappingById
);

router.get(
  '/catalog/external-users/:externalUserId/profile',
  optionalAuth,
  validate([param('externalUserId').notEmpty().isLength({ max: 512 })]),
  rbacController.getExternalUserProfile
);

router.post(
  '/catalog/external-users/:externalUserId/sync-roles',
  optionalAuth,
  validate([
    param('externalUserId').notEmpty().isLength({ max: 512 }),
    body('role_names').optional().isArray(),
    body('roleNames').optional().isArray(),
    body('roles').optional().isArray(),
    body('iam_roles').optional().isArray()
  ]),
  rbacController.syncExternalUserCatalogRoles
);

router.get(
  '/catalog/sso-users/:ssoUserId/profile',
  optionalAuth,
  validate([
    param('ssoUserId').notEmpty().isLength({ max: 512 }),
    query('realm').notEmpty().withMessage('realm query param is required')
  ]),
  rbacController.getSsoUserProfile
);

router.post(
  '/catalog/sso-user-role-mappings/sync',
  optionalAuth,
  validate([
    body('sso_user_id').notEmpty().withMessage('sso_user_id is required'),
    body('realm').notEmpty().withMessage('realm is required'),
    body('role_names').optional().isArray(),
    body('roleNames').optional().isArray(),
    body('roles').optional().isArray()
  ]),
  rbacController.syncSsoUserCatalogRoles
);

router.get(
  '/catalog/sso-user-role-mappings',
  optionalAuth,
  validate([
    query('sso_user_id').optional().isString(),
    query('realm').optional().isString(),
    query('limit').optional().isInt({ min: 1, max: 500 }),
    query('offset').optional().isInt({ min: 0 })
  ]),
  rbacController.listSsoUserRoleMappings
);

router.get(
  '/catalog/external-users/:externalUserId/roles',
  optionalAuth,
  validate([param('externalUserId').notEmpty().isLength({ max: 512 })]),
  rbacController.listExternalUserRoles
);

router.post(
  '/catalog/external-users/:externalUserId/roles',
  optionalAuth,
  validate([
    param('externalUserId').notEmpty().isLength({ max: 512 }),
    body().custom((_, { req }) => {
      const roleRef =
        req.body.role_id ??
        req.body.roleId ??
        req.body.role_name ??
        req.body.roleName;
      if (roleRef === undefined || roleRef === null || String(roleRef).trim() === '') {
        throw new Error('role_id or role_name is required');
      }
      return true;
    }),
    body('role_id').optional(),
    body('roleId').optional(),
    body('role_name').optional().isString(),
    body('roleName').optional().isString()
  ]),
  rbacController.assignExternalUserRole
);

router.delete(
  '/catalog/external-users/:externalUserId/roles/:roleId',
  optionalAuth,
  validate([
    param('externalUserId').notEmpty().isLength({ max: 512 }),
    param('roleId').isInt().withMessage('roleId must be an integer')
  ]),
  rbacController.removeExternalUserRole
);

// Role management
router.post('/roles',
  optionalAuth,
  validate([
    body('role').notEmpty().withMessage('Role is required'),
    body('inheritedRole').optional().isString().withMessage('Inherited role must be a string'),
    body('product').optional().custom((value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'string') return true;
      if (Array.isArray(value)) return true;
      throw new Error('Product must be a string, array, or null');
    }).withMessage('Product must be a string, array, or null'),
    body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
    body('description').optional().isString().withMessage('Description must be a string'),
    body('permission_ids').optional().isArray().withMessage('permission_ids must be an array'),
    body('perm_ids').optional().isArray(),
    body('permissionIds').optional().isArray(),
    body('permIds').optional().isArray()
  ]),
  rbacController.addRole
);

router.delete('/roles/:role',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.removeRole
);

router.get('/roles',
  optionalAuth,
  rbacController.getAllRoles
);
router.get('/dropdown-roles',
  optionalAuth,
  rbacController.dropdownRoles
);

router.get('/roles/:role',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.getRole
);

router.put('/roles/:role',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required'),
    body('product').optional().custom((value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'string') return true;
      if (Array.isArray(value)) return true;
      throw new Error('Product must be a string, array, or null');
    }).withMessage('Product must be a string, array, or null'),
    body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
    body('description').optional().isString().withMessage('Description must be a string'),
    body('inheritedRole').optional().isString().withMessage('Inherited role must be a string'),
    body('permission_ids').optional().isArray().withMessage('permission_ids must be an array'),
    body('perm_ids').optional().isArray(),
    body('permissionIds').optional().isArray(),
    body('permIds').optional().isArray()
  ]),
  rbacController.updateRole
);

// Activate role endpoint
router.patch('/roles/:role/activate',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.activateRole
);

// Deactivate role endpoint
router.patch('/roles/:role/deactivate',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.deactivateRole
);

// User role assignment
router.post('/users/:userId/roles',
  optionalAuth,
  validate([
    param('userId').notEmpty().withMessage('User ID is required'),
    body('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.assignUserRole
);

router.delete('/users/:userId/roles/:role',
  optionalAuth,
  validate([
    param('userId').notEmpty().withMessage('User ID is required'),
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.removeUserRole
);

router.get('/users/:userId/roles',
  optionalAuth,
  validate([
    param('userId').notEmpty().withMessage('User ID is required')
  ]),
  rbacController.getUserRoles
);

// Permission management
router.post('/permissions',
  optionalAuth,
  validate([
    body('subject').notEmpty().withMessage('Subject is required'),
    body('object').notEmpty().withMessage('Object is required'),
    body('action').notEmpty().withMessage('Action is required'),
    body('effect').optional().isIn(['allow', 'deny']).withMessage('Effect must be allow or deny')
  ]),
  rbacController.addPermission
);

router.delete('/permissions',
  optionalAuth,
  validate([
    body('subject').notEmpty().withMessage('Subject is required'),
    body('object').notEmpty().withMessage('Object is required'),
    body('action').notEmpty().withMessage('Action is required')
  ]),
  rbacController.removePermission
);

router.get('/roles/:role/permissions',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.getRolePermissions
);

// Get all policies
router.get('/policies',
  optionalAuth,
  rbacController.getAllPolicies
);

module.exports = router;
