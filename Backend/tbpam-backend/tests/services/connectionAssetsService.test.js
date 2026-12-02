import { jest } from '@jest/globals';

const mockQuery = jest.fn();
const mockGetSystemAccessFlags = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

await jest.unstable_mockModule('../../src/helpers/guacamoleSystemPermission.js', () => ({
  getSystemAccessFlags: mockGetSystemAccessFlags,
}));

const { listConnectionAssets, mapConnectionRowToAsset } = await import(
  '../../src/services/connectionAssetsService.js'
);

const CONNECTION_ROWS = [
  {
    connection_id: 12,
    connection_name: 'asset-created-by-user',
    parent_id: null,
    protocol: 'ssh',
    auth_mode: 'static',
  },
  {
    connection_id: 34,
    connection_name: 'asset-granted-by-admin',
    parent_id: 7,
    protocol: 'rdp',
    auth_mode: 'static',
  },
];

describe('ConnectionAssets - listConnectionAssets', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockResolvedValue({ rows: CONNECTION_ROWS });
    mockGetSystemAccessFlags.mockResolvedValue({
      isAdmin: false,
      isAudit: false,
      bypass: false,
      entityIds: [3],
    });
  });

  it('scopes a user listing to assets they hold READ on, directly or through a group', async () => {
    const result = await listConnectionAssets({
      username: 'test.user',
      userScoped: true,
      page: 0,
      limit: 10,
    });

    expect(result.status).toBe(200);
    expect(result.success).toBe(true);

    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).toContain('guacamole_connection_permission');
    expect(sql).toContain("gcp.permission = 'READ'");
    expect(sql).toContain('guacamole_user_group_member');
    /* A READ grant on the connection group makes its assets readable too. */
    expect(sql).toContain('guacamole_connection_group_permission');
    expect(values).toEqual(['test.user']);

    const rows = result.data.childConnections;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      identifier: '12',
      name: 'asset-created-by-user',
      protocol: 'ssh',
      parentIdentifier: null,
    });
    /* An asset an administrator granted inside a connection group must not be
       dropped from the listing. */
    expect(rows[1]).toMatchObject({
      identifier: '34',
      name: 'asset-granted-by-admin',
      protocol: 'rdp',
      parentIdentifier: 7,
    });
  });

  it('does not narrow an administrator to the assets they hold an explicit grant on', async () => {
    mockGetSystemAccessFlags.mockResolvedValue({
      isAdmin: true,
      isAudit: false,
      bypass: true,
      entityIds: [1],
    });

    const result = await listConnectionAssets({
      username: 'guacadmin',
      userScoped: true,
      page: 0,
      limit: 10,
    });

    expect(result.status).toBe(200);
    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).not.toContain('guacamole_connection_permission');
    expect(values).toEqual([]);
    expect(result.data.childConnections).toHaveLength(2);
  });

  it('keeps the full listing for a holder of the tbpam.administer IAM role', async () => {
    /* The IAM role is the source of truth; the Guacamole ADMINISTER permission
       is only its mirror and can lag behind a role change. */
    mockGetSystemAccessFlags.mockResolvedValue({
      isAdmin: false,
      isAudit: false,
      bypass: false,
      entityIds: [8],
    });

    const result = await listConnectionAssets({
      username: 'admin',
      userScoped: true,
      adminByRole: true,
      page: 0,
      limit: 10,
    });

    expect(result.status).toBe(200);
    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).not.toContain('guacamole_connection_permission');
    expect(values).toEqual([]);
    expect(result.data.childConnections).toHaveLength(2);
  });

  it('lists every asset when the listing is not user scoped', async () => {
    const result = await listConnectionAssets({
      username: 'test.user',
      userScoped: false,
      page: 0,
      limit: 10,
    });

    expect(result.status).toBe(200);
    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).not.toContain('guacamole_connection_permission');
    expect(values).toEqual([]);
    expect(result.data.childConnections).toHaveLength(2);
  });

  it('keeps protocol filters and still applies the user scope', async () => {
    await listConnectionAssets({
      username: 'test.user',
      userScoped: true,
      protocol: 'ssh',
      page: 0,
      limit: 10,
    });

    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).toContain('guacamole_connection_permission');
    expect(values).toEqual(['ssh', 'test.user']);
  });
});

describe('ConnectionAssets - mapConnectionRowToAsset', () => {
  it('exposes the owning connection group', () => {
    expect(
      mapConnectionRowToAsset({
        connection_id: 34,
        connection_name: 'asset-granted-by-admin',
        parent_id: 7,
        protocol: 'rdp',
        auth_mode: 'static',
      }),
    ).toMatchObject({
      identifier: '34',
      name: 'asset-granted-by-admin',
      protocol: 'rdp',
      parentIdentifier: 7,
    });
  });
});
