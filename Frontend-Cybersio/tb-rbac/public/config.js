window.config = {
  // RBAC Service Configuration
  rbacServiceUrl: 'http://192.168.0.19:3002',
  
  // API Endpoints
  apiEndpoints: {
    roles: '/api/v1/rbac/roles',
    users: '/api/v1/rbac/users',
    permissions: '/api/v1/rbac/permissions',
    policies: '/api/v1/rbac/policies',
    health: '/health'
  },
  
  // Application Configuration
  app: {
    name: 'RBAC Management',
    version: '1.0.0',
    environment: 'development'
  },
  
  // Feature Flags
  features: {
    enableAuditLogs: true,
    enableBulkOperations: true,
    enableAdvancedPermissions: true
  }
};

