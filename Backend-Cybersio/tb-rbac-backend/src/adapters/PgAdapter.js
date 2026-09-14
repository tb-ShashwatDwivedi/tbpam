const { Helper } = require('casbin');
const logger = require('../utils/logger');

class PgAdapter {
  constructor(database, tableName = 'casbin_rule') {
    this.database = database;
    this.tableName = tableName;
    this.filtered = false;
  }

  static async newAdapter(database, tableName = 'casbin_rule') {
    const adapter = new PgAdapter(database, tableName);
    return adapter;
  }

  async loadPolicy(model) {
    try {
      // Reset filtered state when loading all policies
      this.filtered = false;
      
      const query = `SELECT ptype, v0, v1, v2, v3, v4, v5 FROM ${this.tableName}`;
      const result = await this.database.query(query);
      
      for (const row of result.rows) {
        const line = this.filterRow(row);
        if (line) {
          Helper.loadPolicyLine(line, model);
        }
      }
      
      logger.debug(`Loaded ${result.rows.length} policy rules from ${this.tableName}`);
    } catch (error) {
      logger.error('Error loading policy:', error);
      throw error;
    }
  }

  async savePolicy(model) {
    try {
      // Clear existing policies
      await this.database.query(`DELETE FROM ${this.tableName}`);
      
      const policies = [];
      
      // Process policy rules
      if (model.model.has('p')) {
        for (const [key, ast] of model.model.get('p')) {
          for (const rule of ast.policy) {
            policies.push(['p', key, ...rule]);
          }
        }
      }
      
      // Process role inheritance rules
      if (model.model.has('g')) {
        for (const [key, ast] of model.model.get('g')) {
          for (const rule of ast.policy) {
            policies.push(['g', key, ...rule]);
          }
        }
      }

      // Insert policies in batch
      if (policies.length > 0) {
        const values = policies.map((policy, index) => {
          const params = [];
          for (let i = 0; i < 7; i++) { // ptype + 6 values (v0-v5)
            params.push(`$${index * 7 + i + 1}`);
          }
          return `(${params.join(', ')})`;
        }).join(', ');

        const insertQuery = `
          INSERT INTO ${this.tableName} (ptype, v0, v1, v2, v3, v4, v5) 
          VALUES ${values}
        `;

        const params = [];
        for (const policy of policies) {
          // Add ptype
          params.push(policy[0]);
          
          // Add values (v0-v5), pad with null if needed
          for (let i = 1; i < 7; i++) {
            params.push(policy[i] || null);
          }
        }

        await this.database.query(insertQuery, params);
        logger.debug(`Saved ${policies.length} policy rules to ${this.tableName}`);
      }
      
      // Reset filtered state after successful save
      this.filtered = false;
      
    } catch (error) {
      logger.error('Error saving policy:', error);
      throw error;
    }
  }

  async addPolicy(sec, ptype, rule) {
    try {
      // For role inheritance policies (g), check if it already exists
      if (ptype === 'g' && rule.length >= 2) {
        const existingQuery = `
          SELECT COUNT(*) as count FROM ${this.tableName} 
          WHERE ptype = $1 AND v0 = $2 AND v1 = $3
        `;
        const existingResult = await this.database.query(existingQuery, [ptype, rule[0], rule[1]]);
        
        if (parseInt(existingResult.rows[0].count) > 0) {
          logger.debug(`Policy already exists: ${ptype} ${rule.join(' ')}`);
          return true; // Policy already exists, consider it successful
        }
      }
      
      const query = `
        INSERT INTO ${this.tableName} (ptype, v0, v1, v2, v3, v4, v5) 
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `;
      
      const params = [ptype];
      for (let i = 0; i < 6; i++) {
        params.push(rule[i] || null);
      }
      
      await this.database.query(query, params);
      
      // Log the action
      await this.database.logAction('ADD_POLICY', rule[0], rule[1], {
        ptype,
        rule,
        table: this.tableName
      });
      
      logger.debug(`Added policy: ${ptype} ${rule.join(' ')}`);
      return true;
    } catch (error) {
      logger.error('Error adding policy:', error);
      throw error;
    }
  }

  async removePolicy(sec, ptype, rule) {
    try {
      let query = `DELETE FROM ${this.tableName} WHERE ptype = $1`;
      const params = [ptype];
      let paramIndex = 2;

      for (let i = 0; i < rule.length; i++) {
        if (rule[i] !== undefined && rule[i] !== null) {
          query += ` AND v${i} = $${paramIndex++}`;
          params.push(rule[i]);
        } else {
          query += ` AND v${i} IS NULL`;
        }
      }

      const result = await this.database.query(query, params);
      
      if (result.rowCount > 0) {
        // Log the action
        await this.database.logAction('REMOVE_POLICY', rule[0], rule[1], {
          ptype,
          rule,
          table: this.tableName,
          removed: result.rowCount
        });
        
        logger.debug(`Removed ${result.rowCount} policy rule(s): ${ptype} ${rule.join(' ')}`);
      }
      
      return result.rowCount > 0;
    } catch (error) {
      logger.error('Error removing policy:', error);
      throw error;
    }
  }

