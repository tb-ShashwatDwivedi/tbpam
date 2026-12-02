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
  resolvePamTokenInfo: jest.fn(async () => ({ dataSource: 'postgresql' })),
  getAuthToken: jest.fn(),
  logLogout: jest.fn(),
}));

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
  queryCybersio: jest.fn(async () => ({ rows: [] })),
  queryReadPrimary: jest.fn(async () => ({ rows: [] })),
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

await jest.unstable_mockModule('../../src/services/adLdapProfileService.js', () => ({
  fetchAdLdapProfileByUsername: jest.fn(async () => null),
  humanizeUsername: jest.fn((name) => name),
}));

const { service, verifyConnectionPermissionState } = await import('../../src/services/service.js');

describe('Service - user effective connections', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetHelperFunction
      .mockResolvedValueOnce({ status: 200, data: { username: 'arpita.rai' } })
      .mockResolvedValueOnce({ status: 200, data: { connectionPermissions: { '2': ['READ'] } } })
      .mockResolvedValueOnce({ status: 200, data: [] });
    mockQuery.mockResolvedValue({ rows: [] });
  });

  it('reports each accessible asset once and only readable ones', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        { username: 'arpita.rai', connection_id: 2, connection_name: 'newasset' },
        { username: 'arpita.rai', connection_id: 6, connection_name: 'super' },
      ],
    });

    const result = await service.getUser('arpita.rai', 'test-token');

    expect(result.status).toBe(200);
    expect(result.data.user_effective_connections).toEqual([
      { connection_id: 2, connection_name: 'newasset' },
      { connection_id: 6, connection_name: 'super' },
    ]);

    const [sql] = mockQuery.mock.calls[0];
    expect(sql).toContain('DISTINCT');
    expect(sql).toContain("gcp.permission = 'READ'");
  });
});

describe('Service - verifyConnectionPermissionState', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('re-adds a READ grant that did not land on the user entity', async () => {
    /* readConnectionPermissionTypes -> only owner rows */
    mockQuery.mockResolvedValueOnce({ rows: [{ permission: 'UPDATE' }] });
    /* user entity lookup */
    mockQuery.mockResolvedValueOnce({ rows: [{ entity_id: 42 }] });
    /* insert */
    mockQuery.mockResolvedValueOnce({ rows: [] });
    /* prune connections */
    mockQuery.mockResolvedValueOnce({ rows: [{ removed: 0 }] });
    /* prune groups */
    mockQuery.mockResolvedValueOnce({ rows: [{ removed: 0 }] });

    const result = await verifyConnectionPermissionState('arpita.rai', [
      { op: 'add', path: '/connectionPermissions/12', value: 'READ' },
    ]);

    expect(result.status).toBe(200);
    expect(result.data.repaired).toContainEqual({
      scope: 'connectionPermissions',
      identifier: '12',
      action: 'granted-read',
    });
  });

  it('clears leftover permission rows of a revoked asset', async () => {
    /* removeConnectionPermissions */
    mockQuery.mockResolvedValueOnce({ rows: [{ removed: 4 }] });
    /* prune connections */
    mockQuery.mockResolvedValueOnce({ rows: [{ removed: 0 }] });
    /* prune groups */
    mockQuery.mockResolvedValueOnce({ rows: [{ removed: 0 }] });

    const result = await verifyConnectionPermissionState('arpita.rai', [
      { op: 'remove', path: '/connectionPermissions/12', value: 'READ' },
      { op: 'remove', path: '/connectionPermissions/12', value: 'UPDATE' },
      { op: 'remove', path: '/connectionPermissions/12', value: 'DELETE' },
      { op: 'remove', path: '/connectionPermissions/12', value: 'ADMINISTER' },
    ]);

    expect(result.data.repaired).toContainEqual({
      scope: 'connectionPermissions',
      identifier: '12',
      action: 'removed-leftovers',
      removed: 4,
    });
    const [sql] = mockQuery.mock.calls[0];
    expect(sql).toContain('DELETE FROM guacamole_connection_permission');
  });
});
