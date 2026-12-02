import { jest } from '@jest/globals';

const mockQuery = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

const {
  CONNECTION_PERMISSION_TYPES,
  READABLE_CONNECTION_SQL,
  USER_ENTITY_IDS_SQL,
  ensureConnectionReadGrant,
  expandConnectionPermissionOps,
  listReadableConnectionIds,
  pruneOrphanConnectionPermissions,
  removeConnectionPermissions,
  userCanReadConnection,
} = await import('../../src/services/connectionAccessService.js');

describe('connectionAccess - expandConnectionPermissionOps', () => {
  it('expands a revoke into every permission type of that asset', () => {
    const expanded = expandConnectionPermissionOps([
      { op: 'remove', path: '/connectionPermissions/12', value: 'READ' },
    ]);

    expect(expanded).toHaveLength(CONNECTION_PERMISSION_TYPES.length);
    expect(expanded.map((op) => op.value).sort()).toEqual([...CONNECTION_PERMISSION_TYPES].sort());
    for (const op of expanded) {
      expect(op.op).toBe('remove');
      expect(op.path).toBe('/connectionPermissions/12');
    }
  });

  it('keeps a grant as a READ grant', () => {
    const expanded = expandConnectionPermissionOps([
      { op: 'add', path: '/connectionPermissions/12', value: 'READ' },
    ]);

    expect(expanded).toEqual([
      { op: 'add', path: '/connectionPermissions/12', value: 'READ' },
    ]);
  });

  it('defaults a grant without a valid type to READ', () => {
    const expanded = expandConnectionPermissionOps([
      { op: 'add', path: '/connectionPermissions/12' },
      { op: 'add', path: '/connectionPermissions/13', value: 'nonsense' },
    ]);

    expect(expanded.map((op) => op.value)).toEqual(['READ', 'READ']);
  });

  it('expands connection-group revokes as well', () => {
    const expanded = expandConnectionPermissionOps([
      { op: 'remove', path: '/connectionGroupPermissions/4', value: 'READ' },
    ]);

    expect(expanded).toHaveLength(CONNECTION_PERMISSION_TYPES.length);
    for (const op of expanded) {
      expect(op.path).toBe('/connectionGroupPermissions/4');
    }
  });

  it('leaves unrelated patch paths untouched', () => {
    const ops = [{ op: 'replace', path: '/somethingElse', value: 'x' }];
    expect(expandConnectionPermissionOps(ops)).toEqual(ops);
  });
});

describe('connectionAccess - readable connection SQL', () => {
  it('matches a READ grant on the connection or on its group', () => {
    const sql = READABLE_CONNECTION_SQL('$1');
    expect(sql).toContain('guacamole_connection_permission');
    expect(sql).toContain("gcp.permission = 'READ'");
    expect(sql).toContain('guacamole_connection_group_permission');
    expect(sql).toContain("ggp.permission = 'READ'");
  });

  it('resolves the user entity and its groups', () => {
    const sql = USER_ENTITY_IDS_SQL('$1');
    expect(sql).toContain('guacamole_entity');
    expect(sql).toContain("ge.type = 'USER'");
    expect(sql).toContain('guacamole_user_group_member');
  });

  it('lists readable connections for a user', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ connection_id: 2 }, { connection_id: 6 }] });

    const ids = await listReadableConnectionIds('arpita.rai');

    expect(ids).toEqual([2, 6]);
    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).toContain('guacamole_connection_permission');
    expect(values).toEqual(['arpita.rai']);
  });

  it('reports no access without a username', async () => {
    expect(await listReadableConnectionIds('')).toEqual([]);
    expect(await userCanReadConnection('', 12)).toBe(false);
  });

  it('checks a single connection for readability', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });

    expect(await userCanReadConnection('arpita.rai', 12)).toBe(true);
    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).toContain('gc.connection_id = $2::int');
    expect(values).toEqual(['arpita.rai', '12']);
  });
});

describe('connectionAccess - ensureConnectionReadGrant', () => {
  it('does nothing when the READ grant already exists', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ permission: 'READ' }] });

    const result = await ensureConnectionReadGrant('arpita.rai', 12);

    expect(result.ok).toBe(true);
    expect(result.repaired).toBe(false);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('re-adds the READ grant when only owner rows are left', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ permission: 'UPDATE' }, { permission: 'DELETE' }] })
      .mockResolvedValueOnce({ rows: [{ entity_id: 42 }] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await ensureConnectionReadGrant('arpita.rai', 12);

    expect(result.ok).toBe(true);
    expect(result.repaired).toBe(true);
    const [sql, values] = mockQuery.mock.calls[2];
    expect(sql).toContain('INSERT INTO guacamole_connection_permission');
    expect(sql).toContain("'READ'::guacamole_object_permission_type");
    expect(values).toEqual([42, 12]);
  });

  it('reports a missing user entity instead of guessing one', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const result = await ensureConnectionReadGrant('ghost.user', 12);

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-user-entity');
  });
});

describe('connectionAccess - revoke cleanup', () => {
  it('removes every permission row of the user for that asset', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ removed: 4 }] });

    const result = await removeConnectionPermissions('arpita.rai', 12);

    expect(result.removed).toBe(4);
    const [sql, values] = mockQuery.mock.calls[0];
    expect(sql).toContain('DELETE FROM guacamole_connection_permission');
    expect(values).toEqual(['arpita.rai', 12]);
  });

  it('prunes owner rows that no longer carry a READ grant', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ removed: 3 }] })
      .mockResolvedValueOnce({ rows: [{ removed: 0 }] });

    const result = await pruneOrphanConnectionPermissions('arpita.rai');

    expect(result.connections).toBe(3);
    expect(result.groups).toBe(0);
    const [sql] = mockQuery.mock.calls[0];
    expect(sql).toContain("gcp.permission <> 'READ'");
    expect(sql).toContain('NOT EXISTS');
  });
});
