import { jest } from '@jest/globals';

const mockGetHelperFunction = jest.fn();
const mockPutHelperFunction = jest.fn();
const mockPostHelperFunction = jest.fn();
const mockDeleteHelperFunction = jest.fn();
const mockQuery = jest.fn();
const mockCybersioV2Request = jest.fn();
const mockAdProfile = jest.fn();

await jest.unstable_mockModule('../../src/helpers/apiHelperFunction.js', () => ({
  getHelperFunction: mockGetHelperFunction,
  postHelperFunction: mockPostHelperFunction,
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
  resolvePamTokenInfo: jest.fn(async () => null),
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
  cybersioInternalRequest: jest.fn(async () => ({ status: 404, data: {} })),
  isCybersioPeerConfigured: () => true,
  isCybersioServiceKeyConfigured: () => true,
  userBearerFromRequest: jest.fn(),
}));

await jest.unstable_mockModule('../../src/services/adLdapProfileService.js', () => ({
  fetchAdLdapProfileByUsername: mockAdProfile,
  humanizeUsername: (username) => String(username || '').replace(/[._-]+/g, ' '),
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

await jest.unstable_mockModule('../../src/services/itsmService.js', () => ({
  getAdminToken: jest.fn(async () => 'core-admin-token'),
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

const AD_PROFILE = {
  'guac-full-name': 'John Doe',
  'guac-email-address': 'john.doe@example.com',
  'guac-organization': 'Ops',
};

describe('Users that exist only in the identity service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockResolvedValue({ rows: [] });
    mockAdProfile.mockResolvedValue(AD_PROFILE);
    mockGetHelperFunction.mockImplementation(async ({ url }) => {
      if (String(url).includes('/users/')) return { status: 404, data: null };
      return { status: 404, data: null };
    });
    mockCybersioV2Request.mockImplementation(async ({ method, path }) => {
      if (method === 'GET' && String(path).startsWith('/v2/api/users?')) {
        return { status: 200, data: { data: [{ id: 'iam-9', username: 'john.doe' }] } };
      }
      if (method === 'GET') {
        return { status: 200, data: { data: { effectivePermissions: [] } } };
      }
      if (method === 'DELETE') return { status: 204, data: null };
      return { status: 404, data: {} };
    });
  });

  it('reads the record from the AD source when Guacamole has no row', async () => {
    const result = await service.getUser('john.doe', 'core-token');

    expect(result.status).toBe(200);
    expect(result.data.user_detail).toMatchObject({
      username: 'john.doe',
      attributes: expect.objectContaining({
        'guac-full-name': 'John Doe',
        'guac-email-address': 'john.doe@example.com',
      }),
    });
    expect(result.data.userIdentitySource).toBe('ldap');
  });

  it('creates the missing PAM account and saves the edit', async () => {
    mockPutHelperFunction
      .mockResolvedValueOnce({ status: 404, message: 'Not found: "john.doe"' })
      .mockResolvedValueOnce({ status: 200, data: { username: 'john.doe' } });
    mockPostHelperFunction.mockResolvedValue({ status: 201, data: { username: 'john.doe' } });

    const result = await service.updateUser(
      'john.doe',
      { username: 'john.doe', attributes: { 'guac-organization': 'Ops' } },
      'core-token',
      { username: 'admin' },
    );

    expect(mockPostHelperFunction).toHaveBeenCalled();
    expect(mockPutHelperFunction).toHaveBeenCalledTimes(2);
    expect(result.status).toBe(200);
  });

  it('deletes the identity even when there is no PAM account', async () => {
    mockDeleteHelperFunction.mockResolvedValue({ status: 404, data: null });

    const result = await service.deleteUser('john.doe', 'core-token', { username: 'admin' }, {
      userBearer: 'admin-jwt',
    });

    expect(result.status).toBe(200);
    expect(result.cybersioDelete).toMatchObject({ ok: true, deleted: true });
    const deletes = mockCybersioV2Request.mock.calls.filter((call) => call[0]?.method === 'DELETE');
    expect(deletes).toHaveLength(1);
    expect(deletes[0][0].path).toBe('/v2/api/users/iam-9');
  });
});
