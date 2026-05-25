import { jest } from '@jest/globals';
import { testQuery, verifyDatabaseReady, cleanupTestData } from './helpers/testDb.js';

describe('TBPAM real-DB harness smoke', () => {
  afterAll(async () => {
    await cleanupTestData();
  });

  it('reaches the configured TBPAM DB', async () => {
    const res = await testQuery('SELECT 1 AS one');
    expect(res.rows[0].one).toBe(1);
  });

  it('verifies the Guacamole schema is present', async () => {
    await expect(verifyDatabaseReady()).resolves.not.toThrow();
  });
});
