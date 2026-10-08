import { describe, it, expect } from '@jest/globals';
import { parseLinuxRsyslogMessage } from '../../src/hostAuth/parsers/linuxRsyslogParser.js';
import { normalizeHostAuthEvent } from '../../src/hostAuth/normalizer/hostAuthNormalizer.js';

/**
 * One SSH login writes a small cluster of lines. Only one of them describes the login; the rest
 * are echoes of it. This is the duplicate that showed up in the UI: the "Accepted" line was kept
 * and the PAM "session opened" echo became a second entry for the same login.
 */
const LOGIN_CLUSTER = [
  'Oct  8 09:58:38 arpitarai1 sshd[1274060]: Accepted password for root from 192.168.7.41 port 50514 ssh2',
  'Oct  8 09:58:38 arpitarai1 sshd[1274060]: pam_unix(sshd:session): session opened for user root(uid=0) by (uid=0)',
];

const normalize = (raw, receivedAt) =>
  normalizeHostAuthEvent(parseLinuxRsyslogMessage(raw, receivedAt));

describe('one login -> one entry', () => {
  const receivedAt = new Date('2026-10-08T04:28:40Z');

  it('keeps the sshd Accepted line — it carries the source IP', () => {
    const res = normalize(LOGIN_CLUSTER[0], receivedAt);
    expect(res.ok).toBe(true);
    expect(res.skip).toBeUndefined();
    expect(res.data).toMatchObject({
      username: 'root',
      sourceClientIp: '192.168.7.41',
      authResult: 'accepted',
    });
  });

  it('drops the pam_unix session-opened echo of that same login', () => {
    const res = normalize(LOGIN_CLUSTER[1], receivedAt);
    expect(res.ok).toBe(true);
    expect(res.skip).toBe(true);
    expect(res.reason).toBe('non_success_auth_event');
  });

  it('still drops a failed authentication, and never by mistake keeps an echo', () => {
    const res = normalize(
      'Oct  8 09:58:37 arpitarai1 sshd[1273999]: Failed password for root from 203.0.113.9 port 50512 ssh2',
      receivedAt,
    );
    // correlateOnlyAccepted drops failures by design (direct access = successful bypass).
    expect(res.ok).toBe(true);
    expect(res.skip).toBe(true);
  });

  it('normalizes exactly one entry for the whole cluster', () => {
    const kept = LOGIN_CLUSTER.filter((raw) => {
      const res = normalize(raw, receivedAt);
      return res.ok && !res.skip;
    });
    expect(kept).toHaveLength(1);
    expect(kept[0]).toContain('Accepted password');
  });
});