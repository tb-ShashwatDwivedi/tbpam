/**
 * Windows Security logon parsing: one row per login, echoes (4626/4648) dropped,
 * and the canonical message keeps the existing Linux dedupe/SQL rules valid.
 */
import { parseWindowsEventLog, parseWindowsEventRecord } from '../../src/directAccess/parsers/windowsEventPullParser.js';

const event = (overrides = {}) => ({
  TimeCreated: '2026-10-08T04:28:38.123456Z',
  EventId: 4624,
  RecordId: 99001,
  Computer: 'WIN-WS01',
  User: 'administrator',
  Domain: 'CORP',
  IpAddress: '192.168.7.41',
  LogonType: '10',
  Workstation: 'CORP-WS',
  Status: '0x0',
  ...overrides,
});

describe('parseWindowsEventRecord', () => {
  it('maps 4624 to an accepted RDP logon with the source IP', () => {
    const res = parseWindowsEventRecord(event());
    expect(res.ok).toBe(true);
    expect(res.data).toMatchObject({
      sourceOs: 'windows',
      hostname: 'WIN-WS01',
      username: 'CORP\\administrator',
      sourceClientIp: '192.168.7.41',
      authResult: 'accepted',
      authMethod: 'rdp',
    });
    expect(res.data.message).toBe('Accepted rdp for CORP\\administrator from 192.168.7.41');
  });

  it('maps 4625 to a failed logon', () => {
    const res = parseWindowsEventRecord(event({ EventId: 4625 }));
    expect(res.ok).toBe(true);
    expect(res.data.authResult).toBe('failed');
    expect(res.data.message).toMatch(/^Failed /);
  });

  it('drops logon echoes (4626 service ticket, 4648 explicit credentials)', () => {
    expect(parseWindowsEventRecord(event({ EventId: 4626 })).error).toBe('unsupported_event_id');
    expect(parseWindowsEventRecord(event({ EventId: 4648 })).error).toBe('unsupported_event_id');
  });

  it('drops the LOCAL / loopback pseudo-addresses, like the Linux normalizer does', () => {
    expect(parseWindowsEventRecord(event({ IpAddress: 'LOCAL' })).data.sourceClientIp).toBeNull();
    expect(parseWindowsEventRecord(event({ IpAddress: '127.0.0.1' })).data.sourceClientIp).toBeNull();
    expect(parseWindowsEventRecord(event({ IpAddress: '-' })).data.sourceClientIp).toBeNull();
  });

  it('rejects an event with no user', () => {
    const res = parseWindowsEventRecord(event({ User: '-', Domain: '-' }));
    expect(res.ok).toBe(false);
    expect(res.error).toBe('missing_username');
  });
});

describe('parseWindowsEventLog', () => {
  it('parses the ConvertTo-Json array ansible returns, ignoring the PLAY RECAP banner', () => {
    const stdout = [
      'PLAY [all] ***',
      'TASK [raw] ***',
      `ok: [WIN-WS01] => ${JSON.stringify([event()])}`,
      'PLAY RECAP ******',
    ].join('\n');
    const res = parseWindowsEventLog(stdout);
    expect(res.ok).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].username).toBe('CORP\\administrator');
  });

  it('accepts a single JSON object (one-event result set)', () => {
    const res = parseWindowsEventLog(JSON.stringify(event()));
    expect(res.ok).toBe(true);
    expect(res.events).toHaveLength(1);
  });

  it('keeps logons and counts skipped echoes instead of failing the run', () => {
    const res = parseWindowsEventLog(
      JSON.stringify([event(), event({ EventId: 4626 }), event({ EventId: 4625 })]),
    );
    expect(res.ok).toBe(true);
    expect(res.events).toHaveLength(2);
    expect(res.skipped).toBe(1);
  });

  it('reports invalid json rather than inserting nothing silently', () => {
    expect(parseWindowsEventLog('not json').error).toBe('invalid_json');
    expect(parseWindowsEventLog('   ').error).toBe('empty_message');
  });
});