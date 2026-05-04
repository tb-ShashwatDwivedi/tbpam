// Global test setup file
import { jest } from '@jest/globals';

// Global test configuration
global.console = {
  ...console,
  // Suppress console.log during tests unless needed for debugging
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Mock environment variables for testing
process.env.NODE_ENV = 'test';
process.env.SERVICE_ACCOUNT_USER = 'test_user';
process.env.SERVICE_ACCOUNT_PASSWORD = 'test_password';
process.env.PGHOST = 'localhost';
process.env.PGPORT = '5432';
process.env.PGDATABASE = 'test_db';
process.env.PGUSER = 'test_user';
process.env.PGPASSWORD = 'test_password';
process.env.DB_HOST = 'localhost';
process.env.DB_PORT = '5432';
process.env.DB_NAME = 'test_db';
process.env.DB_USER = 'test_user';
process.env.DB_PASSWORD = 'test_password';
process.env.TBPAM_CORE_USERNAME = 'test_guac_user';
process.env.TBPAM_CORE_PASSWORD = 'test_guac_password';

// Global beforeEach for all tests
beforeEach(() => {
  // Clear all mocks before each test
  jest.clearAllMocks();
});

// Global afterEach for all tests
afterEach(() => {
  // Clean up any test artifacts
  jest.restoreAllMocks();
});

// Global error handler for unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Helper functions for testing
global.testHelpers = {
  // Create mock request object
  createMockRequest: (overrides = {}) => ({
    body: {},
    params: {},
    query: {},
    headers: {},
    user: { id: 1, username: 'testuser' },
    ...overrides
  }),

  // Create mock response object
  createMockResponse: () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    res.send = jest.fn().mockReturnValue(res);
    res.end = jest.fn().mockReturnValue(res);
    return res;
  },

  // Create mock database query result
  createMockDbResult: (rows = [], rowCount = null) => ({
    rows,
    rowCount: rowCount ?? rows.length,
    command: 'SELECT',
    oid: null,
    fields: []
  }),

  // Wait for promises to resolve
  waitFor: (ms = 0) => new Promise(resolve => setTimeout(resolve, ms)),

  // Generate test data
  generateUser: (overrides = {}) => ({
    id: 1,
    username: 'testuser',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
    role: 'user',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  }),

  generateConnection: (overrides = {}) => ({
    id: 1,
    name: 'Test Connection',
    hostname: 'test.example.com',
    port: 22,
    protocol: 'ssh',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  })
};