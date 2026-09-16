#!/usr/bin/env node

const database = require('../config/database');
const logger = require('../utils/logger');
const authorizationService = require('../services/AuthorizationService');

async function runMigrations() {
  try {
    console.log('🚀 Starting database migration...');
    
    // Initialize database connection
    await database.initialize();
    console.log('✅ Database connection established');
    
    // Test connection
    const isHealthy = await database.testConnection();
    if (!isHealthy) {
      throw new Error('Database connection test failed');
    }
    console.log('✅ Database connection test passed');
    
    // Initialize authorization service (this will create initial policies)
    await authorizationService.initialize();
    console.log('✅ Authorization service initialized with policies');
    
    // Get statistics
    const stats = await authorizationService.getDatabaseStats();
    console.log('📊 Migration Statistics:');
    console.log(`   • RBAC Policies: ${stats.policies.rbac}`);
    console.log(`   • ABAC Policies: ${stats.policies.abac}`);
    console.log(`   • Total Policies: ${stats.policies.total}`);
    console.log(`   • Database Connection: ${stats.connection.connected ? 'Connected' : 'Disconnected'}`);
    
    // Verify some basic permissions
    console.log('\n🧪 Testing basic permissions...');
    
    const adminCanManageUsers = await authorizationService.enforceRBAC(
      'admin', 
      '/api/v1/users', 
      'GET'
    );
    console.log(`   • Admin can manage users: ${adminCanManageUsers ? 'YES' : 'NO'}`);
    
    const userCanAccessSystem = await authorizationService.enforceRBAC(
      'user', 
      '/api/v1/system', 
      'DELETE'
    );
    console.log(`   • User can delete system: ${userCanAccessSystem ? 'YES' : 'NO'}`);
    
    const superAdminCanDoEverything = await authorizationService.enforceRBAC(
      'super_admin', 
      '/api/v1/system', 
      'DELETE'
    );
    console.log(`   • Super admin can delete system: ${superAdminCanDoEverything ? 'YES' : 'NO'}`);
    
    console.log('\n🎉 Migration completed successfully!');
    console.log('\n📝 Next steps:');
    console.log('   1. Start the RBAC service: npm start');
    console.log('   2. Test the API: ./scripts/test-api.sh');
    console.log('   3. Integrate with your main backend');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    // Close database connection
    await database.close();
    process.exit(0);
  }
}

// Handle process signals
process.on('SIGINT', async () => {
  console.log('\n⚠️ Migration interrupted by user');
  await database.close();
  process.exit(1);
});

process.on('SIGTERM', async () => {
  console.log('\n⚠️ Migration terminated');
  await database.close();
  process.exit(1);
});

// Run migrations
if (require.main === module) {
  runMigrations();
}

module.exports = runMigrations;
