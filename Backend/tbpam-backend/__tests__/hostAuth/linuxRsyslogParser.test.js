import { describe, it, expect } from '@jest/globals';
import { parseLinuxRsyslogMessage } from '../../src/hostAuth/parsers/linuxRsyslogParser.js';
import { normalizeHostAuthEvent, buildRawFingerprint } from '../../src/hostAuth/normalizer/hostAuthNormalizer.js';

describe('linuxRsyslogParser', () => {
    it('parses RFC3164 sshd accepted publickey line', () => {
        const raw = 'Apr 10 12:00:01 web01 sshd[1234]: Accepted publickey for deploy from 10.0.0.5 port 22 ssh2';
        const result = parseLinuxRsyslogMessage(raw, new Date('2026-04-10T12:00:05Z'));
        expect(result.ok).toBe(true);
        expect(result.data.username).toBe('deploy');
        expect(result.data.sourceClientIp).toBe('10.0.0.5');
        expect(result.data.authResult).toBe('accepted');
        expect(result.data.hostname).toBe('web01');
        expect(result.data.processName).toBe('sshd');
        expect(result.data.pid).toBe(1234);
    });

    it('parses RFC5424 syslog envelope with pri', () => {
        const raw = '<134>1 2026-04-10T12:00:01.000Z db01 sshd 4321 - - Accepted password for admin from 192.168.1.20 port 51555 ssh2';
        const result = parseLinuxRsyslogMessage(raw);
        expect(result.ok).toBe(true);
        expect(result.data.username).toBe('admin');
        expect(result.data.sourceClientIp).toBe('192.168.1.20');
        expect(result.data.authMethod).toBe('password');
    });

    it('parses failed password attempt', () => {
        const raw = 'Apr 10 12:01:00 app01 sshd[999]: Failed password for invalid user hacker from 203.0.113.9 port 4444 ssh2';
        const result = parseLinuxRsyslogMessage(raw, new Date('2026-04-10T12:01:00Z'));
        expect(result.ok).toBe(true);
        expect(result.data.authResult).toBe('failed');
        expect(result.data.username).toBe('hacker');
    });

    it('returns error for empty message', () => {
        expect(parseLinuxRsyslogMessage('').ok).toBe(false);
    });
});

describe('hostAuthNormalizer', () => {
    it('normalizes parsed linux event and builds fingerprint', () => {
        const parsed = parseLinuxRsyslogMessage(
            'Apr 10 12:00:01 web01 sshd[1]: Accepted publickey for deploy from 10.0.0.5 port 22 ssh2',
            new Date('2026-04-10T12:00:05Z')
        );
        const normalized = normalizeHostAuthEvent(parsed);
        expect(normalized.ok).toBe(true);
        expect(normalized.data.username).toBe('deploy');
        expect(normalized.data.hostname).toBe('web01');
        expect(normalized.data.ingestFingerprint).toHaveLength(64);
    });

    it('dedupe fingerprint is stable for same raw message', () => {
        const raw = 'Apr 10 12:00:01 web01 sshd[1]: Accepted publickey for deploy from 10.0.0.5 port 22 ssh2';
        const a = buildRawFingerprint('linux', 'rsyslog_udp', raw);
        const b = buildRawFingerprint('linux', 'rsyslog_udp', raw);
        expect(a).toBe(b);
    });
});
