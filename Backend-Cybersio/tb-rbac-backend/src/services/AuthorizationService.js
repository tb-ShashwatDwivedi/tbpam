const casbin = require('casbin');
const NodeCache = require('node-cache');
const path = require('path');
const logger = require('../utils/logger');
const database = require('../config/database');
const PgAdapter = require('../adapters/PgAdapter');
const fs = require('fs');

// Load environment variables directly from .env
require('dotenv').config();

class AuthorizationService {
  constructor() {
    this.rbacEnforcer = null;
    this.abacEnforcer = null;
    this.cache = new NodeCache({
      stdTTL: parseInt(process.env.CACHE_TTL, 10) || 300, // 5 minutes
      maxKeys: parseInt(process.env.POLICY_CACHE_SIZE, 10) || 1000,
      useClones: false
    });
    this.isInitialized = false;
  }

  async initialize() {
    try {
      logger.info('Initializing Authorization Service...');
      
      // Initialize database first (index.js may have already initialized — avoid re-seeding)
      if (!database.isConnected) {
        logger.info('Initializing database connection...');
        await database.initialize();
        logger.info('Database connection established');
      } else {
        logger.info('Database connection already established');
      }
      
      // Test database connectivity
      logger.info('Testing database connectivity...');
      try {
        const testResult = await database.query('SELECT NOW() as current_time');
        logger.info(`Database connectivity test successful: ${testResult.rows[0].current_time}`);
      } catch (dbError) {
        logger.error('Database connectivity test failed:', dbError);
        throw new Error(`Database connectivity test failed: ${dbError.message}`);
      }
      
      // Initialize RBAC enforcer
      await this.initializeRBACEnforcer();
      
      // Initialize ABAC enforcer
      await this.initializeABACEnforcer();
      
      // Load initial policies
      await this.loadInitialPolicies();

      await this.ensureTbiamAdminCasbinGrouping();
      await database.ensureTbiamAdminCatalogDefaults();
      
      this.isInitialized = true;
      logger.info('Authorization Service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Authorization Service:', error);
      throw error;
    }
  }

  async initializeRBACEnforcer() {
    try {
      // Resolve config directory with fallbacks: ENV -> CWD/config -> bundled ../config
      // const fs = require('fs');
      const configDir = process.env.CONFIG_DIR
        ? path.resolve(process.env.CONFIG_DIR)
        : (fs.existsSync(path.resolve(process.cwd(), 'config'))
            ? path.resolve(process.cwd(), 'config')
            : path.resolve(__dirname, '../config'));
      const modelPath = path.join(configDir, 'rbac_model.conf');
      logger.info(`Loading RBAC model from: ${modelPath}`);
      
      // Check if model file exists
      // const fs = require('fs');
      if (!fs.existsSync(modelPath)) {
        throw new Error(`RBAC model file not found at: ${modelPath}`);
      }
      
      // Create custom PostgreSQL adapter
      const adapter = await PgAdapter.newAdapter(database, 'casbin_rule');
      logger.info('PostgreSQL adapter created successfully');

      this.rbacEnforcer = await casbin.newEnforcer(modelPath, adapter);
      logger.info('Casbin enforcer created successfully');
      
      // Validate that the model was loaded correctly
      const model = this.rbacEnforcer.getModel();
      if (!model) {
        throw new Error('Failed to load Casbin model');
      }
      logger.info('Casbin model loaded and validated successfully');
      
      this.rbacEnforcer.enableAutoSave(true);
      logger.info('Auto-save enabled for RBAC enforcer');
      
      logger.info('RBAC Enforcer initialized with native PostgreSQL adapter');
    } catch (error) {
      logger.error('Error initializing RBAC enforcer:', error);
      throw error;
    }
  }

  async initializeABACEnforcer() {
    try {
      // const fs = require('fs');
      const configDir = process.env.CONFIG_DIR
        ? path.resolve(process.env.CONFIG_DIR)
        : (fs.existsSync(path.resolve(process.cwd(), 'config'))
            ? path.resolve(process.cwd(), 'config')
            : path.resolve(__dirname, '../config'));
      const modelPath = path.join(configDir, 'abac_model.conf');
      
      // Create separate adapter for ABAC (different table)
      const adapter = await PgAdapter.newAdapter(database, 'casbin_abac_rule');

      this.abacEnforcer = await casbin.newEnforcer(modelPath, adapter);
      this.abacEnforcer.enableAutoSave(true);
      
      logger.info('ABAC Enforcer initialized with native PostgreSQL adapter');
    } catch (error) {
      logger.error('Error initializing ABAC enforcer:', error);
      throw error;
    }
  }

