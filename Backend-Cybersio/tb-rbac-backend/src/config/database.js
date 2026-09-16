const logger = require('../utils/logger');
const { getPrimaryDatabase, getSecondaryDatabase, updatePrimaryAndSecondary } = require('./ha_config');

// Load environment variables directly from .env
require('dotenv').config();

class Database {
  constructor() {
    this.primaryPool = null;
    this.secondaryPool = null;
    this.isConnected = false;
  }

  async initialize() {
    try {
      await updatePrimaryAndSecondary();
      this.primaryPool = await getPrimaryDatabase();
      this.secondaryPool = await getSecondaryDatabase();

      // Test primary connection
      const client = await this.primaryPool.connect();
      await client.query('SELECT NOW()');
      client.release();

      this.isConnected = true;
      logger.info('HA PostgreSQL pools established successfully');
      
      // Initialize database schema
      await this.initializeSchema();
      
      return this.primaryPool;
    } catch (error) {
      logger.error('Failed to initialize database:', error);
      throw error;
    }
  }

  async initializeSchema() {
    try {
      // Always run schema changes on primary
      const client = await this.primaryPool.connect();
      
      // Create Casbin policy table for RBAC
      await client.query(`
        CREATE TABLE IF NOT EXISTS casbin_rule (
          id SERIAL PRIMARY KEY,
          ptype VARCHAR(255) NOT NULL,
          v0 VARCHAR(255),
          v1 VARCHAR(255),
          v2 VARCHAR(255),
          v3 VARCHAR(255),
          v4 VARCHAR(255),
          v5 VARCHAR(255),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indexes for better performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_ptype ON casbin_rule(ptype);
      `);
      await client.query(` 
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_v0 ON casbin_rule(v0);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_v1 ON casbin_rule(v1);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_ptype_v0 ON casbin_rule(ptype, v0);
      `);

      // Create separate table for ABAC rules
      await client.query(`
        CREATE TABLE IF NOT EXISTS casbin_abac_rule (
          id SERIAL PRIMARY KEY,
          ptype VARCHAR(255) NOT NULL,
          v0 VARCHAR(255),
          v1 VARCHAR(255),
          v2 VARCHAR(255),
          v3 VARCHAR(255),
          v4 VARCHAR(255),
          v5 VARCHAR(255),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indexes for ABAC table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_abac_rule_ptype ON casbin_abac_rule(ptype);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_abac_rule_v0 ON casbin_abac_rule(v0);
      `);

      // Create roles table for extended role management
      await client.query(`
        CREATE TABLE IF NOT EXISTS roles (
          id SERIAL PRIMARY KEY,
          role_name VARCHAR(255) UNIQUE NOT NULL,
          product JSONB,
          status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
          description TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      ` );

      //CREATE PERMISSION SCHEMA
      await client.query( 
        `CREATE TABLE IF NOT EXISTS permissions (
        id SERIAL PRIMARY KEY,
        permission_name VARCHAR(255) UNIQUE NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
       )`
      )

      // Map catalog permissions to roles (by role id and permission id)
      await client.query(`
        CREATE TABLE IF NOT EXISTS role_perms_mappings (
          role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
          perm_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (role_id, perm_id)
        )
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_role_perms_mappings_perm_id ON role_perms_mappings(perm_id)
      `);

      // External identity (e.g. IdP subject) mapped to internal role id
      await client.query(`
        CREATE TABLE IF NOT EXISTS external_user_role_mappings (
          id SERIAL PRIMARY KEY,
          external_user_id VARCHAR(512) NOT NULL,
          role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (external_user_id, role_id)
        )
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_external_user_role_external_id
        ON external_user_role_mappings(external_user_id)
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_external_user_role_role_id
        ON external_user_role_mappings(role_id)
      `);

      // SSO users (Keycloak) — realm-scoped role assignments (separate from local external_user_role_mappings)
      await client.query(`
        CREATE TABLE IF NOT EXISTS sso_user_role_mappings (
          id SERIAL PRIMARY KEY,
          sso_user_id VARCHAR(512) NOT NULL,
          realm VARCHAR(255) NOT NULL,
          keycloak_id VARCHAR(255),
          username VARCHAR(255),
          role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (realm, sso_user_id, role_id)
        )
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_sso_user_role_mappings_realm
        ON sso_user_role_mappings(realm)
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_sso_user_role_mappings_sso_user
        ON sso_user_role_mappings(sso_user_id)
      `);

      // Best-effort upgrades for databases created before constraints/columns existed
      await client.query(`
        ALTER TABLE role_perms_mappings
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      `);
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'role_perms_mappings_pkey'
              AND conrelid = 'role_perms_mappings'::regclass
          ) THEN
            BEGIN
              ALTER TABLE role_perms_mappings ADD CONSTRAINT role_perms_mappings_pkey PRIMARY KEY (role_id, perm_id);
            EXCEPTION
              WHEN duplicate_object THEN NULL;
              WHEN unique_violation THEN NULL;
            END;
          END IF;
        END $$
      `);

      // Create indexes for roles table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_role_name ON roles(role_name);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_product ON roles USING GIN (product);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_status ON roles(status);
      `);

