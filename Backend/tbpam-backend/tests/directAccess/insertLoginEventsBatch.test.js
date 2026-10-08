import { describe, it, expect, jest, beforeEach } from '@jest/globals';

const queryMock = jest.fn();
jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: queryMock,
  initReady: Promise.resolve(),
}));

const { directAccessRepository } = await import(
  '../../src/directAccess/repository/directAccessRepository.js'
);

const ev = (i) => ({
  connectionId: 7,
  sourceOs: 'windows',
  eventTime: new Date('2026-10-08T04:28:38Z'),
  hostname: 'WIN-WS01',
  username: `CORP\\u${i}`,
  sourceClientIp: `192.168.7.${i % 250}`,
  authResult: 'accepted',
  authMethod: 'rdp',
  message: `Accepted rdp for CORP\\u${i} from 192.168.7.${i % 250}`,
  rawLine: `{"EventId":4624,"n":${i}}`,
  eventFingerprint: `fp${i}`,
});

beforeEach(() => {
  queryMock.mockReset();
  queryMock.mockResolvedValue({ rows: [] });
});

describe('insertLoginEventsBatch', () => {
  it('returns nothing and issues no query for an empty list', async () => {
    await expect(directAccessRepository.insertLoginEventsBatch([])).resolves.toEqual([]);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('sends one row per event with 11 bound params each', async () => {
    await directAccessRepository.insertLoginEventsBatch([ev(0), ev(1)]);
    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql.match(/\(\$\d+,/g)).toHaveLength(2);
    expect(params).toHaveLength(22); // 2 events × 11 columns
    expect(sql).toContain('ON CONFLICT (event_fingerprint) DO NOTHING');
  });

  it('keeps pending as a literal, not a bindable value', async () => {
    await directAccessRepository.insertLoginEventsBatch([ev(0)]);
    const [sql] = queryMock.mock.calls[0];
    expect(sql).toContain("'pending'");
  });

  it('chunks a full pull instead of one query per event', async () => {
    const events = Array.from({ length: 900 }, (_, i) => ev(i));
    await directAccessRepository.insertLoginEventsBatch(events);
    // 200-row chunks, so 900 events is 5 queries — not 900.
    expect(queryMock).toHaveBeenCalledTimes(5);
    for (const [sql] of queryMock.mock.calls) {
      expect(sql.match(/\(\$\d+,/g).length).toBeLessThanOrEqual(200);
    }
  });

  it('only returns rows that were actually inserted', async () => {
    // ON CONFLICT DO NOTHING only returns genuine inserts, so findings follow real new rows.
    queryMock.mockResolvedValueOnce({ rows: [{ id: 1 }, { id: 2 }] });
    const rows = await directAccessRepository.insertLoginEventsBatch([ev(0), ev(1), ev(2)]);
    expect(rows.map((r) => r.id)).toEqual([1, 2]);
  });
});