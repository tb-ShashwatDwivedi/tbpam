import { jest } from '@jest/globals';

const mockGetHelperFunction = jest.fn();
const mockPutHelperFunction = jest.fn();
const mockDeleteHelperFunction = jest.fn();
const mockQuery = jest.fn();
const mockCybersioV2Request = jest.fn();
const mockCybersioInternalRequest = jest.fn();

await jest.unstable_mockModule('../../src/helpers/apiHelperFunction.js', () => ({
  getHelperFunction: mockGetHelperFunction,
  postHelperFunction: jest.fn(),
  putHelperFunction: mockPutHelperFunction,
  deleteHelperFunction: mockDeleteHelperFunction,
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

await jest.unstable_mockModule('../../src/services/cybersioInternalClient.js', () => ({
  cybersioV2Request: mockCybersioV2Request,
  cybersioInternalRequest: mockCybersioInternalRequest,
  isCybersioPeerConfigured: () => true,
  isCybersioServiceKeyConfigured: () => true,
  userBearerFromRequest: jest.fn(),
}));

await jest.unstable_mockModule('../../src/services/itsmService.js', () => ({
  getAdminToken: jest.fn(async () => 'core-admin-token'),
}));

await jest.unstable_mockModule('../../src/config/coreUrls.js', () => ({
  getCoreUrls: () => [],
  getDefaultCoreUrl: () => '',
  getCoreLoginOrder: () => [],
  getNextCoreForLogin: () => null,
  findCoreByUrl: () => null,
  hostnameFromUrl: () => '',
  getCoreHostIps: () => [],
}));

await jest.unstable_mockModule('../../src/services/notificationService.js', () => ({
  notificationService: {
    triggerNotification: jest.fn(async () => {}),
    sendEmail: jest.fn(async () => {}),
    buildAdminActivityContext: jest.fn(() => Promise.resolve({})),
    mergeActivitySnapshot: jest.fn((before) => before),
  },
}));

const { service } = await import('../../src/services/service.js');

const IAM_USER = { id: 'iam-42', username: 'john.doe' };

const cybersioCalls = (method) =>
  mockCybersioV2Request.mock.calls.filter((call) => call[0]?.method === method);

describe('Users - delete and update against the identity service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockResolvedValue({ rows: [] });
    mockGetHelperFunction.mockResolvedValue({
      status: 200,
      data: { username: 'john.doe', attributes: {} },
    });
    mockPutHelperFunction.mockResolvedValue({ status: 200, data: { username: 'john.doe' } });
    mockDeleteHelperFunction.mockResolvedValue({ status: 204, data: null });
    mockCybersioV2Request.mockImplementation(async ({ method, path }) => {
      if (method === 'GET' && String(path).startsWith('/v2/api/users?')) {
        return { status: 200, data: { data: [IAM_USER] } };
      }
      if (method === 'GET') {
        // effective-permissions read for the core permission sync
        return { status: 200, data: { data: { effectivePermissions: [] } } };
      }
      if (method === 'DELETE') {
        return { status: 204, data: null };
      }
      return { status: 404, data: {} };
    });
  });

  it('deletes the user in the identity service too', async () => {
    const result = await service.deleteUser('7', 'core-token', { username: 'admin' }, {
      userBearer: 'admin-jwt',
    });

    const deletes = cybersioCalls('DELETE');
    expect(deletes).toHaveLength(1);
    expect(deletes[0][0].path).toBe('/v2/api/users/iam-42');
    expect(deletes[0][0].userBearer).toBe('admin-jwt');
    expect(result.cybersioDelete).toMatchObject({ ok: true, deleted: true });
  });

  it('reports a failed identity service delete instead of staying silent', async () => {
    mockCybersioV2Request.mockImplementation(async ({ method }) => {
      if (method === 'GET') return { status: 200, data: { data: [IAM_USER] } };
      if (method === 'DELETE') return { status: 500, data: { message: 'boom' } };
      return { status: 404, data: {} };
    });

    const result = await service.deleteUser('7', 'core-token', { username: 'admin' }, {
      userBearer: 'admin-jwt',
    });

    expect(result.cybersioDelete.ok).toBe(false);
    expect(result.cybersioDelete.status).toBe(500);
  });

  it('does not call the identity service when the delete came from it', async () => {
    await service.deleteUserByUsername({ username: 'john.doe' }, { username: 'cybersio' });

    expect(cybersioCalls('DELETE')).toHaveLength(0);
    expect(mockDeleteHelperFunction).toHaveBeenCalled();
  });

  it('updates PAM only - no user data is written to the identity service', async () => {
    await service.updateUser(
      'john.doe',
      { username: 'john.doe', attributes: { 'guac-organization': 'Ops' } },
      'core-token',
      { username: 'admin' },
    );

    expect(mockPutHelperFunction).toHaveBeenCalled();
    const writes = mockCybersioV2Request.mock.calls.filter((call) =>
      ['POST', 'PUT', 'PATCH'].includes(call[0]?.method),
    );
    expect(writes).toHaveLength(0);
  });
});
