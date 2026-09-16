/**
 * Verifies TB IAM / TB PAM catalog seed does not reset custom role products on restart.
 */
const database = require('./database');

describe('catalog role seed', () => {
  const customProducts = JSON.stringify([
    { label: 'tbiam', value: 'tbiam' },
    { label: 'tbsiem', value: 'tbsiem' },
    { label: 'tbpam', value: 'tbpam' },
  ]);

  beforeAll(async () => {
    await database.initialize();
  });

  afterAll(async () => {
    await database.close();
  });

  it('does not apply legacy-style product upsert during initializeSchema', async () => {
    const customProducts = JSON.stringify([
      { label: 'tbiam', value: 'tbiam' },
      { label: 'tbsiem', value: 'tbsiem' },
      { label: 'tbpam', value: 'tbpam' },
    ]);
    await database.query(
      `UPDATE roles SET product = $1::jsonb WHERE role_name = 'tbiam-admin'`,
      [customProducts],
      { isWrite: true }
    );

    await database.initializeSchema();

    const row = await database.getRole('tbiam-admin');
    expect(row.product.map((p) => p.value).sort()).toEqual(['tbiam', 'tbpam', 'tbsiem']);
  });

  it('does not overwrite tbiam-admin product when initializeSchema runs again', async () => {
    await database.query(
      `UPDATE roles SET product = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE role_name = 'tbiam-admin'`,
      [customProducts],
      { isWrite: true }
    );

    await database.initializeSchema();

    const row = await database.getRole('tbiam-admin');
    expect(row).toBeTruthy();
    expect(Array.isArray(row.product)).toBe(true);
    expect(row.product.map((p) => p.value).sort()).toEqual(['tbiam', 'tbpam', 'tbsiem']);

    const permRows = await database.query(
      `
        SELECT p.permission_name
        FROM roles r
        INNER JOIN role_perms_mappings rpm ON rpm.role_id = r.id
        INNER JOIN permissions p ON p.id = rpm.perm_id
        WHERE r.role_name = 'tbiam-admin'
        ORDER BY p.permission_name
      `,
      [],
      { readFromPrimary: true }
    );
    const permNames = permRows.rows.map((row) => row.permission_name);
    expect(permNames).toEqual(expect.arrayContaining(['cyb.admin', 'tbiam.admin']));
  });

  it('seeds canonical catalog permissions (cyb, tbiam, deployer, approver)', async () => {
    await database.initializeSchema();

    const rows = await database.listPermissions();
    const names = rows.map((row) => row.permission_name);

    expect(names).toEqual(
      expect.arrayContaining([
        'cyb.admin',
        'cyb.manager',
        'cyb.user',
        'tbiam.admin',
        'tbiam.manager',
        'tbiam.user',
        'deployer',
        'approver'
      ])
    );
  });
});