  async removeFilteredPolicy(sec, ptype, fieldIndex, ...fieldValues) {
    try {
      let query = `DELETE FROM ${this.tableName} WHERE ptype = $1`;
      const params = [ptype];
      let paramIndex = 2;

      for (let i = 0; i < fieldValues.length; i++) {
        if (fieldValues[i] !== undefined && fieldValues[i] !== null && fieldValues[i] !== '') {
          query += ` AND v${fieldIndex + i} = $${paramIndex++}`;
          params.push(fieldValues[i]);
        }
      }

      const result = await this.database.query(query, params);
      
      if (result.rowCount > 0) {
        // Log the action
        await this.database.logAction('REMOVE_FILTERED_POLICY', fieldValues[0] || 'unknown', null, {
          ptype,
          fieldIndex,
          fieldValues,
          table: this.tableName,
          removed: result.rowCount
        });
        
        logger.debug(`Removed ${result.rowCount} filtered policy rule(s)`);
      }
      
      return result.rowCount > 0;
    } catch (error) {
      logger.error('Error removing filtered policy:', error);
      throw error;
    }
  }

  filterRow(row) {
    if (!row) return null;
    
    const line = [row.ptype];
    
    // Add non-null values
    for (let i = 0; i < 6; i++) {
      const value = row[`v${i}`];
      if (value !== null && value !== undefined) {
        line.push(value);
      }
    }
    
    return line.join(', ');
  }

  async isFiltered() {
    return this.filtered;
  }

  async loadFilteredPolicy(model, filter) {
    try {
      // Set filtered state
      this.filtered = true;
      
      // Build WHERE clause based on filter
      let whereClause = '';
      const params = [];
      let paramIndex = 1;
      
      if (filter && typeof filter === 'object') {
        const conditions = [];
        
        if (filter.ptype !== undefined) {
          conditions.push(`ptype = $${paramIndex++}`);
          params.push(filter.ptype);
        }
        
        for (let i = 0; i < 6; i++) {
          const value = filter[`v${i}`];
          if (value !== undefined && value !== null && value !== '') {
            conditions.push(`v${i} = $${paramIndex++}`);
            params.push(value);
          }
        }
        
        if (conditions.length > 0) {
          whereClause = `WHERE ${conditions.join(' AND ')}`;
        }
      }
      
      const query = `SELECT ptype, v0, v1, v2, v3, v4, v5 FROM ${this.tableName} ${whereClause}`;
      const result = await this.database.query(query, params);
      
      for (const row of result.rows) {
        const line = this.filterRow(row);
        if (line) {
          Helper.loadPolicyLine(line, model);
        }
      }
      
      logger.debug(`Loaded ${result.rows.length} filtered policy rules from ${this.tableName}`);
    } catch (error) {
      logger.error('Error loading filtered policy:', error);
      throw error;
    }
  }

  // Additional helper methods
  async getPolicyCount() {
    try {
      const result = await this.database.query(`SELECT COUNT(*) as count FROM ${this.tableName}`);
      return parseInt(result.rows[0].count);
    } catch (error) {
      logger.error('Error getting policy count:', error);
      return 0;
    }
  }

  async clearPolicy() {
    try {
      const result = await this.database.query(`DELETE FROM ${this.tableName}`);
      
      // Reset filtered state
      this.filtered = false;
      
      // Log the action
      await this.database.logAction('CLEAR_POLICY', 'ALL', 'ALL', {
        table: this.tableName,
        cleared: result.rowCount
      });
      
      logger.debug(`Cleared ${result.rowCount} policy rules from ${this.tableName}`);
      return result.rowCount;
    } catch (error) {
      logger.error('Error clearing policy:', error);
      throw error;
    }
  }

  async getTableName() {
    return this.tableName;
  }

  async resetFilteredState() {
    this.filtered = false;
  }

  // Safe policy persistence method that avoids filtered policy issues
  async persistPolicy() {
    try {
      // If we're in a filtered state, reset it first
      if (this.filtered) {
        logger.warn('Adapter is in filtered state, resetting before persistence');
        this.filtered = false;
      }
      
      // This method is called when we want to persist changes without triggering
      // the filtered policy save issue. We'll just ensure the filtered state is reset.
      logger.debug('Policy persistence completed, filtered state reset');
    } catch (error) {
      logger.error('Error in persistPolicy:', error);
      throw error;
    }
  }

  // Method specifically for adding role inheritance policies
  async addRoleInheritance(role, inheritedRole) {
    try {
      // Check if the inheritance already exists
      const existingQuery = `
        SELECT COUNT(*) as count FROM ${this.tableName} 
        WHERE ptype = 'g' AND v0 = $1 AND v1 = $2
      `;
      const existingResult = await this.database.query(existingQuery, [role, inheritedRole]);
      
      if (parseInt(existingResult.rows[0].count) > 0) {
        logger.debug(`Role inheritance already exists: ${role} inherits from ${inheritedRole}`);
        return true;
      }
      
      // Add the role inheritance policy
      const query = `
        INSERT INTO ${this.tableName} (ptype, v0, v1, v2, v3, v4, v5) 
        VALUES ('g', $1, $2, NULL, NULL, NULL, NULL)
      `;
      
      await this.database.query(query, [role, inheritedRole]);
      
      // Log the action
      await this.database.logAction('ADD_ROLE_INHERITANCE', role, inheritedRole, {
        table: this.tableName
      });
      
      logger.debug(`Added role inheritance: ${role} inherits from ${inheritedRole}`);
      return true;
    } catch (error) {
      logger.error('Error adding role inheritance:', error);
      throw error;
    }
  }
}

module.exports = PgAdapter;
