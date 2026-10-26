import {
  enrichEventRowTimes,
  extractLogTimestampDisplay,
  sqlEventTimeSortExpr,
  linuxWallSecondFromLine,
} from '../../src/directAccess/time/logEventTime.js';

describe('logEventTime', () => {
  it('extracts RFC3164 timestamp from raw auth.log line', () => {
    const raw =
      'Oct  7 16:03:59 arpitarai1 sshd[1242595]: Accepted password for root from 192.168.0.54 port 59646 ssh2';
    expect(extractLogTimestampDisplay(raw)).toBe('Oct 7 16:03:59');
  });

  it('formats RFC3164 wall time like journal rows (IST, dd/mm/yyyy)', () => {
    const raw =
      'Oct  7 17:44:10 testback sshd[1]: Accepted password for root from 192.168.0.54 port 1 ssh2';
    const row = enrichEventRowTimes({
      raw_line: raw,
      event_time: '2026-10-07T17:44:10.000Z',
    });
    expect(row.event_time_display).toMatch(/17:44:10/);
    expect(row.event_time_display).toMatch(/07\/10\/2026/);
  });

  it('maps auth.log and journald copies of one login to the same wall second', () => {
    const authLine =
      'Oct 26 14:32:56 host sshd[1]: Accepted password for root from 192.168.0.168 port 1 ssh2';
    const journalLine =
      '2026-10-26T09:02:56.000000+00:00 host sshd[1]: Accepted password for root from 192.168.0.168 port 1 ssh2';
    const authSec = linuxWallSecondFromLine(authLine, new Date('2026-10-26T14:32:56.000Z'));
    const journalSec = linuxWallSecondFromLine(journalLine, new Date('2026-10-26T09:02:56.000Z'));
    expect(authSec).toBe(journalSec);
  });

  it('builds SQL sort that shifts RFC3164 faux UTC for mixed-asset lists', () => {
    expect(sqlEventTimeSortExpr('d')).toContain("interval '1 minute'");
    expect(sqlEventTimeSortExpr('d')).toContain('raw_line');
  });

  it('shows journal ISO instant in Asia/Kolkata (18:02 for 12:32 UTC)', () => {
    const raw =
      '2026-10-07T12:32:23.845229+00:00 test sshd[192294]: Accepted password for user from 192.168.7.56 port 51263 ssh2';
    const display = extractLogTimestampDisplay(raw);
    expect(display).toMatch(/18:02:23/);
    expect(enrichEventRowTimes({ raw_line: raw, event_time: '2026-10-07T12:32:23.845Z' }).event_time_display).toMatch(
      /18:02:23/,
    );
  });
});
