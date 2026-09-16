jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

jest.mock('../database/db', () => ({
  query: jest.fn(),
}));

jest.mock('jsonwebtoken', () => ({
  verify: jest.fn(),
  decode: jest.fn(),
  sign: jest.fn(),
}));

jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

// Avoid loading otplib ESM chain during unit tests of getCurrentUser.
jest.mock('../modules/mfa/mfa.service', () => ({
  generateMfaSecret: jest.fn(),
  verifyMfaToken: jest.fn(),
  isMfaEnabled: jest.fn(),
}));

const { query } = require('../database/db');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const { getCurrentUser } = require('./authIntegration');

describe('authIntegration.getCurrentUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('merges non-catalog SSO roles and uses IdP TB IAM roles over stale DB/JWT catalog roles', async () => {
    jwt.verify.mockReturnValue({
      user_id: '65fd886d-2735-4074-b40a-cf7ca47e928a',
      sso_user_id: '65fd886d-2735-4074-b40a-cf7ca47e928a',
      account_type: 'sso',
      realm: 'master',
      roles: ['jwt-role-a', 'tbiam-admin', 'cybersio-admin', 'admin', 'tbsiemadmin'],
      iam_roles: ['iam-role-a'],
      role_name: ['tbiam-admin'],
      keycloak_realm_roles: ['realm-role-a'],
      keycloak_client_roles: {
        account: ['manage-account'],
        cybersio: ['tbiam-user-1', 'client-role-a'],
      },
    });

    query.mockResolvedValue({
      rows: [{
        sso_user_id: '65fd886d-2735-4074-b40a-cf7ca47e928a',
        user_name: 'admin',
        user_email: 'admin@example.com',
        user_active_status: true,
        realm: 'master',
        keycloak_id: '65fd886d-2735-4074-b40a-cf7ca47e928a',
        first_name: 'Admin',
        last_name: 'User',
        user_contact: null,
        roles: ['db-role-a', 'tbiam-admin'],
      }],
    });

    axios.get.mockResolvedValue({ data: { success: false } });
    axios.post.mockRejectedValue(new Error('keycloak admin unavailable'));

    const result = await getCurrentUser('Bearer test-token');

    expect(result.success).toBe(true);
    expect(result.account_type).toBe('sso');
    expect(result.user.roles).toEqual(expect.arrayContaining([
      'db-role-a',
      'jwt-role-a',
      'iam-role-a',
      'realm-role-a',
      'manage-account',
      'tbiam-user-1',
      'client-role-a',
    ]));
    expect(result.user.roles).not.toContain('tbiam-admin');
    expect(result.user.roles).not.toContain('cybersio-admin');
    expect(result.user.roles).not.toContain('admin');
    expect(result.user.roles).not.toContain('tbsiemadmin');
    expect(result.role_name).toEqual(expect.arrayContaining(['tbiam-user-1']));
    expect(result.role_name).not.toContain('tbiam-admin');
  });
});
