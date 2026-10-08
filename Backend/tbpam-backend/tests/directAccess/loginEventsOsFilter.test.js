import { describe, it, expect, jest, beforeEach } from '@jest/globals';

const queryMock = jest.fn();
jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: queryMock,
  initReady: Promise.resolve(),
}));

const { directAccessRepository } = await import(
  '../../src/directAccess/repository/directAccessRepository.js'
);

const emptyPage = { rows: [] };

beforeEach(() => {
  queryMock.mockReset();
  // listLoginEvents fires COUNT + page in parallel.
  queryMock.mockResolvedValue(emptyPage);
});

/** The first query is the COUNT, the second is the page — both share the same WHERE. */
const sqlOf = (callIndex) => queryMock.mock.calls[callIndex][0];
const paramsOf = (callIndex) => queryMock.mock.calls[callIndex][1];

describe('listLoginEvents OS pinning', () => {
  it('keeps windows logons out of the Linux page', async () => {
    await directAccessRepository.listLoginEvents({ sourceOs: 'linux' });
    expect(sqlOf(0)).toMatch(/e\.source_os = \$2/);
    expect(paramsOf(0)[1]).toBe('linux');
  });

  it('keeps linux logons out of the Windows page', async () => {
    await directAccessRepository.listLoginEvents({ sourceOs: 'windows' });
    expect(sqlOf(0)).toMatch(/e\.source_os = \$2/);
    expect(paramsOf(0)[1]).toBe('windows');
  });

  it('lists both OS families when no family is pinned', async () => {
    await directAccessRepository.listLoginEvents({});
    expect(sqlOf(0)).not.toMatch(/e\.source_os = \$2/);
  });

  it('ignores an unexpected OS value instead of filtering to nothing', async () => {
    await directAccessRepository.listLoginEvents({ sourceOs: 'solaris' });
    expect(sqlOf(0)).not.toMatch(/e\.source_os = \$2/);
  });

  it('numbers the OS param after outcome and connectionId so nothing collides', async () => {
    await directAccessRepository.listLoginEvents({
      outcome: 'direct_access',
      connectionId: 42,
      sourceOs: 'windows',
      search: 'root',
    });
    const sql = sqlOf(0);
    const params = paramsOf(0);
    // interval=$1, outcome=$2, connectionId=$3, source_os=$4, search=$5
    expect(sql).toMatch(/e\.correlation_outcome = \$2/);
    expect(sql).toMatch(/e\.connection_id = \$3/);
    expect(sql).toMatch(/e\.source_os = \$4/);
    expect(params.slice(0, 5)).toEqual(['30', 'direct_access', 42, 'windows', '%root%']);
  });

  it('still applies the login-signal rule to both families', async () => {
    await directAccessRepository.listLoginEvents({ sourceOs: 'windows' });
    const sql = sqlOf(0);
    expect(sql).toMatch(/e\.source_os = 'windows'/);
    expect(sql).toMatch(/Accepted % for %/);
    expect(sql).toMatch(/Failed % for %/);
  });
});