  async loadInitialPolicies() {
    try {
      logger.info('Loading initial RBAC policies...');

      // Check if policies already exist by querying the database directly
      const existingPoliciesQuery = `SELECT COUNT(*) as count FROM casbin_rule WHERE ptype = 'p'`;
      const existingGroupingsQuery = `SELECT COUNT(*) as count FROM casbin_rule WHERE ptype = 'g'`;
      
      const [policiesResult, groupingsResult] = await Promise.all([
        database.query(existingPoliciesQuery),
        database.query(existingGroupingsQuery)
      ]);
      
      const existingPoliciesCount = parseInt(policiesResult.rows[0].count);
      const existingGroupingsCount = parseInt(groupingsResult.rows[0].count);
      
      if (existingPoliciesCount > 0 || existingGroupingsCount > 0) {
        logger.info(`Found ${existingPoliciesCount} policies and ${existingGroupingsCount} groupings, loading existing policies`);
        // Load existing policies into the enforcer
        await this.rbacEnforcer.loadPolicy();
        
        // Verify policies were loaded correctly
        const loadedPolicies = await this.rbacEnforcer.getPolicy();
        const loadedGroupings = await this.rbacEnforcer.getGroupingPolicy();
        logger.info(`Loaded ${loadedPolicies.length} policies and ${loadedGroupings.length} groupings from database`);
        return;
      }

      logger.info('No existing policies found, loading initial policies...');

      // Define role hierarchy - only user and admin as parent roles
      // Other roles can inherit from user or admin
      const roleHierarchy = [
        // Self-referential grouping policies for direct role matching
        // This allows policies like ['user', '/syslog/*', 'GET'] to match when subject is 'user'
        ['user', 'user'],
        ['admin', 'admin'],
        ['tbiam-admin', 'tbiam-admin'],
        ['tbiam-admin', 'admin'],
        ['tbsysloguser', 'tbsysloguser'],
        ['tbsyslogadmin', 'tbsyslogadmin']
      ];

      // Define permissions for each role
      const permissions = [
        // User permissions
        ['user', '/api/v1/profile', 'GET|POST|PUT', 'allow'],
        ['user', '/api/v1/dashboard', 'GET', 'allow'],
        
        // TBSIEM User permissions (Read-only access)
        ['user', '/tbsiem/*', 'GET', 'allow'],
        ['user', '/api/v1/tbsiem/*', 'GET', 'allow'],
        ['user', '/tbsiem/homeDashboard/*', 'GET', 'allow'],
        ['user', '/tbsiem/ESMV/*', 'GET', 'allow'],
        ['user', '/tbsiem/securityOperation/*', 'GET', 'allow'],
        ['user', '/tbsiem/cloudSecurity/*', 'GET', 'allow'],
        ['user', '/tbsiem/threatDetection/*', 'GET', 'allow'],
        ['user', '/tbsiem/inventory/*', 'GET', 'allow'],
        ['user', '/tbsiem/download/csv', 'GET', 'allow'],
        ['user', '/tbsiem/download/csv/history', 'GET', 'allow'],
        ['user', '/tbsiem/download/csv/history/*', 'GET', 'allow'],
        
        // TBSIEM Admin permissions (Full access)
        ['admin', '/tbsiem/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/api/v1/tbsiem/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/homeDashboard/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/ESMV/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/securityOperation/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/cloudSecurity/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/threatDetection/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/inventory/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/tbsiem/download/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        
        // TBSYSLOG User permissions (Read-only access - data only)
        ['user', '/syslog/*', 'GET', 'allow'],
        ['user', '/api/v1/syslog/*', 'GET', 'allow'],
        
        // TBSYSLOG Admin permissions (Full access - can see input and data)
        ['admin', '/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/api/v1/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        
        // TBSYSLOG tbsysloguser permissions (Read-only access - GET only)
        ['tbsysloguser', '/syslog/*', 'GET', 'allow'],
        ['tbsysloguser', '/api/v1/syslog/*', 'GET', 'allow'],
        
        // TBSYSLOG tbsyslogadmin permissions (Full access - all methods)
        ['tbsyslogadmin', '/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['tbsyslogadmin', '/api/v1/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        
        // TBUEBA User permissions (Read-only access)
        ['user', '/tbueba/*', 'GET', 'allow'],
        ['user', '/api/v1/tbueba/*', 'GET', 'allow'],
        
        // TBUEBA Admin permissions (Full access)
        ['admin', '/tbueba/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        ['admin', '/api/v1/tbueba/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        
        // SOC Analyst permissions
        // ['soc_analyst', '/api/v1/vulnerabilities', 'GET', 'allow'],
        // ['soc_analyst', '/api/v1/compliance', 'GET', 'allow'],
        // ['soc_analyst', '/api/v1/cve-reports', 'GET', 'allow'],
        // ['soc_analyst', '/api/v1/audit-logs', 'GET', 'allow'],
        // ['soc_analyst', '/api/v1/reports', 'GET', 'allow'],
        
        // // Read Only permissions
        // ['read_only', '/api/v1/patches', 'GET', 'allow'],
        // ['read_only', '/api/v1/reports', 'GET', 'allow'],
        // ['read_only', '/api/v1/hosts', 'GET', 'allow'],
        // ['read_only', '/api/v1/software', 'GET', 'allow'],
        // ['read_only', '/api/v1/vulnerabilities', 'GET', 'allow'],
        // ['read_only', '/api/v1/compliance', 'GET', 'allow'],
        
        // // Download Manager permissions
        // ['download_manager', '/api/v1/patches', 'GET|POST', 'allow'],
        // ['download_manager', '/api/v1/downloads', 'GET|POST|PUT', 'allow'],
        // ['download_manager', '/api/v1/repositories', 'GET|POST|PUT', 'allow'],
        // ['download_manager', '/api/v1/patches/download', 'POST', 'allow'],
        
        // // Approver permissions
        // ['approver', '/api/v1/approvals', 'GET|POST|PUT', 'allow'],
        // ['approver', '/api/v1/deployment-proposals', 'GET|POST|PUT', 'allow'],
        // ['approver', '/api/v1/patches/approve', 'POST', 'allow'],
        // ['approver', '/api/v1/patches', 'GET', 'allow'],
        
        // // Patch Deployer permissions
        // ['patch_deployer', '/api/v1/deployments', 'GET|POST|PUT', 'allow'],
        // ['patch_deployer', '/api/v1/patches/deploy', 'POST', 'allow'],
        // ['patch_deployer', '/api/v1/ansible', 'GET|POST', 'allow'],
        // ['patch_deployer', '/api/v1/hosts', 'GET|POST|PUT', 'allow'],
        
        // // Admin permissions
        // ['admin', '/api/v1/users', 'GET|POST|PUT|DELETE', 'allow'],
        // ['admin', '/api/v1/roles', 'GET|POST|PUT', 'allow'],
        // ['admin', '/api/v1/permissions', 'GET|POST|PUT', 'allow'],
        // ['admin', '/api/v1/system/settings', 'GET|POST|PUT', 'allow'],
        
        // // Super Admin permissions
        // ['super_admin', '/api/v1/system', 'GET|POST|PUT|DELETE', 'allow'],
        // ['super_admin', '/api/v1/backup', 'GET|POST|PUT|DELETE', 'allow'],
        // ['super_admin', '/api/v1/settings', 'GET|POST|PUT|DELETE', 'allow'],
        // ['super_admin', '/api/v1/roles', 'DELETE', 'allow'],
        // ['super_admin', '/api/v1/permissions', 'DELETE', 'allow'],
        
        // // TBPAM User permissions (Workbench access)
        // ['tbpamuser', '/api/v1/tbpam/workbench/recent-sessions', 'GET', 'allow'],
        // ['tbpamuser', '/api/v1/tbpam/workbench/recent-login', 'GET', 'allow'],
        // ['tbpamuser', '/api/v1/tbpam/workbench/perms/users/self/assets', 'GET', 'allow'],
        // ['tbpamuser', '/api/v1/tbpam/workbench/*', 'GET', 'allow'],
        
        // // TBPAM Auditor permissions (Audit access)
        // ['tbpamauditer', '/api/v1/tbpam/audit/online-sessions', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/historical-sessions', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/session-commands', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/file-transfers', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/login-logs', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/operate-logs', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/password-change-logs', 'GET', 'allow'],
        // ['tbpamauditer', '/api/v1/tbpam/audit/*', 'GET', 'allow'],
        
        // // TBPAM Admin permissions (Full TBPAM access)
        // ['tbpamadmin', '/api/v1/tbpam/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/workbench/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/audit/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/users/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/sessions/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/assets/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/commands/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
        // ['tbpamadmin', '/api/v1/tbpam/logs/*', 'GET|POST|PUT|PATCH|DELETE', 'allow']
      ];

      // Clear any existing policies in the enforcer to ensure clean state
      logger.info('Clearing existing policies from enforcer...');
      this.rbacEnforcer.clearPolicy();
      logger.info('Existing policies cleared');
      
      // Reset any filtered state in the adapter
      if (this.rbacEnforcer.getAdapter() && this.rbacEnforcer.getAdapter().resetFilteredState) {
        await this.rbacEnforcer.getAdapter().resetFilteredState();
        logger.info('Adapter filtered state reset');
      }
      
      // Add role hierarchy
      logger.info('Adding role hierarchy...');
      for (const [role, inheritedRole] of roleHierarchy) {
        const success = await this.rbacEnforcer.addGroupingPolicy(role, inheritedRole);
        logger.debug(`Added role hierarchy: ${role} -> ${inheritedRole}, success: ${success}`);
      }
      logger.info('Role hierarchy added successfully');

      // Add permissions
      logger.info('Adding permissions...');
      for (const [subject, object, action, effect] of permissions) {
        const success = await this.rbacEnforcer.addPolicy(subject, object, action, effect);
        logger.debug(`Added permission: ${subject} -> ${object} -> ${action} -> ${effect}, success: ${success}`);
      }
      logger.info('Permissions added successfully');

      // Save all policies at once
      logger.info('Saving policies to database...');
      try {
        await this.rbacEnforcer.savePolicy();
        logger.info('Policies saved successfully');
      } catch (saveError) {
        logger.error('Error saving policies with enforcer, trying direct database insertion:', saveError);
        
        // Fallback: Insert policies directly into database
        await this.insertPoliciesDirectly(roleHierarchy, permissions);
        logger.info('Policies inserted directly into database');
      }
      
      // Log the initialization
      await database.logAction('INITIALIZE_POLICIES', 'SYSTEM', 'SYSTEM', {
        roleHierarchy: roleHierarchy.length,
        permissions: permissions.length,
        timestamp: new Date().toISOString()
      });
      
      logger.info(`Loaded ${roleHierarchy.length} role relationships and ${permissions.length} permissions`);
      
    } catch (error) {
      logger.error('Error loading initial policies:', error);
      throw error;
    }
  }

  /**
   * tbiam-admin inherits CyberSIO admin Casbin policies (same as gateway role expansion).
   */
  async ensureTbiamAdminCasbinGrouping() {
    if (!this.rbacEnforcer) {
      return;
    }
    const pairs = [
      ['tbiam-admin', 'tbiam-admin'],
      ['tbiam-admin', 'admin']
    ];
    for (const [child, parent] of pairs) {
      try {
        const hasPolicy = await this.rbacEnforcer.hasGroupingPolicy(child, parent);
        if (!hasPolicy) {
          await this.rbacEnforcer.addGroupingPolicy(child, parent);
        }
      } catch (e) {
        logger.warn('Casbin tbiam-admin grouping ensure skipped', {
          child,
          parent,
          error: e.message
        });
      }
    }
    try {
      await this.safePersistPolicy();
    } catch (e) {
      logger.warn('Casbin persist after tbiam-admin grouping skipped', { error: e.message });
    }
  }

  // RBAC Methods
  async enforceRBAC(subject, object, action, environment = {}) {
    const cacheKey = `rbac:${subject}:${object}:${action}`;
    
    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const result = await this.rbacEnforcer.enforce(subject, object, action);
      console.log('result of rbac check', result);
      // Cache the result
      this.cache.set(cacheKey, result);
      
      // Log the access attempt
      await database.logAction('RBAC_CHECK', subject, object, {
        action,
        result,
        environment,
        cached: false
      });
      
      logger.debug(`RBAC check: ${subject} -> ${object} -> ${action} = ${result}`);
      return result;
    } catch (error) {
      logger.error('RBAC enforcement error:', error);
      return false;
    }
  }

  // ABAC Methods
  async enforceABAC(subject, object, action, environment = {}) {
    const cacheKey = `abac:${JSON.stringify({ subject, object, action, environment })}`;
    
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const result = await this.abacEnforcer.enforce(subject, object, action, environment);
      
      this.cache.set(cacheKey, result);
      
      // Log the access attempt
      await database.logAction('ABAC_CHECK', subject, object, {
        action,
        result,
        environment,
        cached: false
      });
      
      logger.debug(`ABAC check: ${subject} -> ${object} -> ${action} = ${result}`);
      return result;
    } catch (error) {
      logger.error('ABAC enforcement error:', error);
      return false;
    }
  }

  // --- Catalog permissions (SQL `permissions` + `role_perms_mappings`) ---

  async createCatalogPermission(permissionName, description = null) {
    const row = await database.createPermission(permissionName, description);
    await database.logAction('CREATE_CATALOG_PERMISSION', permissionName, String(row.id), {
      type: 'catalog_permission'
    });
    return row;
  }

  async createCatalogPermissions(permissionNames, description = null) {
    const names = Array.isArray(permissionNames) ? permissionNames : [permissionNames];
    const created = [];
    for (const name of names) {
      if (!name || typeof name !== 'string') continue;
      try {
        created.push(await this.createCatalogPermission(name.trim(), description));
      } catch (e) {
        if (e.code === '23505') {
          logger.warn(`Catalog permission already exists: ${name}`);
        } else {
          throw e;
        }
      }
    }
    return created;
  }

  async getCatalogPermissionById(id) {
    return database.getPermissionById(id);
  }

  async listCatalogPermissions(query = {}) {
    return database.listPermissions(query);
  }

  async updateCatalogPermission(id, updates) {
    const row = await database.updatePermission(id, updates);
    if (row) {
      await database.logAction('UPDATE_CATALOG_PERMISSION', String(id), row.permission_name, {
        type: 'catalog_permission'
      });
    }
    return row;
  }

  async deleteCatalogPermission(id) {
    const row = await database.deletePermission(id);
    if (row) {
      await database.logAction('DELETE_CATALOG_PERMISSION', row.permission_name, String(id), {
        type: 'catalog_permission'
      });
    }
    return row;
  }

  async addCatalogPermissionsToRole(roleId, permIds) {
    const role = await database.getRoleById(roleId);
    if (!role) return { ok: false, error: 'ROLE_NOT_FOUND' };
    const ids = Array.isArray(permIds) ? permIds : [permIds];
    const added = [];
    for (const permId of ids) {
      const perm = await database.getPermissionById(permId);
      if (!perm) continue;
      await database.addRolePermissionMapping(roleId, permId);
      added.push(permId);
    }
    await database.logAction('MAP_ROLE_CATALOG_PERMS', role.role_name, String(roleId), {
      permIds: added,
      type: 'role_perm_mapping'
    });
    return { ok: true, roleId, added };
  }

  async removeCatalogPermissionFromRole(roleId, permId) {
    const role = await database.getRoleById(roleId);
    if (!role) return { ok: false, error: 'ROLE_NOT_FOUND' };
    const row = await database.removeRolePermissionMapping(roleId, permId);
    await database.logAction('UNMAP_ROLE_CATALOG_PERM', role.role_name, String(permId), {
      roleId,
      type: 'role_perm_mapping'
    });
    return { ok: true, removed: !!row };
  }

  async replaceCatalogPermissionsForRole(roleId, permIds) {
    const role = await database.getRoleById(roleId);
    if (!role) return { ok: false, error: 'ROLE_NOT_FOUND' };
    const ids = Array.isArray(permIds) ? permIds : [];
    for (const permId of ids) {
      const perm = await database.getPermissionById(permId);
      if (!perm) {
        return { ok: false, error: 'PERMISSION_NOT_FOUND', permId };
      }
    }
    await database.setRolePermissionMappings(roleId, ids);
    await database.logAction('REPLACE_ROLE_CATALOG_PERMS', role.role_name, String(roleId), {
      permIds: ids,
      type: 'role_perm_mapping'
    });
    return { ok: true, roleId, permIds: ids };
  }

  async listCatalogPermissionsForRole(roleId) {
    const role = await database.getRoleById(roleId);
    if (!role) return null;
    const permissions = await database.listPermissionsForRole(roleId);
    return { role, permissions };
  }

  async assignExternalUserRole(externalUserId, roleId) {
    const role = await database.getRoleById(roleId);
    if (!role) return { ok: false, error: 'ROLE_NOT_FOUND' };
    const row = await database.addExternalUserRole(externalUserId, roleId);
    await database.logAction('ASSIGN_EXTERNAL_USER_ROLE', externalUserId, role.role_name, {
      roleId,
      type: 'external_user_role'
    });
    return { ok: true, mapping: row };
  }

  /**
   * Resolve catalog permission for a TB IAM role name (tbiam-admin, tbiam-manager-2, …).
   */
  resolveTbiamRoleCatalogMeta(roleName) {
    const key = String(roleName || '')
      .trim()
      .toLowerCase()
      .replace(/_/g, '-');
    const product = [{ label: 'tbiam', value: 'tbiam' }];
    if (key === 'tbiam-admin') {
      return {
        permissionNames: ['tbiam.admin', 'cyb.admin'],
        permissionName: 'tbiam.admin',
        product,
        description: 'TB IAM admin — /iam console'
      };
    }
    if (key === 'tbiam-manager' || /^tbiam-manager-\d+$/.test(key)) {
      return {
        permissionName: 'tbiam.manager',
        product,
        description: 'TB IAM manager — /iamuser'
      };
    }
    if (
      key === 'tbiam-user' ||
      key === 'tbiam-read-only-user' ||
      /^tbiam-user-\d+$/.test(key)
    ) {
      return {
        permissionName: 'tbiam.user',
        product,
        description: 'TB IAM end user — /iamuser'
      };
    }
    return null;
  }

  isTbiamCatalogRoleName(roleName) {
    return this.resolveTbiamRoleCatalogMeta(roleName) != null;
  }

  async mergeTbiamAdminRequiredPermissionIds(permIds = []) {
    const merged = [...(Array.isArray(permIds) ? permIds : [])];
    for (const permName of ['cyb.admin', 'tbiam.admin']) {
      const perm = await database.getPermissionByName(permName);
      if (perm && !merged.includes(perm.id)) {
        merged.push(perm.id);
      }
    }
    return merged;
  }

  async ensureTbiamCatalogRole(roleName) {
    const meta = this.resolveTbiamRoleCatalogMeta(roleName);
    if (!meta) return { ok: false, error: 'NOT_TBIAM_ROLE', roleName };

    let role = await database.getRole(roleName);
    if (!role) {
      role = await database.createRole(roleName, null, 'active', meta.description);
      if (meta.product && meta.product.length > 0) {
        await database.query(
          `
            UPDATE roles
            SET product = $1::jsonb
            WHERE role_name = $2
              AND (
                product IS NULL
                OR product = '[]'::jsonb
                OR jsonb_array_length(product) = 0
              )
          `,
          [JSON.stringify(meta.product), roleName],
          { isWrite: true }
        );
        role = await database.getRole(roleName);
      }
    }

    const permNames = Array.isArray(meta.permissionNames)
      ? meta.permissionNames
      : meta.permissionName
        ? [meta.permissionName]
        : [];
    for (const permName of permNames) {
      const perm = await database.getPermissionByName(permName);
      if (perm) {
        await database.addRolePermissionMapping(role.id, perm.id);
      }
    }

    const normalizedKey = String(roleName || '').trim().toLowerCase().replace(/_/g, '-');
    if (normalizedKey === 'tbiam-admin') {
      await database.ensureTbiamAdminCatalogDefaults();
    }

    // Never overwrite product on existing catalog roles (admin UI assignments must persist).
    return { ok: true, role };
  }

  /**
   * Replace external-user catalog mappings from IAM/Keycloak role names (SSO sync).
   */
  async syncExternalUserCatalogRoles(externalUserId, roleNames = []) {
    const extId = String(externalUserId || '').trim();
    if (!extId) return { ok: false, error: 'EXTERNAL_USER_ID_REQUIRED' };

    const desired = [
      ...new Set(
        (Array.isArray(roleNames) ? roleNames : [])
          .map((r) => String(r || '').trim())
          .filter((r) => r && this.isTbiamCatalogRoleName(r))
      )
    ];

    const existing = await database.listExternalUserRoles(extId);
    const desiredSet = new Set(desired);
    const assigned = [];

    for (const roleName of desired) {
      const ensured = await this.ensureTbiamCatalogRole(roleName);
      if (!ensured.ok) continue;
      const already = existing.some((row) => row.role_name === roleName);
      if (!already) {
        await database.addExternalUserRole(extId, ensured.role.id);
      }
      assigned.push(roleName);
      if (this.rbacEnforcer) {
        try {
          await this.rbacEnforcer.addGroupingPolicy(extId, roleName);
        } catch (e) {
          logger.warn('Casbin grouping policy add skipped', { externalUserId: extId, roleName, error: e.message });
        }
      }
    }

    for (const row of existing) {
      if (!desiredSet.has(row.role_name)) {
        await database.removeExternalUserRole(extId, row.role_id);
        if (this.rbacEnforcer) {
          try {
            await this.rbacEnforcer.removeGroupingPolicy(extId, row.role_name);
          } catch (e) {
            logger.warn('Casbin grouping policy remove skipped', {
              externalUserId: extId,
              roleName: row.role_name,
              error: e.message
            });
          }
        }
      }
    }

    await database.logAction('SYNC_EXTERNAL_USER_CATALOG_ROLES', extId, assigned.join(','), {
      roleNames: assigned,
      type: 'external_user_role_sync'
    });

    return { ok: true, external_user_id: extId, role_names: assigned };
  }

  async removeExternalUserRole(externalUserId, roleId) {
    const row = await database.removeExternalUserRole(externalUserId, roleId);
    await database.logAction('REMOVE_EXTERNAL_USER_ROLE', externalUserId, String(roleId), {
      type: 'external_user_role'
    });
    return { ok: true, removed: !!row };
  }

  async listExternalUserRoles(externalUserId) {
    return database.listExternalUserRoles(externalUserId);
  }

  /**
   * Full catalog + Casbin view for an external user id (IdP subject, etc.).
   */
  async getExternalUserProfile(externalUserId) {
    const rows = await database.getExternalUserProfileDetailRows(externalUserId);
    const byMapping = new Map();
    const allPermById = new Map();
    const productSet = new Set();

    const addProducts = (productJson) => {
      if (productJson == null) return;
      if (Array.isArray(productJson)) {
        productJson.forEach((p) => {
          if (p != null && String(p).trim() !== '') productSet.add(String(p).trim());
        });
      } else if (typeof productJson === 'string' && productJson.trim() !== '') {
        productSet.add(productJson.trim());
      }
    };

    for (const row of rows) {
      const mid = row.mapping_id;
      if (!byMapping.has(mid)) {
        byMapping.set(mid, {
          mapping_id: row.mapping_id,
          mapping_created_at: row.mapping_created_at,
          role: {
            id: row.role_id,
            role_name: row.role_name,
            product: row.product,
            status: row.role_status,
            description: row.role_description
          },
          catalog_permissions: []
        });
        addProducts(row.product);
      }
      if (row.permission_id != null) {
        const perm = {
          id: row.permission_id,
          permission_name: row.permission_name,
          description: row.permission_description
        };
        const assignment = byMapping.get(mid);
        if (!assignment.catalog_permissions.some((p) => p.id === perm.id)) {
          assignment.catalog_permissions.push(perm);
        }
        allPermById.set(perm.id, perm);
      }
    }

    const role_assignments = Array.from(byMapping.values());
    const catalog_permissions = Array.from(allPermById.values()).sort((a, b) =>
      (a.permission_name || '').localeCompare(b.permission_name || '')
    );
    const catalog_permission_ids = catalog_permissions.map((p) => p.id);

    let casbin_roles = [];
    let casbin_implicit_permissions = [];
    try {
      if (this.rbacEnforcer) {
        casbin_roles = await this.rbacEnforcer.getRolesForUser(externalUserId.toString());
        if (typeof this.rbacEnforcer.getImplicitPermissionsForUser === 'function') {
          casbin_implicit_permissions =
            (await this.rbacEnforcer.getImplicitPermissionsForUser(externalUserId.toString())) || [];
        }
      }
    } catch (e) {
      logger.warn('Casbin profile enrichment failed:', e.message);
    }

    return {
      external_user_id: externalUserId,
      role_assignments,
      roles_summary: role_assignments.map((a) => ({
        mapping_id: a.mapping_id,
        role_id: a.role.id,
        role_name: a.role.role_name,
        status: a.role.status
      })),
      products: Array.from(productSet).sort(),
      catalog_permission_ids,
      catalog_permissions,
      casbin_roles,
      casbin_implicit_permissions
    };
  }

  /**
   * SSO user profile (realm + sso_user_id from dist-api-gateway sso_users table).
   */
  async getSsoUserProfile(ssoUserId, realm) {
    const extId = String(ssoUserId || '').trim();
    const realmName = String(realm || '').trim();
    if (!extId || !realmName) {
      return { ok: false, error: 'SSO_USER_ID_AND_REALM_REQUIRED' };
    }

    const rows = await database.getSsoUserProfileDetailRows(extId, realmName);
    const byMapping = new Map();
    const allPermById = new Map();
    const productSet = new Set();

    const addProducts = (productJson) => {
      if (productJson == null) return;
      if (Array.isArray(productJson)) {
        productJson.forEach((p) => {
          if (p != null && String(p).trim() !== '') productSet.add(String(p).trim());
        });
      } else if (typeof productJson === 'string' && productJson.trim() !== '') {
        productSet.add(productJson.trim());
      }
    };

    for (const row of rows) {
      const mid = row.mapping_id;
      if (!byMapping.has(mid)) {
        byMapping.set(mid, {
          mapping_id: row.mapping_id,
          mapping_created_at: row.mapping_created_at,
          role: {
            id: row.role_id,
            role_name: row.role_name,
            product: row.product,
            status: row.role_status,
            description: row.role_description
          },
          catalog_permissions: []
        });
        addProducts(row.product);
      }
      if (row.permission_id != null) {
        const perm = {
          id: row.permission_id,
          permission_name: row.permission_name,
          description: row.permission_description
        };
        const assignment = byMapping.get(mid);
        if (!assignment.catalog_permissions.some((p) => p.id === perm.id)) {
          assignment.catalog_permissions.push(perm);
        }
        allPermById.set(perm.id, perm);
      }
    }

    const role_assignments = Array.from(byMapping.values());
    const catalog_permissions = Array.from(allPermById.values()).sort((a, b) =>
      (a.permission_name || '').localeCompare(b.permission_name || '')
    );

    const casbinSubject = `${realmName}:${extId}`;
    let casbin_roles = [];
    let casbin_implicit_permissions = [];
    try {
      if (this.rbacEnforcer) {
        casbin_roles = await this.rbacEnforcer.getRolesForUser(casbinSubject);
        if (typeof this.rbacEnforcer.getImplicitPermissionsForUser === 'function') {
          casbin_implicit_permissions =
            (await this.rbacEnforcer.getImplicitPermissionsForUser(casbinSubject)) || [];
        }
      }
    } catch (e) {
      logger.warn('Casbin SSO profile enrichment failed:', e.message);
    }

    return {
      sso_user_id: extId,
      realm: realmName,
      keycloak_id: rows[0]?.keycloak_id || null,
      username: rows[0]?.username || null,
      role_assignments,
      roles_summary: role_assignments.map((a) => ({
        mapping_id: a.mapping_id,
        role_id: a.role.id,
        role_name: a.role.role_name,
        status: a.role.status
      })),
      products: Array.from(productSet).sort(),
      catalog_permission_ids: catalog_permissions.map((p) => p.id),
      catalog_permissions,
      casbin_roles,
      casbin_implicit_permissions
    };
  }

  /**
   * Replace SSO user catalog role mappings (Keycloak / TB IAM sync from gateway).
   */
  async syncSsoUserCatalogRoles({ sso_user_id, realm, keycloak_id, username, role_names = [] }) {
    const ssoUserId = String(sso_user_id || '').trim();
    const realmName = String(realm || '').trim();
    if (!ssoUserId || !realmName) {
      return { ok: false, error: 'SSO_USER_ID_AND_REALM_REQUIRED' };
    }

    const desiredRoleIds = [];
    const assigned = [];

    const normalizedNames = [
      ...new Set(
        (Array.isArray(role_names) ? role_names : [])
          .map((r) => String(r || '').trim().toLowerCase().replace(/_/g, '-'))
          .filter((r) => r && this.isTbiamCatalogRoleName(r))
      )
    ];

    for (const roleName of normalizedNames) {
      let roleId = await this.resolveCatalogRoleId(roleName);
      if (roleId == null && this.isTbiamCatalogRoleName(roleName)) {
        const ensured = await this.ensureTbiamCatalogRole(roleName);
        if (ensured.ok) roleId = ensured.role.id;
      }
      if (roleId == null) continue;

      await database.upsertSsoUserRoleMapping({
        sso_user_id: ssoUserId,
        realm: realmName,
        keycloak_id: keycloak_id || null,
        username: username || null,
        role_id: roleId
      });
      desiredRoleIds.push(roleId);
      assigned.push(roleName);
    }

    await database.deleteSsoUserRoleMappingsExcept(ssoUserId, realmName, desiredRoleIds);

    await database.logAction('SYNC_SSO_USER_CATALOG_ROLES', ssoUserId, assigned.join(','), {
      realm: realmName,
      roleNames: assigned,
      type: 'sso_user_role_sync'
    });

    return { ok: true, sso_user_id: ssoUserId, realm: realmName, role_names: assigned };
  }

  /**
   * Accept numeric catalog role id or role name (e.g. "Admin" -> admin).
   * Auto-provisions legacy CyberSIO platform roles used by the user-management UI.
   */
  async resolveCatalogRoleId(roleIdOrName) {
    if (roleIdOrName === undefined || roleIdOrName === null) return null;
    const raw = String(roleIdOrName).trim();
    if (!raw) return null;

    if (/^\d+$/.test(raw)) {
      const roleId = parseInt(raw, 10);
      const role = await database.getRoleById(roleId);
      return role ? roleId : null;
    }

    let role = await database.getRole(raw);
    if (!role) {
      role = await database.getRoleByNameInsensitive(raw);
    }

    const normalized = raw.toLowerCase().replace(/[\s-]+/g, '_');
    const legacyPlatformRoles = ['admin', 'user', 'super_admin', 'super_user'];
    if (!role && legacyPlatformRoles.includes(normalized)) {
      role = await database.getRoleByNameInsensitive(normalized);
      if (!role) {
        const created = await database.createRole(
          normalized,
          [{ label: 'cybersio', value: 'cybersio' }],
          'active',
          `CyberSIO platform ${normalized} role`
        );
        role = created;
        logger.info('Provisioned legacy CyberSIO catalog role', { role_name: normalized, role_id: created.id });
      }
    }

    return role ? role.id : null;
  }

  async createExternalUserRoleMappingRecord(externalUserId, roleId) {
    const role = await database.getRoleById(roleId);
    if (!role) return { ok: false, error: 'ROLE_NOT_FOUND' };
    try {
      const row = await database.createExternalUserRoleMappingStrict(externalUserId, roleId);
      await database.logAction('CREATE_EXTERNAL_USER_ROLE_MAP', externalUserId, String(row.id), {
        roleId,
        type: 'external_user_role_mapping'
      });
      return { ok: true, mapping: row };
    } catch (e) {
      if (e.code === '23505') {
        return { ok: false, error: 'Mapping already exists for this external_user_id and role_id', code: 'DUPLICATE' };
      }
      if (e.code === '23503') {
        return { ok: false, error: 'Invalid role_id (role not found)', code: 'FK_VIOLATION' };
      }
      throw e;
    }
  }

  async getExternalUserRoleMappingRecord(id) {
    const row = await database.getExternalUserRoleMappingById(id);
    return row ? { ok: true, mapping: row } : { ok: false, error: 'NOT_FOUND' };
  }

  async listExternalUserRoleMappingRecords(query) {
    const rows = await database.listExternalUserRoleMappings(query);
    return { ok: true, mappings: rows, count: rows.length };
  }

  /**
   * Update mapping: URL param is current role_id; body has external user id and new role_id.
   * Uniquely identifies row by (user_id, current role_id in path).
   */
  async updateExternalUserRoleMappingByPathRole(currentRoleId, body) {
    const externalUserId =
      body.user_id ?? body.external_user_id ?? body.externalUserId ?? body.userId;
    const newRoleIdRaw = body.role_id ?? body.roleId ?? body.new_role_id;
    const oldRoleId = parseInt(currentRoleId, 10);

    if (externalUserId === undefined || externalUserId === null || String(externalUserId).trim() === '') {
      return { ok: false, error: 'USER_ID_REQUIRED', message: 'user_id or external_user_id is required in body' };
    }
    if (newRoleIdRaw === undefined || newRoleIdRaw === null || String(newRoleIdRaw).trim() === '') {
      return { ok: false, error: 'NEW_ROLE_REQUIRED', message: 'role_id (new role) is required in body' };
    }
    const newRoleId = parseInt(newRoleIdRaw, 10);
    if (Number.isNaN(newRoleId)) {
      return { ok: false, error: 'NEW_ROLE_REQUIRED', message: 'role_id must be an integer' };
    }
    if (Number.isNaN(oldRoleId)) {
      return { ok: false, error: 'INVALID_PATH_ROLE' };
    }

    const newRole = await database.getRoleById(newRoleId);
    if (!newRole) return { ok: false, error: 'ROLE_NOT_FOUND' };

    try {
      const updated = await database.updateExternalUserRoleMappingNewRole(
        String(externalUserId).trim(),
        oldRoleId,
        newRoleId
      );
      if (!updated) return { ok: false, error: 'NOT_FOUND' };
      const mapping = await database.getExternalUserRoleMappingById(updated.id);
      await database.logAction('UPDATE_EXTERNAL_USER_ROLE_MAP', mapping.external_user_id, String(mapping.id), {
        oldRoleId,
        newRoleId,
        type: 'external_user_role_mapping',
        byPathRole: true
      });
      return { ok: true, mapping };
    } catch (e) {
      if (e.code === '23505') {
        return { ok: false, error: 'User already has this role_id', code: 'DUPLICATE' };
      }
      if (e.code === '23503') {
        return { ok: false, error: 'Invalid role_id', code: 'FK_VIOLATION' };
      }
      throw e;
    }
  }

  async deleteExternalUserRoleMappingRecord(id) {
    const existing = await database.getExternalUserRoleMappingById(id);
    if (!existing) return { ok: false, error: 'NOT_FOUND' };
    await database.deleteExternalUserRoleMappingById(id);
    await database.logAction('DELETE_EXTERNAL_USER_ROLE_MAP', existing.external_user_id, String(id), {
      roleId: existing.role_id,
      type: 'external_user_role_mapping'
    });
    return { ok: true, deleted: existing };
  }

  async deleteExternalUserRoleMappingByPair(externalUserId, roleId) {
    const row = await database.removeExternalUserRole(externalUserId, roleId);
    if (!row) return { ok: false, error: 'NOT_FOUND' };
    await database.logAction('DELETE_EXTERNAL_USER_ROLE_MAP', externalUserId, String(roleId), {
      byPair: true,
      type: 'external_user_role_mapping'
    });
    return { ok: true, deleted: row };
  }

  /**
   * Normalize catalog permission ids from API body.
   * @param {unknown} permissionIds
   * @returns {number[]|undefined} undefined = field omitted (do not change mappings on update)
   */
  normalizeCatalogPermissionIds(permissionIds) {
    if (permissionIds === undefined || permissionIds === null) return undefined;
    if (!Array.isArray(permissionIds)) return undefined;
    const nums = permissionIds
      .map((x) => parseInt(x, 10))
      .filter((n) => !Number.isNaN(n) && n > 0);
    return [...new Set(nums)];
  }

  // Role Management
  async addRole(
    role,
    inheritedRole = null,
    product = null,
    status = 'active',
    description = null,
    catalogPermissionIds = undefined
  ) {
    try {
      logger.info(`Adding role: ${role} (inherits from ${inheritedRole}, product: ${product}, status: ${status})`);
      
      // Validate inputs
      if (!role || typeof role !== 'string') {
        logger.error('Invalid role parameter:', role);
        return { success: false, error: 'Invalid role parameter' };
      }
      
      if (inheritedRole && typeof inheritedRole !== 'string') {
        logger.error('Invalid inheritedRole parameter:', inheritedRole);
        return { success: false, error: 'Invalid inheritedRole parameter' };
      }

      if (status && !['active', 'inactive'].includes(status)) {
        logger.error('Invalid status parameter. Must be "active" or "inactive":', status);
        return { success: false, error: 'Invalid status parameter' };
      }
      
      // Check if role already exists
      const existingRole = await this.getRole(role);
      if (existingRole) {
        logger.warn(`Role ${role} already exists`);
        return { success: false, error: 'Role already exists', code: 'ROLE_EXISTS' };
      }
      
      // First, create the role in the database with extended fields
      let dbRole;
      try {
        dbRole = await database.createRole(role, product, status, description);
        logger.info(`Role ${role} created in database with id ${dbRole.id}, product: ${product}, status: ${status}`);
      } catch (dbError) {
        if (dbError.code === '23505') { // Unique constraint violation
          logger.warn(`Role ${role} already exists in database`);
          return { success: false, error: 'Role already exists', code: 'ROLE_EXISTS' };
        } else {
          logger.error(`Failed to create role ${role} in database:`, dbError);
          return { success: false, error: 'Failed to create role in database' };
        }
      }

      // Map catalog permission ids → role (before Casbin so we can delete the role row on failure)
      if (catalogPermissionIds !== undefined) {
        let permIdsToSync = catalogPermissionIds;
        if (String(role || '').trim().toLowerCase().replace(/_/g, '-') === 'tbiam-admin') {
          permIdsToSync = await this.mergeTbiamAdminRequiredPermissionIds(catalogPermissionIds);
        }
        const sync = await this.replaceCatalogPermissionsForRole(dbRole.id, permIdsToSync);
        if (!sync.ok) {
          await database.deleteRole(role);
          if (sync.error === 'PERMISSION_NOT_FOUND') {
            return {
              success: false,
              error: `Unknown permission id: ${sync.permId}`,
              code: 'PERMISSION_NOT_FOUND'
            };
          }
          return { success: false, error: 'Failed to map catalog permissions', code: 'PERMISSION_MAP_FAILED' };
        }
      }

      // Ensure enforcer is in a clean state before proceeding
      await this.ensureCleanEnforcerState();
      
      if (inheritedRole) {
        try {
          // Check if the inherited role exists
          const inheritedRoleExists = await this.getRole(inheritedRole);
          if (!inheritedRoleExists) {
            logger.error(`Inherited role ${inheritedRole} not found`);
            // Clean up the created role
            await database.deleteRole(role);
            return { success: false, error: `Inherited role '${inheritedRole}' not found` };
          }

          // Add the role inheritance policy
          let success = false;
          try {
            logger.debug(`Attempting to add grouping policy: ${role} -> ${inheritedRole}`);
            success = await this.rbacEnforcer.addGroupingPolicy(role, inheritedRole);
            logger.debug(`addGroupingPolicy result: ${success}`);
          } catch (policyError) {
            logger.warn('addGroupingPolicy failed, trying alternative approach:', policyError.message);
            success = false;
          }
          
          if (success) {
            logger.debug('addGroupingPolicy succeeded, proceeding with persistence...');
            // Use the adapter's specialized method for role inheritance
            const adapter = this.rbacEnforcer.getAdapter();
            if (adapter && typeof adapter.addRoleInheritance === 'function') {
              // Use the specialized method to avoid filtered policy issues
              logger.debug('Using specialized addRoleInheritance method');
              await adapter.addRoleInheritance(role, inheritedRole);
              logger.info(`Role ${role} successfully added with inheritance from ${inheritedRole}`);
            } else if (adapter && typeof adapter.addPolicy === 'function') {
              // Fallback to the general addPolicy method
              logger.debug('Using fallback addPolicy method');
              await adapter.addPolicy('g', 'g', [role, inheritedRole]);
              logger.info(`Role ${role} successfully added with inheritance from ${inheritedRole}`);
            } else {
              // Last resort: use safe save
              logger.warn('Using fallback safePersistPolicy method');
              await this.safePersistPolicy();
            }
            
            this.clearCache();
            
            try {
              await database.logAction('ADD_ROLE', role, inheritedRole, {
                success: true,
                type: 'role_hierarchy'
              });
            } catch (logError) {
              logger.warn('Failed to log action, but role was added successfully:', logError.message);
            }
            
            logger.info(`Role ${role} successfully added with inheritance from ${inheritedRole}`);
            return { success: true };
          } else {
            // If addGroupingPolicy failed, try to add the policy directly to the database
            logger.warn('addGroupingPolicy failed, trying direct database insertion...');
            try {
              const adapter = this.rbacEnforcer.getAdapter();
              if (adapter && typeof adapter.addRoleInheritance === 'function') {
                logger.debug('Using direct database insertion via addRoleInheritance');
                await adapter.addRoleInheritance(role, inheritedRole);
                logger.info(`Role ${role} added directly to database with inheritance from ${inheritedRole}`);
                
                // Reload policies to sync the enforcer
                logger.debug('Reloading policies to sync enforcer state');
                await this.safeReloadPolicies();
                
                this.clearCache();
                
                try {
                  await database.logAction('ADD_ROLE', role, inheritedRole, {
                    success: true,
                    type: 'role_hierarchy',
                    method: 'direct_database_insertion'
                  });
                } catch (logError) {
                  logger.warn('Failed to log action, but role was added successfully:', logError.message);
                }
                
                return { success: true };
              }
            } catch (directError) {
              logger.error('Direct database insertion also failed:', directError);
            }
            
            // Final attempt: try to reload policies and check if the role was somehow added
            logger.warn('All methods failed, attempting final recovery...');
            try {
              await this.safeReloadPolicies();
              
              // Check if the role exists after reload
              const finalCheck = await this.rbacEnforcer.getRolesForUser(role);
              if (finalCheck.includes(inheritedRole)) {
                logger.info(`Role ${role} found after recovery, operation may have succeeded`);
                this.clearCache();
                return { success: true };
              }
            } catch (recoveryError) {
              logger.error('Final recovery attempt failed:', recoveryError);
            }
            
            logger.error(`Failed to add role ${role} with inheritance from ${inheritedRole}`);
            // Clean up the created role
            await database.deleteRole(role);
            return { success: false, error: 'Failed to add role inheritance' };
          }
        } catch (innerError) {
          logger.error(`Inner error during role addition: ${innerError.message}`);
          // Try one more recovery attempt
          try {
            await this.safeReloadPolicies();
            const finalCheck = await this.rbacEnforcer.getRolesForUser(role);
            if (finalCheck.includes(inheritedRole)) {
              logger.info(`Role ${role} found after inner error recovery`);
              return { success: true };
            }
          } catch (recoveryError) {
            logger.error('Recovery after inner error failed:', recoveryError);
          }
          // Clean up the created role
          await database.deleteRole(role);
          return { success: false, error: 'Failed to add role inheritance' };
        }
      } else {
        // No inheritance, just log the action
        try {
          await database.logAction('ADD_ROLE', role, null, {
            success: true,
            type: 'role_creation'
          });
        } catch (logError) {
          logger.warn('Failed to log action, but role was added successfully:', logError.message);
        }
        
        logger.info(`Role ${role} successfully added without inheritance`);
        return { success: true };
      }
    } catch (error) {
      logger.error(`Error adding role ${role} with inheritance from ${inheritedRole}:`, error);
      // Clean up the created role if it exists
      try {
        await database.deleteRole(role);
      } catch (cleanupError) {
        logger.warn('Failed to cleanup role during error handling:', cleanupError.message);
      }
      return { success: false, error: 'Internal server error' };
    }
  }

  async removeRole(role) {
    try {
      // Remove from Casbin enforcer
      await this.rbacEnforcer.removeFilteredGroupingPolicy(0, role);
      await this.rbacEnforcer.removeFilteredPolicy(0, role);
      await this.safePersistPolicy();
      this.clearCache();
      
      // Remove from database
      try {
        await database.deleteRole(role);
        logger.info(`Role ${role} removed from database`);
      } catch (dbError) {
        logger.warn(`Failed to remove role ${role} from database:`, dbError.message);
        // Continue even if database removal fails
      }
      
      await database.logAction('REMOVE_ROLE', role, null, {
        type: 'role_removal'
      });
      
      return true;
    } catch (error) {
      logger.error('Error removing role:', error);
      return false;
    }
  }

  async getUserRoles(userId) {
    try {
      return await this.rbacEnforcer.getRolesForUser(userId.toString());
    } catch (error) {
      logger.error('Error getting user roles:', error);
      return [];
    }
  }

  /**
   * Get effective parent role (admin or user) for a given role
   * This checks if the role directly is admin/user or inherits from admin/user
   */
  async getEffectiveParentRole(role) {
    try {
      // If role is directly admin or user, return it
      if (role === 'admin' || role === 'user') {
        return role;
      }

      // Get all roles that this role inherits from (including transitive)
      const inheritedRoles = await this.rbacEnforcer.getRolesForUser(role);
      
      // Check if any inherited role is admin or user
      if (inheritedRoles.includes('admin')) {
        return 'admin';
      }
      if (inheritedRoles.includes('user')) {
        return 'user';
      }

      // If no parent role found, return null
      return null;
    } catch (error) {
      logger.error('Error getting effective parent role:', error);
      return null;
    }
  }

  async assignUserRole(userId, role) {
    try {
      const success = await this.rbacEnforcer.addGroupingPolicy(userId.toString(), role);
      await this.safePersistPolicy();
      this.clearCache();
      
      await database.logAction('ASSIGN_USER_ROLE', userId, role, {
        success,
        type: 'user_role_assignment'
      });
      
      return success;
    } catch (error) {
      logger.error('Error assigning user role:', error);
      return false;
    }
  }

  async removeUserRole(userId, role) {
    try {
      const success = await this.rbacEnforcer.removeGroupingPolicy(userId.toString(), role);
      await this.safePersistPolicy();
      this.clearCache();
      
      await database.logAction('REMOVE_USER_ROLE', userId, role, {
        success,
        type: 'user_role_removal'
      });
      
      return success;
    } catch (error) {
      logger.error('Error removing user role:', error);
      return false;
    }
  }

  // Permission Management
  async addPermission(subject, object, action, effect = 'allow') {
    try {
      const success = await this.rbacEnforcer.addPolicy(subject, object, action, effect);
      await this.safePersistPolicy();
      this.clearCache();
      
      await database.logAction('ADD_PERMISSION', subject, object, {
        action,
        effect,
        success,
        type: 'permission_grant'
      });
      
      return success;
    } catch (error) {
      logger.error('Error adding permission:', error);
      return false;
    }
  }

  async removePermission(subject, object, action) {
    try {
      const success = await this.rbacEnforcer.removePolicy(subject, object, action);
      await this.safePersistPolicy();
      this.clearCache();
      
      await database.logAction('REMOVE_PERMISSION', subject, object, {
        action,
        success,
        type: 'permission_revoke'
      });
      
      return success;
    } catch (error) {
      logger.error('Error removing permission:', error);
      return false;
    }
  }

  async getPermissionsForRole(role) {
    try {
      return await this.rbacEnforcer.getPermissionsForUser(role);
    } catch (error) {
      logger.error('Error getting permissions for role:', error);
      return [];
    }
  }

  async getAllRoles(filters = {}) {
    try {
      // Get roles from database with extended information
      const dbRoles = await database.getAllRoles(filters);
      const roleIds = dbRoles.map((r) => r.id).filter((id) => id != null);
      const permissionIdsByRoleId = await database.listPermissionIdsByRoleIds(roleIds);

      // Also get roles from Casbin enforcer for backward compatibility
      const allSubjects = await this.rbacEnforcer.getAllSubjects();
      const casbinRoles = allSubjects.filter(subject => isNaN(subject));
      
      // Merge database roles with Casbin roles
      const roleMap = new Map();
      
      // Add database roles first (they have extended information)
      dbRoles.forEach(role => {
        roleMap.set(role.role_name, {
          id: role.id,
          name: role.role_name,
          product: role.product, // This will now be an array
          status: role.status,
          description: role.description,
          created_at: role.created_at,
          updated_at: role.updated_at,
          permission_ids: permissionIdsByRoleId.get(role.id) || []
        });
      });
      
      // Add any Casbin roles that don't exist in database
      casbinRoles.forEach(roleName => {
        if (!roleMap.has(roleName)) {
          roleMap.set(roleName, {
            id: null,
            name: roleName,
            product: null, // Default to null for legacy roles
            status: 'active', // Default status for legacy roles
            description: null,
            created_at: null,
            updated_at: null,
            permission_ids: []
          });
        }
      });
      
      return Array.from(roleMap.values());
    } catch (error) {
      logger.error('Error getting all roles:', error);
      return [];
    }
  }

  async dropdownRoles(filters = {}) {
    try {
      // const allRoles = await database.getAllRoles(filters);
      // // Only return 'user' and 'admin' roles
      // const parentRoles = allRoles.filter(role => 
      //   role.role_name === 'user' || role.role_name === 'admin'
      // );
      // console.log('parentRoles', parentRoles);
      return [
        { "role_name": "user" },
        { "role_name": "admin" },
        { "role_name": "super_admin" },
        { "role_name": "super_user" }
      ];
    } catch (error) {
      logger.error('Error getting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     :', error);
      return [];
    }
  }

  async updateRole(roleName, updates) {
    try {
      logger.info(`Updating role: ${roleName} with updates:`, updates);

      const catalogPermissionIds =
        updates.permission_ids !== undefined
          ? updates.permission_ids
          : updates.perm_ids !== undefined
            ? updates.perm_ids
            : updates.permissionIds !== undefined
              ? updates.permissionIds
              : updates.permIds !== undefined
                ? updates.permIds
                : undefined;

      delete updates.permission_ids;
      delete updates.perm_ids;
      delete updates.permissionIds;
      delete updates.permIds;

      if (catalogPermissionIds !== undefined) {
        const dbRowEarly = await database.getRole(roleName);
        if (!dbRowEarly) {
          logger.error(`Cannot set catalog permissions: role ${roleName} not in database`);
          return false;
        }
        for (const permId of catalogPermissionIds) {
          const perm = await database.getPermissionById(permId);
          if (!perm) {
            logger.error(`Unknown permission id when updating role ${roleName}: ${permId}`);
            return false;
          }
        }
      }

      // Validate status if provided
      if (updates.status && !['active', 'inactive'].includes(updates.status)) {
        logger.error('Invalid status parameter. Must be "active" or "inactive":', updates.status);
        return false;
      }

      // Handle inherited role changes
      if (updates.inheritedRole !== undefined) {
        const success = await this.updateRoleInheritance(roleName, updates.inheritedRole);
        if (!success) {
          logger.error(`Failed to update role inheritance for ${roleName}`);
          return false;
        }
        // Remove inheritedRole from updates to avoid database update
        delete updates.inheritedRole;
      }

      // Update in database (only if there are other fields to update)
      if (Object.keys(updates).length > 0) {
        const updatedRole = await database.updateRole(roleName, updates);

        if (!updatedRole) {
          logger.error(`Role ${roleName} not found in database`);
          return false;
        }
      }

      if (catalogPermissionIds !== undefined) {
        const dbRow = await database.getRole(roleName);
        if (!dbRow) {
          logger.error(`Cannot set catalog permissions: role ${roleName} not in database`);
          return false;
        }
        let permIdsToSync = catalogPermissionIds;
        if (String(roleName || '').trim().toLowerCase().replace(/_/g, '-') === 'tbiam-admin') {
          permIdsToSync = await this.mergeTbiamAdminRequiredPermissionIds(catalogPermissionIds);
        }
        const sync = await this.replaceCatalogPermissionsForRole(dbRow.id, permIdsToSync);
        if (!sync.ok) {
          if (sync.error === 'PERMISSION_NOT_FOUND') {
            logger.error(`Unknown permission id when updating role ${roleName}: ${sync.permId}`);
          }
          return false;
        }
      }

      // Log the action
      await database.logAction('UPDATE_ROLE', roleName, null, {
        updates,
        catalogPermissionIds:
          catalogPermissionIds !== undefined ? catalogPermissionIds : undefined,
        catalogPermissionIdsSynced: catalogPermissionIds !== undefined,
        type: 'role_update'
      });

      logger.info(`Role ${roleName} updated successfully`);
      return true;
    } catch (error) {
      logger.error('Error updating role:', error);
      return false;
    }
  }

  async activateRole(roleName) {
    try {
      logger.info(`Activating role: ${roleName}`);
      
      const success = await this.updateRole(roleName, { status: 'active' });
      
      if (success) {
        logger.info(`Role ${roleName} activated successfully`);
      }
      
      return success;
    } catch (error) {
      logger.error('Error activating role:', error);
      return false;
    }
  }

  async deactivateRole(roleName) {
    try {
      logger.info(`Deactivating role: ${roleName}`);
      
      const success = await this.updateRole(roleName, { status: 'inactive' });
      
      if (success) {
        logger.info(`Role ${roleName} deactivated successfully`);
      }
      
      return success;
    } catch (error) {
      logger.error('Error deactivating role:', error);
      return false;
    }
  }

  async updateRoleInheritance(roleName, newInheritedRole) {
    try {
      logger.info(`Updating role inheritance: ${roleName} -> ${newInheritedRole}`);
      
      // Check if the role exists
      const existingRole = await this.getRole(roleName);
      if (!existingRole) {
        logger.error(`Role ${roleName} not found`);
        return false;
      }
      
      // If newInheritedRole is null or empty, remove inheritance
      if (!newInheritedRole) {
        // Remove all existing inheritance relationships for this role
        const success = await this.rbacEnforcer.removeFilteredGroupingPolicy(0, roleName);
        logger.info(`Removed inheritance for role ${roleName}, success: ${success}`);
        return true;
      }
      
      // Check if the inherited role exists
      const inheritedRoleExists = await this.getRole(newInheritedRole);
      if (!inheritedRoleExists) {
        logger.error(`Inherited role ${newInheritedRole} not found`);
        return false;
      }
      
      // Remove existing inheritance relationships for this role
      await this.rbacEnforcer.removeFilteredGroupingPolicy(0, roleName);
      
      // Add new inheritance relationship
      const success = await this.rbacEnforcer.addGroupingPolicy(roleName, newInheritedRole);
      
      if (success) {
        // Persist the change
        const adapter = this.rbacEnforcer.getAdapter();
        if (adapter && typeof adapter.addRoleInheritance === 'function') {
          await adapter.addRoleInheritance(roleName, newInheritedRole);
        } else if (adapter && typeof adapter.addPolicy === 'function') {
          await adapter.addPolicy('g', 'g', [roleName, newInheritedRole]);
        }
        
        // Log the action
        await database.logAction('UPDATE_ROLE_INHERITANCE', roleName, newInheritedRole, {
          type: 'role_inheritance_update'
        });
        
        logger.info(`Role inheritance updated: ${roleName} -> ${newInheritedRole}`);
        return true;
      } else {
        logger.error(`Failed to add role inheritance: ${roleName} -> ${newInheritedRole}`);
        return false;
      }
    } catch (error) {
      logger.error('Error updating role inheritance:', error);
      return false;
    }
  }

  async getRole(roleName) {
    try {
      const role = await database.getRole(roleName);
      
      if (!role) {
        // Check if role exists in Casbin but not in database (legacy role)
        const allSubjects = await this.rbacEnforcer.getAllSubjects();
        if (allSubjects.includes(roleName)) {
          return {
            name: roleName,
            product: null,
            status: 'active',
            description: null,
            created_at: null,
            updated_at: null,
            permission_ids: []
          };
        }
        return null;
      }
      
      const permRows = await database.listPermissionsForRole(role.id);
      return {
        id: role.id,
        name: role.role_name,
        product: role.product,
        status: role.status,
        description: role.description,
        created_at: role.created_at,
        updated_at: role.updated_at,
        permission_ids: permRows.map((p) => p.id)
      };
    } catch (error) {
      logger.error('Error getting role:', error);
      return null;
    }
  }

  // Policy Management
  async getAllPolicies() {
    try {
      return {
        rbac: {
          policies: await this.rbacEnforcer.getPolicy(),
          grouping: await this.rbacEnforcer.getGroupingPolicy()
        },
        abac: {
          policies: await this.abacEnforcer.getPolicy()
        }
      };
    } catch (error) {
      logger.error('Error getting all policies:', error);
      return { rbac: { policies: [], grouping: [] }, abac: { policies: [] } };
    }
  }

  // Database and audit methods
  async getAuditLogs(limit = 100, offset = 0, filters = {}) {
    try {
      return await database.getAuditLogs(limit, offset, filters);
    } catch (error) {
      logger.error('Error getting audit logs:', error);
      return [];
    }
  }

  async getDatabaseStats() {
    try {
      const connectionInfo = database.getConnectionInfo();
      const rbacPolicyCount = await this.rbacEnforcer.getAdapter().getPolicyCount();
      const abacPolicyCount = await this.abacEnforcer.getAdapter().getPolicyCount();
      
      return {
        connection: connectionInfo,
        policies: {
          rbac: rbacPolicyCount,
          abac: abacPolicyCount,
          total: rbacPolicyCount + abacPolicyCount
        }
      };
    } catch (error) {
      logger.error('Error getting database stats:', error);
      return null;
    }
  }

  // Utility methods
  clearCache() {
    this.cache.flushAll();
    logger.debug('Authorization cache cleared');
  }

  getCacheStats() {
    return this.cache.getStats();
  }

  isHealthy() {
    return this.isInitialized && 
           this.rbacEnforcer !== null && 
           this.abacEnforcer !== null &&
           database.isConnected;
  }

  // Batch operations for performance
  async checkBulkPermissions(requests) {
    const results = await Promise.all(
      requests.map(async (request) => {
        const { subject, object, action, type = 'rbac', environment = {} } = request;
        let authorized = false;
        
        try {
          if (type === 'rbac') {
            authorized = await this.enforceRBAC(subject, object, action, environment);
          } else if (type === 'abac') {
            authorized = await this.enforceABAC(subject, object, action, environment);
          }
        } catch (error) {
          logger.error(`Bulk permission check error for ${subject}:`, error);
        }

        return {
          ...request,
          authorized,
          timestamp: new Date().toISOString()
        };
      })
    );

    return results;
  }

  async insertPoliciesDirectly(roleHierarchy, permissions) {
    try {
      logger.info('Inserting policies directly into database...');
      
      // Insert role hierarchy
      for (const [role, inheritedRole] of roleHierarchy) {
        await database.query(
          'INSERT INTO casbin_rule (ptype, v0, v1) VALUES ($1, $2, $3)',
          ['g', role, inheritedRole]
        );
      }
      
      // Insert permissions
      for (const [subject, object, action, effect] of permissions) {
        await database.query(
          'INSERT INTO casbin_rule (ptype, v0, v1, v2, v3) VALUES ($1, $2, $3, $4, $5)',
          ['p', subject, object, action, effect]
        );
      }
      
      logger.info('Policies inserted directly into database successfully');
    } catch (error) {
      logger.error('Error inserting policies directly:', error);
      throw error;
    }
  }

  async safeSavePolicy() {
    try {
      // Check if the enforcer is in a filtered state
      const adapter = this.rbacEnforcer.getAdapter();
      if (adapter && typeof adapter.isFiltered === 'function') {
        try {
          const isFiltered = await adapter.isFiltered();
          if (isFiltered) {
            logger.warn('Enforcer is in filtered state, resetting and reloading policies');
            
            // Reset the filtered state
            if (adapter.resetFilteredState && typeof adapter.resetFilteredState === 'function') {
              await adapter.resetFilteredState();
            }
            
            // Reload policies from database to ensure clean state
            await this.rbacEnforcer.loadPolicy();
            
            logger.info('Filtered state reset and policies reloaded');
          }
        } catch (filterCheckError) {
          logger.warn('Could not check filtered state, proceeding with save:', filterCheckError.message);
        }
      }
      
      // Now try to save
      await this.rbacEnforcer.savePolicy();
      logger.debug('Policies saved successfully');
    } catch (error) {
      logger.error('Error saving policies with enforcer, trying to reload policies to reset state:', error);
      
      // If saving fails, try to reload policies to reset any corrupted state
      try {
        await this.rbacEnforcer.loadPolicy();
        logger.info('Policies reloaded after save failure');
      } catch (reloadError) {
        logger.error('Failed to reload policies after save failure:', reloadError);
        throw error; // Re-throw the original error
      }
    }
  }

  // Safe policy persistence method that avoids filtered policy issues
  async safePersistPolicy() {
    try {
      const adapter = this.rbacEnforcer.getAdapter();
      
      // If we have a custom adapter with direct database access, use it
      if (adapter && typeof adapter.persistPolicy === 'function') {
        await adapter.persistPolicy();
        logger.debug('Policy persisted through adapter successfully');
        return;
      }
      
      // Otherwise, try the standard save method
      await this.safeSavePolicy();
    } catch (error) {
      logger.error('Error persisting policy:', error);
      // Try to reload policies to reset state
      try {
        await this.rbacEnforcer.loadPolicy();
        logger.info('Policies reloaded after persistence failure');
      } catch (reloadError) {
        logger.error('Failed to reload policies after persistence failure:', reloadError);
        throw error;
      }
    }
  }

  // Method to safely reload policies and reset enforcer state
  async safeReloadPolicies() {
    try {
      logger.info('Safely reloading policies and resetting enforcer state...');
      
      const adapter = this.rbacEnforcer.getAdapter();
      if (adapter && typeof adapter.resetFilteredState === 'function') {
        await adapter.resetFilteredState();
        logger.debug('Adapter filtered state reset');
      }
      
      await this.rbacEnforcer.loadPolicy();
      logger.info('Policies reloaded successfully');
      
      // Clear cache after reload
      this.clearCache();
      
      return true;
    } catch (error) {
      logger.error('Error during safe policy reload:', error);
      return false;
    }
  }

  // Method to check and fix enforcer state before operations
  async ensureCleanEnforcerState() {
    try {
      logger.debug('Checking enforcer state...');
      
      const adapter = this.rbacEnforcer.getAdapter();
      if (adapter && typeof adapter.isFiltered === 'function') {
        const isFiltered = await adapter.isFiltered();
        if (isFiltered) {
          logger.warn('Enforcer is in filtered state, fixing...');
          await this.safeReloadPolicies();
          return true;
        }
      }
      
      logger.debug('Enforcer state is clean');
      return true;
    } catch (error) {
      logger.warn('Could not check enforcer state:', error.message);
      return false;
    }
  }
}

module.exports = new AuthorizationService();