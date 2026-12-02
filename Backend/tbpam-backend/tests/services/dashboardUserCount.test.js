import { jest } from '@jest/globals';

const mockGetHelperFunction = jest.fn();
const mockQuery = jest.fn();

await jest.unstable_mockModule('../../src/helpers/apiHelperFunction.js', () => ({
  getHelperFunction: mockGetHelperFunction,
  postHelperFunction: jest.fn(),
  putHelperFunction: jest.fn(),
  deleteHelperFunction: jest.fn(),
  pathcHelperFunction: jest.fn(),
  vaultPostHelperFunction: jest.fn(),
  vaultGetHelperFunction: jest.fn(),
  vaultPutHelperFunction: jest.fn(),
  vaultDeleteHelperFunction: jest.fn(),
  vaultPostJsonHelperFunction: jest.fn(),
  getVaultHttpStatus: jest.fn(),
  isVaultUnhealthy: jest.fn(),
  resolvePamTokenInfo: jest.fn(),
  getAuthToken: jest.fn(),
  logLogout: jest.fn(),
}));

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
  queryCybersio: jest.fn(),
  queryReadPrimary: jest.fn(),
}));

await jest.unstable_mockModule('../../src/services/notificationService.js', () => ({
  notificationService: {
    triggerNotification: jest.fn(),
    sendEmail: jest.fn(),
    buildAdminActivityContext: jest.fn(),
    mergeActivitySnapshot: jest.fn(),
  },
}));

const { service } = await import('../../src/services/service.js');

const POSTGRES_USERS = {
  alice: { username: 'alice', attributes: {} },
  bob: { username: 'bob', attributes: {} },
};

const LDAP_USERS = {
  bob: { username: 'bob', attributes: {} },
  carol: { username: 'carol', attributes: {} },
};

describe('Dashboard user count', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockResolvedValue({ rows: [] });
    mockGetHelperFunction.mockImplementation(async ({ url }) => {
      if (url === '/api/session/data/postgresql/users') {
        return { status: 200, data: POSTGRES_USERS };
      }
      if (url === '/api/session/data/ldap/users') {
        return { status: 200, data: LDAP_USERS };
      }
      if (url === '/api/session/data/postgresql/connections') {
        return { status: 200, data: [] };
      }
      if (url === '/api/session/data/postgresql/activeConnections') {
        return { status: 200, data: {} };
      }
      return { status: 404, data: {} };
    });
  });

  it('counts the LDAP/AD users too, not only the Guacamole ones', async () => {
    const result = await service.getDashboardCards('test-token');

    expect(result.status).toBe(200);
    expect(result.data.totals.total_users).toBe(3);
  });

  it('reports the same count on the KPI endpoint', async () => {
    const result = await service.getDashboardKpi('test-token');

    expect(result.status).toBe(200);
    expect(result.data.total_users).toBe(3);
  });

  it('matches the user count of the Users table for the same session', async () => {
    const dashboard = await service.getDashboardCards('test-token');
    const table = await service.users({ token: 'test-token', page: 0, limit: 1000 });

    expect(table.pagination.totalRecords).toBe(dashboard.data.totals.total_users);
    expect(table.data).toHaveLength(dashboard.data.totals.total_users);
  });

  it('falls back to the Guacamole users when the LDAP datasource is missing', async () => {
    mockGetHelperFunction.mockImplementation(async ({ url }) => {
      if (url === '/api/session/data/postgresql/users') {
        return { status: 200, data: POSTGRES_USERS };
      }
      if (url === '/api/session/data/ldap/users') {
        return { status: 404, data: {} };
      }
      if (url === '/api/session/data/postgresql/connections') {
        return { status: 200, data: [] };
      }
      if (url === '/api/session/data/postgresql/activeConnections') {
        return { status: 200, data: {} };
      }
      return { status: 404, data: {} };
    });

    const result = await service.getDashboardCards('test-token');

    expect(result.data.totals.total_users).toBe(2);
  });
});