      // Create audit log table for tracking permission changes
      await client.query(`
        CREATE TABLE IF NOT EXISTS rbac_audit_log (
          id SERIAL PRIMARY KEY,
          action VARCHAR(100) NOT NULL,
          subject VARCHAR(255),
          object VARCHAR(255),
          details JSONB,
          performed_by VARCHAR(255),
          performed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          ip_address INET,
          user_agent TEXT
        )
      `);

      // Create index on audit log
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_rbac_audit_log_performed_at ON rbac_audit_log(performed_at);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_rbac_audit_log_subject ON rbac_audit_log(subject);
      `);

      // Rename legacy catalog permission names → canonical cyb.* / tbiam.* / deployer / approver
      await this.migrateCatalogPermissionNames(client);

      // Default catalog seed: permissions, TB PAM default role, map cyb.user → tbpamadmin (idempotent)
      await client.query(`
        INSERT INTO permissions (permission_name, description)
        VALUES
          ('cyb.admin', 'CyberSIO platform admin'),
          ('cyb.manager', 'CyberSIO platform manager'),
          ('cyb.user', 'CyberSIO platform user'),
          ('tbiam.admin', 'TB IAM admin console (/iam)'),
          ('tbiam.manager', 'TB IAM manager (/iamuser grant access)'),
          ('tbiam.user', 'TB IAM end user (/iamuser)'),
          ('deployer', 'Patch deployment capabilities'),
          ('approver', 'Patch approval workflows'),
          ('super_admin', 'cybersio super admin')
        ON CONFLICT (permission_name) DO UPDATE SET
          description = EXCLUDED.description,
          updated_at = CURRENT_TIMESTAMP
      `);
      // Catalog roles: insert row without product; default product only when column is empty.
      await this.seedCatalogRoleRow(client, {
        roleName: 'tbpamadmin',
        status: 'active',
        description: 'Default TB PAM catalog role',
        defaultProduct: [{ label: 'tbpam', value: 'tbpam' }]
      });
      await client.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        SELECT r.id, p.id
        FROM roles r
        INNER JOIN permissions p ON p.permission_name = 'cyb.user'
        WHERE r.role_name = 'tbpamadmin'
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `);

      // TB IAM catalog: base roles (numbered variants created on sync)
      const tbiamProduct = [{ label: 'tbiam', value: 'tbiam' }];
      for (const row of [
        { roleName: 'tbiam-admin', description: 'TB IAM admin — /iam console' },
        { roleName: 'tbiam-manager', description: 'TB IAM manager — /iamuser' },
        { roleName: 'tbiam-user', description: 'TB IAM end user — /iamuser' }
      ]) {
        await this.seedCatalogRoleRow(client, {
          roleName: row.roleName,
          status: 'active',
          description: row.description,
          defaultProduct: tbiamProduct
        });
      }
      await client.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        SELECT r.id, p.id
        FROM roles r
        INNER JOIN permissions p ON (
          (r.role_name = 'tbiam-admin' AND p.permission_name IN ('tbiam.admin', 'cyb.admin'))
          OR (r.role_name = 'tbiam-manager' AND p.permission_name = 'tbiam.manager')
          OR (r.role_name = 'tbiam-user' AND p.permission_name = 'tbiam.user')
        )
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `);

      // Ensure tbiam-admin always has platform + IAM admin catalog perms (additive; never touches product).
      await this.ensureTbiamAdminCatalogDefaults(client);

      logger.info('Default TB PAM and TB IAM catalog roles seeded (idempotent)');

      // CyberSIO platform roles (Add User UI / dropdown-roles)
      const cybersioProduct = JSON.stringify([{ label: 'cybersio', value: 'cybersio' }]);
      await client.query(`
        INSERT INTO roles (role_name, product, status, description)
        VALUES
          ('admin', $1::jsonb, 'active', 'CyberSIO platform admin'),
          ('user', $1::jsonb, 'active', 'CyberSIO platform user'),
          ('super_admin', $1::jsonb, 'active', 'CyberSIO super admin'),
          ('super_user', $1::jsonb, 'active', 'CyberSIO super user')
        ON CONFLICT (role_name) DO UPDATE SET
          status = EXCLUDED.status,
          updated_at = CURRENT_TIMESTAMP
      `, [cybersioProduct]);

      client.release();
      logger.info('Database schema initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize database schema:', error);
      throw error;
    }
  }

  /**
   * Idempotent rename of legacy catalog permission_name values.
   * Preserves role_perms_mappings via stable perm_id (UPDATE on permissions row).
   */
  async migrateCatalogPermissionNames(client) {
    const renames = [
      ['cyb-admin', 'cyb.admin'],
      ['cyb_admin', 'cyb.admin'],
      ['cyb-user', 'cyb.user'],
      ['cyb_user', 'cyb.user'],
      ['cyb-manager', 'cyb.manager'],
      ['cyb_manager', 'cyb.manager'],
      ['tbiam-admin', 'tbiam.admin'],
      ['tbiam_admin', 'tbiam.admin'],
      ['tbiam-manager', 'tbiam.manager'],
      ['tbiam_manager', 'tbiam.manager'],
      ['tbiam-user', 'tbiam.user'],
      ['tbiam_user', 'tbiam.user'],
      ['patch_deployer', 'deployer'],
      ['patch-deployer', 'deployer'],
      ['patch deployer', 'deployer']
    ];

    for (const [oldName, newName] of renames) {
      const existing = await client.query(
        `SELECT id FROM permissions WHERE permission_name = $1`,
        [oldName]
      );
      if (!existing.rows.length) continue;

      const target = await client.query(
        `SELECT id FROM permissions WHERE permission_name = $1`,
        [newName]
      );
      if (target.rows.length) {
        const oldId = existing.rows[0].id;
        const newId = target.rows[0].id;
        await client.query(
          `
            INSERT INTO role_perms_mappings (role_id, perm_id)
            SELECT rpm.role_id, $2
            FROM role_perms_mappings rpm
            WHERE rpm.perm_id = $1
            ON CONFLICT (role_id, perm_id) DO NOTHING
          `,
          [oldId, newId]
        );
        await client.query(`DELETE FROM permissions WHERE id = $1`, [oldId]);
        logger.info('Merged legacy catalog permission into canonical name', {
          oldName,
          newName
        });
        continue;
      }

      await client.query(
        `
          UPDATE permissions
          SET permission_name = $2, updated_at = CURRENT_TIMESTAMP
          WHERE permission_name = $1
        `,
        [oldName, newName]
      );
      logger.info('Renamed catalog permission', { oldName, newName });
    }
  }

  /**
   * Insert catalog role if missing. Default product is applied only when product is NULL/empty.
   */
  async seedCatalogRoleRow(client, { roleName, status, description, defaultProduct }) {
    await client.query(
      `
        INSERT INTO roles (role_name, status, description)
        VALUES ($1, $2, $3)
        ON CONFLICT (role_name) DO NOTHING
      `,
      [roleName, status, description]
    );

    if (!defaultProduct) return;

    await client.query(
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
      [JSON.stringify(defaultProduct), roleName]
    );
  }

  /**
   * Idempotent: ensure tbiam-admin has cyb.admin + tbiam.admin. Never modifies product column.
   */
  async ensureTbiamAdminCatalogDefaults(client = null) {
    const ownedClient = !client;
    const dbClient = client || (await this.primaryPool.connect());
    try {
      await dbClient.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        SELECT r.id, p.id
        FROM roles r
        INNER JOIN permissions p ON p.permission_name IN ('tbiam.admin', 'cyb.admin')
        WHERE r.role_name = 'tbiam-admin'
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `);
    } finally {
      if (ownedClient) {
        dbClient.release();
      }
    }
  }

  async testConnection() {
    try {
      if (!this.primaryPool) {
        return false;
      }
      
      const client = await this.primaryPool.connect();
      const result = await client.query('SELECT 1 as connected');
      client.release();
      
      return result.rows.length > 0;
    } catch (error) {
      logger.error('Database connection test failed:', error);
      return false;
    }
  }

  async query(text, params = [], options = {}) {
    const start = Date.now();
    const { isWrite = false, readFromPrimary = false } = options;

    let pool;
    let client;

    try {
      pool = isWrite || readFromPrimary
        ? await getPrimaryDatabase()
        : await getSecondaryDatabase();

      if (!pool) {
        throw new Error('Database pool is not available');
      }

      if (Array.isArray(params) && params.length > 100) {
        client = await pool.connect();
        const res = await client.query(text, params);
        client.release();
        const duration = Date.now() - start;
        if (duration > 1000) {
          logger.warn(`Slow query detected: ${duration}ms`, {
            query: text.substring(0, 100) + '...',
            operation: isWrite ? 'write' : (readFromPrimary ? 'read-primary' : 'read')
          });
        }
        return res;
      }

      const res = await pool.query(text, params);
      const duration = Date.now() - start;
      if (duration > 1000) {
        logger.warn(`Slow query detected: ${duration}ms`, {
          query: text.substring(0, 100) + '...',
          operation: isWrite ? 'write' : (readFromPrimary ? 'read-primary' : 'read')
        });
      }
      return res;

    } catch (error) {
      if (client) {
        client.release();
      }

      logger.error('Query error', {
        text: text.substring(0, 200) + '...',
        error: error.message,
        operation: isWrite ? 'write' : (readFromPrimary ? 'read-primary' : 'read'),
        paramCount: Array.isArray(params) ? params.length : 0
      });

      if (
        error.message.includes('too many clients') ||
        error.message.includes('connection') ||
        error.code === 'ECONNRESET'
      ) {
        logger.info('Attempting to refresh database connections due to connection error');
        await updatePrimaryAndSecondary();

        try {
          pool = isWrite || readFromPrimary
            ? await getPrimaryDatabase()
            : await getSecondaryDatabase();
          if (!pool) {
            throw new Error('Database pool is still not available after refresh');
          }

          const res = await pool.query(text, params);
          logger.info('Query succeeded after connection refresh');
          return res;
        } catch (retryError) {
          logger.error('Query failed after connection refresh', {
            error: retryError.message,
            query: text.substring(0, 100) + '...'
          });
          throw retryError;
        }
      } else {
        throw error;
      }
    }
  }

  async getClient(readOnly = false) {
    const pool = readOnly && this.secondaryPool ? this.secondaryPool : this.primaryPool;
    return await pool.connect();
  }

  async logAction(action, subject, object, details = {}, performedBy = null, ipAddress = null, userAgent = null) {
    try {
      await this.query(`
        INSERT INTO rbac_audit_log (action, subject, object, details, performed_by, ip_address, user_agent)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [action, subject, object, JSON.stringify(details), performedBy, ipAddress, userAgent], { isWrite: true });
    } catch (error) {
      logger.error('Failed to log audit action:', error);
      // Don't throw error for audit logging failures
    }
  }

  async getAuditLogs(limit = 100, offset = 0, filters = {}) {
    try {
      let query = 'SELECT * FROM rbac_audit_log';
      let params = [];
      let whereConditions = [];
      let paramIndex = 1;

      if (filters.subject) {
        whereConditions.push(`subject = $${paramIndex++}`);
        params.push(filters.subject);
      }

      if (filters.action) {
        whereConditions.push(`action = $${paramIndex++}`);
        params.push(filters.action);
      }

      if (filters.dateFrom) {
        whereConditions.push(`performed_at >= $${paramIndex++}`);
        params.push(filters.dateFrom);
      }

      if (filters.dateTo) {
        whereConditions.push(`performed_at <= $${paramIndex++}`);
        params.push(filters.dateTo);
      }

      if (whereConditions.length > 0) {
        query += ' WHERE ' + whereConditions.join(' AND ');
      }

      query += ` ORDER BY performed_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
      params.push(limit, offset);

      const result = await this.query(query, params);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get audit logs:', error);
      return [];
    }
  }

  async close() {
    try {
      const pools = [this.primaryPool, this.secondaryPool].filter(Boolean);
      for (const pool of pools) {
        try {
          await pool.end();
        } catch (e) {
          logger.error('Error closing pool:', e);
        }
      }
      this.primaryPool = null;
      this.secondaryPool = null;
      this.isConnected = false;
      logger.info('Database connection pools closed');
    } catch (error) {
      logger.error('Error closing database connection:', error);
    }
  }

  // Role management methods
  async createRole(roleName, product = null, status = 'active', description = null) {
    try {
      // Convert product to array if it's a string
      let productArray = product;
      if (typeof product === 'string') {
        productArray = [product];
      } else if (Array.isArray(product)) {
        productArray = product;
      } else if (product === null || product === undefined) {
        productArray = null;
      }

      const result = await this.query(`
        INSERT INTO roles (role_name, product, status, description)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `, [roleName, productArray ? JSON.stringify(productArray) : null, status, description], { isWrite: true });
      
      // Product field is already parsed by PostgreSQL JSONB type
      // No need to parse it again
      
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to create role:', error);
      throw error;
    }
  }

  async getRole(roleName) {
    try {
      const result = await this.query(`
        SELECT * FROM roles WHERE role_name = $1
      `, [roleName], { readFromPrimary: true });
      
      // Product field is already parsed by PostgreSQL JSONB type
      // No need to parse it again
      
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get role:', error);
      throw error;
    }
  }

  async getAllRoles(filters = {}) {
    try {
      let query = 'SELECT * FROM roles';
      let params = [];
      let whereConditions = [];
      let paramIndex = 1;

      // Exclude reserved super admin role from general listings.
      whereConditions.push(`role_name != $${paramIndex++}`);
      params.push('super_admin');

      if (filters.product) {
        // Handle both string and array product filters
        let productFilter = filters.product;
        if (typeof productFilter === 'string') {
          productFilter = [productFilter];
        }
        
        if (Array.isArray(productFilter) && productFilter.length > 0) {
          // Use JSONB contains operator to check if any of the filter products exist in the role's product array
          whereConditions.push(`product ?| $${paramIndex++}`);
          params.push(productFilter);
        }
      }

      if (filters.status) {
        whereConditions.push(`status = $${paramIndex++}`);
        params.push(filters.status);
      }

      if (whereConditions.length > 0) {
        query += ' WHERE ' + whereConditions.join(' AND ');
      }
      
      query += ' ORDER BY role_name';

      const result = await this.query(query, params, { readFromPrimary: true });
      
      // Product fields are already parsed by PostgreSQL JSONB type
      // No need to parse them again
      
      return result.rows;
    } catch (error) {
      logger.error('Failed to get all roles:', error);
      throw error;
    }
  }

  async updateRole(roleName, updates) {
    try {
      const allowedFields = ['product', 'status', 'description'];
      const setClause = [];
      const params = [];
      let paramIndex = 1;

      for (const [key, value] of Object.entries(updates)) {
        if (allowedFields.includes(key)) {
          if (key === 'product') {
            let productArray = value;
            if (typeof value === 'string') {
              productArray = [{ label: value, value }];
            } else if (Array.isArray(value)) {
              productArray = value
                .map((p) => {
                  if (typeof p === 'string') {
                    return { label: p, value: p };
                  }
                  if (p && typeof p === 'object') {
                    const v = p.value != null ? String(p.value) : String(p.label || '');
                    const l = p.label != null ? String(p.label) : v;
                    return v ? { label: l, value: v } : null;
                  }
                  return null;
                })
                .filter(Boolean);
            } else if (value === null || value === undefined) {
              productArray = null;
            }
            setClause.push(`${key} = $${paramIndex++}`);
            params.push(productArray && productArray.length > 0 ? JSON.stringify(productArray) : null);
          } else {
            setClause.push(`${key} = $${paramIndex++}`);
            params.push(value);
          }
        }
      }

      if (setClause.length === 0) {
        throw new Error('No valid fields to update');
      }

      setClause.push(`updated_at = CURRENT_TIMESTAMP`);
      params.push(roleName);

      const result = await this.query(`
        UPDATE roles 
        SET ${setClause.join(', ')}
        WHERE role_name = $${paramIndex}
        RETURNING *
      `, params, { isWrite: true });

      // Product field is already parsed by PostgreSQL JSONB type
      // No need to parse it again

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to update role:', error);
      throw error;
    }
  }

  async deleteRole(roleName) {
    try {
      const result = await this.query(`
        DELETE FROM roles WHERE role_name = $1 RETURNING *
      `, [roleName], { isWrite: true });
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to delete role:', error);
      throw error;
    }
  }

  async getRoleById(roleId) {
    try {
      const result = await this.query(`
        SELECT * FROM roles WHERE id = $1
      `, [roleId], { readFromPrimary: true });
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get role by id:', error);
      throw error;
    }
  }

  async getRoleByNameInsensitive(roleName) {
    try {
      const result = await this.query(
        `SELECT * FROM roles WHERE LOWER(role_name) = LOWER($1) LIMIT 1`,
        [roleName],
        { readFromPrimary: true }
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get role by name:', error);
      throw error;
    }
  }

  // Catalog permissions table (distinct from Casbin policy tuples)
  async createPermission(permissionName, description = null) {
    const result = await this.query(
      `
        INSERT INTO permissions (permission_name, description)
        VALUES ($1, $2)
        RETURNING *
      `,
      [permissionName, description],
      { isWrite: true }
    );
    return result.rows[0];
  }

  async getPermissionById(id) {
    const result = await this.query(`SELECT * FROM permissions WHERE id = $1`, [id]);
    return result.rows[0] || null;
  }

  async getPermissionByName(permissionName) {
    const result = await this.query(
      `SELECT * FROM permissions WHERE permission_name = $1`,
      [permissionName]
    );
    return result.rows[0] || null;
  }

  async listPermissions({ search, limit = 200, offset = 0 } = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
    let query = `SELECT * FROM permissions`;
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      query += ` WHERE permission_name ILIKE $1 OR description ILIKE $1`;
    }
    const limPlaceholder = `$${params.length + 1}`;
    const offPlaceholder = `$${params.length + 2}`;
    params.push(safeLimit, safeOffset);
    query += ` ORDER BY permission_name LIMIT ${limPlaceholder} OFFSET ${offPlaceholder}`;
    const result = await this.query(query, params);
    return result.rows;
  }

  async updatePermission(id, updates) {
    const allowed = ['permission_name', 'description'];
    const setClause = [];
    const params = [];
    let i = 1;
    for (const [key, value] of Object.entries(updates)) {
      if (!allowed.includes(key)) continue;
      setClause.push(`${key} = $${i++}`);
      params.push(value);
    }
    if (setClause.length === 0) {
      throw new Error('No valid fields to update');
    }
    setClause.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);
    const result = await this.query(
      `
        UPDATE permissions SET ${setClause.join(', ')}
        WHERE id = $${i}
        RETURNING *
      `,
      params,
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  async deletePermission(id) {
    const result = await this.query(
      `DELETE FROM permissions WHERE id = $1 RETURNING *`,
      [id],
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  async addRolePermissionMapping(roleId, permId) {
    await this.query(
      `
        INSERT INTO role_perms_mappings (role_id, perm_id)
        VALUES ($1, $2)
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `,
      [roleId, permId],
      { isWrite: true }
    );
  }

  async removeRolePermissionMapping(roleId, permId) {
    const result = await this.query(
      `DELETE FROM role_perms_mappings WHERE role_id = $1 AND perm_id = $2 RETURNING *`,
      [roleId, permId],
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  async setRolePermissionMappings(roleId, permIds) {
    const client = await this.getClient(false);
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM role_perms_mappings WHERE role_id = $1`, [roleId]);
      for (const permId of permIds) {
        await client.query(
          `INSERT INTO role_perms_mappings (role_id, perm_id) VALUES ($1, $2)`,
          [roleId, permId]
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async listPermissionsForRole(roleId) {
    const result = await this.query(
      `
        SELECT p.*
        FROM permissions p
        INNER JOIN role_perms_mappings m ON m.perm_id = p.id
        WHERE m.role_id = $1
        ORDER BY p.permission_name
      `,
      [roleId]
    );
    return result.rows;
  }

  /**
   * Catalog permission ids per role (role_perms_mappings + permissions).
   * @param {number[]} roleIds
   * @returns {Promise<Map<number, number[]>>}
   */
  async listPermissionIdsByRoleIds(roleIds) {
    const map = new Map();
    if (!roleIds || roleIds.length === 0) {
      return map;
    }
    const result = await this.query(
      `
        SELECT m.role_id, m.perm_id
        FROM role_perms_mappings m
        INNER JOIN permissions p ON p.id = m.perm_id
        WHERE m.role_id = ANY($1::int[])
        ORDER BY m.role_id, p.permission_name
      `,
      [roleIds]
    );
    for (const row of result.rows) {
      if (!map.has(row.role_id)) map.set(row.role_id, []);
      map.get(row.role_id).push(row.perm_id);
    }
    return map;
  }

  async addExternalUserRole(externalUserId, roleId) {
    const result = await this.query(
      `
        INSERT INTO external_user_role_mappings (external_user_id, role_id)
        VALUES ($1, $2)
        ON CONFLICT (external_user_id, role_id) DO NOTHING
        RETURNING *
      `,
      [externalUserId, roleId],
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  async removeExternalUserRole(externalUserId, roleId) {
    const result = await this.query(
      `
        DELETE FROM external_user_role_mappings
        WHERE external_user_id = $1 AND role_id = $2
        RETURNING *
      `,
      [externalUserId, roleId],
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  async listExternalUserRoles(externalUserId) {
    const result = await this.query(
      `
        SELECT m.id AS mapping_id, m.external_user_id, m.role_id, m.created_at,
               r.role_name, r.status, r.description
        FROM external_user_role_mappings m
        INNER JOIN roles r ON r.id = m.role_id
        WHERE m.external_user_id = $1
        ORDER BY r.role_name
      `,
      [externalUserId]
    );
    return result.rows;
  }

  /**
   * Flat rows for one external user: each mapping × permission row (LEFT JOIN permissions).
   */
  async getExternalUserProfileDetailRows(externalUserId) {
    const result = await this.query(
      `
        SELECT
          m.id AS mapping_id,
          m.external_user_id,
          m.role_id,
          m.created_at AS mapping_created_at,
          r.role_name,
          r.product,
          r.status AS role_status,
          r.description AS role_description,
          p.id AS permission_id,
          p.permission_name,
          p.description AS permission_description
        FROM external_user_role_mappings m
        INNER JOIN roles r ON r.id = m.role_id
        LEFT JOIN role_perms_mappings rpm ON rpm.role_id = r.id
        LEFT JOIN permissions p ON p.id = rpm.perm_id
        WHERE m.external_user_id = $1
        ORDER BY m.id, p.permission_name NULLS LAST
      `,
      [externalUserId]
    );
    return result.rows;
  }

  async createExternalUserRoleMappingStrict(externalUserId, roleId) {
    const result = await this.query(
      `
        INSERT INTO external_user_role_mappings (external_user_id, role_id)
        VALUES ($1, $2)
        RETURNING *
      `,
      [externalUserId, roleId],
      { isWrite: true }
    );
    return result.rows[0];
  }

  async getExternalUserRoleMappingById(id) {
    const result = await this.query(
      `
        SELECT m.id, m.external_user_id, m.role_id, m.created_at,
               r.role_name, r.status AS role_status, r.description AS role_description
        FROM external_user_role_mappings m
        INNER JOIN roles r ON r.id = m.role_id
        WHERE m.id = $1
      `,
      [id]
    );
    return result.rows[0] || null;
  }

  async listExternalUserRoleMappings({ external_user_id, role_id, limit = 200, offset = 0 } = {}) {
    const params = [];
    const where = [];
    let i = 1;
    if (external_user_id !== undefined && external_user_id !== null && String(external_user_id).length > 0) {
      where.push(`m.external_user_id = $${i++}`);
      params.push(external_user_id);
    }
    if (role_id !== undefined && role_id !== null && String(role_id).length > 0) {
      const rid = parseInt(role_id, 10);
      if (!Number.isNaN(rid)) {
        where.push(`m.role_id = $${i++}`);
        params.push(rid);
      }
    }
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
    let sql = `
      SELECT m.id, m.external_user_id, m.role_id, m.created_at,
             r.role_name, r.status AS role_status, r.description AS role_description
      FROM external_user_role_mappings m
      INNER JOIN roles r ON r.id = m.role_id
    `;
    if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
    sql += ` ORDER BY m.created_at DESC, m.id DESC LIMIT $${i++} OFFSET $${i++}`;
    params.push(safeLimit, safeOffset);
    const result = await this.query(sql, params);
    return result.rows;
  }

  async updateExternalUserRoleMapping(id, updates) {
    const allowed = ['external_user_id', 'role_id'];
    const setClause = [];
    const params = [];
    let idx = 1;
    for (const key of allowed) {
      if (updates[key] !== undefined) {
        setClause.push(`${key} = $${idx++}`);
        params.push(updates[key]);
      }
    }
    if (setClause.length === 0) {
      throw new Error('No valid fields to update');
    }
    params.push(id);
    const result = await this.query(
      `
        UPDATE external_user_role_mappings
        SET ${setClause.join(', ')}
        WHERE id = $${idx}
        RETURNING id
      `,
      params,
      { isWrite: true }
    );
    if (!result.rows[0]) return null;
    return this.getExternalUserRoleMappingById(id);
  }

  async deleteExternalUserRoleMappingById(id) {
    const result = await this.query(
      `DELETE FROM external_user_role_mappings WHERE id = $1 RETURNING *`,
      [id],
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  /**
   * Change catalog role for a mapping identified by (external_user_id, current role_id).
   * @returns {Promise<object|null>} updated row (no join) or null if no row matched
   */
  async updateExternalUserRoleMappingNewRole(externalUserId, currentRoleId, newRoleId) {
    const result = await this.query(
      `
        UPDATE external_user_role_mappings
        SET role_id = $1
        WHERE external_user_id = $2 AND role_id = $3
        RETURNING *
      `,
      [newRoleId, externalUserId, currentRoleId],
      { isWrite: true }
    );
    return result.rows[0] || null;
  }

  async listSsoUserRoleMappings({ sso_user_id, realm, limit = 200, offset = 0 } = {}) {
    const params = [];
    const where = [];
    let i = 1;
    if (sso_user_id) {
      where.push(`m.sso_user_id = $${i++}`);
      params.push(String(sso_user_id));
    }
    if (realm) {
      where.push(`m.realm = $${i++}`);
      params.push(String(realm));
    }
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await this.query(
      `
        SELECT m.id, m.sso_user_id, m.realm, m.keycloak_id, m.username, m.role_id, m.created_at,
               r.role_name, r.status AS role_status, r.description AS role_description
        FROM sso_user_role_mappings m
        INNER JOIN roles r ON r.id = m.role_id
        ${whereSql}
        ORDER BY m.created_at DESC
        LIMIT $${i++} OFFSET $${i++}
      `,
      [...params, safeLimit, safeOffset]
    );
    return result.rows;
  }

  async getSsoUserProfileDetailRows(ssoUserId, realm) {
    const result = await this.query(
      `
        SELECT
          m.id AS mapping_id,
          m.sso_user_id,
          m.realm,
          m.keycloak_id,
          m.username,
          m.role_id,
          m.created_at AS mapping_created_at,
          r.role_name,
          r.product,
          r.status AS role_status,
          r.description AS role_description,
          p.id AS permission_id,
          p.permission_name,
          p.description AS permission_description
        FROM sso_user_role_mappings m
        INNER JOIN roles r ON r.id = m.role_id
        LEFT JOIN role_perms_mappings rpm ON rpm.role_id = r.id
        LEFT JOIN permissions p ON p.id = rpm.perm_id
        WHERE m.sso_user_id = $1 AND m.realm = $2
        ORDER BY m.id, p.permission_name NULLS LAST
      `,
      [ssoUserId, realm]
    );
    return result.rows;
  }

  async deleteSsoUserRoleMappingsExcept(ssoUserId, realm, keepRoleIds = []) {
    const ids = (Array.isArray(keepRoleIds) ? keepRoleIds : [])
      .map((id) => parseInt(id, 10))
      .filter((id) => !Number.isNaN(id));
    if (ids.length === 0) {
      await this.query(
        `DELETE FROM sso_user_role_mappings WHERE sso_user_id = $1 AND realm = $2`,
        [ssoUserId, realm],
        { isWrite: true }
      );
      return;
    }
    await this.query(
      `DELETE FROM sso_user_role_mappings
       WHERE sso_user_id = $1 AND realm = $2 AND role_id <> ALL($3::int[])`,
      [ssoUserId, realm, ids],
      { isWrite: true }
    );
  }

  async upsertSsoUserRoleMapping({ sso_user_id, realm, keycloak_id, username, role_id }) {
    const result = await this.query(
      `
        INSERT INTO sso_user_role_mappings (sso_user_id, realm, keycloak_id, username, role_id)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (realm, sso_user_id, role_id)
        DO UPDATE SET
          keycloak_id = COALESCE(EXCLUDED.keycloak_id, sso_user_role_mappings.keycloak_id),
          username = COALESCE(EXCLUDED.username, sso_user_role_mappings.username)
        RETURNING *
      `,
      [sso_user_id, realm, keycloak_id || null, username || null, role_id],
      { isWrite: true }
    );
    return result.rows[0];
  }

  getConnectionInfo() {
    return {
      host: this.primaryPool?.options?.host || process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT, 10) || 5432,
      database: process.env.DB_NAME || 'rbac_service',
      user: process.env.DB_USER || 'postgres',
      connected: this.isConnected,
      totalConnections: this.primaryPool ? this.primaryPool.totalCount : 0,
      idleConnections: this.primaryPool ? this.primaryPool.idleCount : 0,
      waitingConnections: this.primaryPool ? this.primaryPool.waitingCount : 0,
      secondaryHost: this.secondaryPool?.options?.host || null,
      secondaryTotalConnections: this.secondaryPool ? this.secondaryPool.totalCount : 0,
      secondaryIdleConnections: this.secondaryPool ? this.secondaryPool.idleCount : 0,
      secondaryWaitingConnections: this.secondaryPool ? this.secondaryPool.waitingCount : 0
    };
  }
}

// Create singleton instance
const database = new Database();

module.exports = database;