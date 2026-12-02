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

await jest.unstable_mockModule('../../src/helpers/netDataHelperFunction.js', () => ({
  getNetDataHelperFunction: jest.fn(),
}));

const { service } = await import('../../src/services/service.js');

describe('Service - Connections', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should attach top-level ip to paginated connections from hostname parameters', async () => {
    const token = 'test-token';

    mockGetHelperFunction.mockResolvedValueOnce({
      status: 200,
      data: [
        { identifier: '133', name: 'asset-1', protocol: 'ssh' },
        { identifier: '209', name: 'asset-2', protocol: 'rdp' },
        { identifier: '999', name: 'asset-3', protocol: 'ssh' },
      ],
    });

    mockQuery.mockResolvedValueOnce({
      rows: [
        { connection_id: 133, hostname: '192.168.0.19' },
        { connection_id: 209, hostname: '192.168.0.20' },
      ],
    });

    const result = await service.connections({ token, page: 0, limit: 2, search: '' });

    expect(result.status).toBe(200);
    expect(result.data).toEqual([
      { identifier: '133', name: 'asset-1', protocol: 'ssh', ip: '192.168.0.19' },
      { identifier: '209', name: 'asset-2', protocol: 'rdp', ip: '192.168.0.20' },
    ]);
    expect(result.pagination).toEqual({
      totalRecords: 3,
      totalPages: 2,
      currentPage: 0,
      limit: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1]).toEqual([[133, 209]]);
  });

  it('should return ip as null when a paginated connection has no hostname parameter', async () => {
    const token = 'test-token';

    mockGetHelperFunction.mockResolvedValueOnce({
      status: 200,
      data: [
        { identifier: '133', name: 'asset-1', protocol: 'ssh' },
        { identifier: '999', name: 'asset-3', protocol: 'ssh' },
      ],
    });

    mockQuery.mockResolvedValueOnce({
      rows: [
        { connection_id: 133, hostname: '192.168.0.19' },
      ],
    });

    const result = await service.connections({ token, page: 0, limit: 10, search: '' });

    expect(result.status).toBe(200);
    expect(result.data).toEqual([
      { identifier: '133', name: 'asset-1', protocol: 'ssh', ip: '192.168.0.19' },
      { identifier: '999', name: 'asset-3', protocol: 'ssh', ip: null },
    ]);
  });
});
