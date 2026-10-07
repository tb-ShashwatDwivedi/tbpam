import { parseLinuxPullLine, journalLineToSyslog } from '../../src/directAccess/parsers/linuxPullParser.js';

describe('linuxPullParser', () => {
  it('parses auth.log ISO timestamp failed password (Debian)', () => {
    const line = '2026-10-07T15:31:50.143524+05:30 pawan sshd[1625845]: Failed password for root from 192.168.0.54 port 58128 ssh2';
    const parsed = parseLinuxPullLine(line);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.username).toBe('root');
    expect(parsed.data.sourceClientIp).toBe('192.168.0.54');
    expect(parsed.data.authResult).toBe('failed');
  });

  it('parses RFC3164 Connection closed preauth probe', () => {
    const line =
      'Oct  7 08:17:33 arpitarai1 sshd[1235376]: Connection closed by 192.168.3.159 port 54920 [preauth]';
    const parsed = parseLinuxPullLine(line, new Date('2026-10-07T12:00:00Z'));
    expect(parsed.ok).toBe(true);
    expect(parsed.data.sourceClientIp).toBe('192.168.3.159');
    expect(parsed.data.authResult).toBe('failed');
    expect(parsed.data.authMethod).toBe('probe');
  });

  it('parses journal short-iso sshd accepted line', () => {
    const line = '2024-06-01T10:00:00+0000 web01 sshd[999]: Accepted password for root from 203.0.113.10 port 4242 ssh2';
    const syslog = journalLineToSyslog(line);
    expect(syslog).toContain('Accepted password for root');
    const parsed = parseLinuxPullLine(line);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.username).toBe('root');
    expect(parsed.data.sourceClientIp).toBe('203.0.113.10');
    expect(parsed.data.authResult).toBe('accepted');
  });
});
