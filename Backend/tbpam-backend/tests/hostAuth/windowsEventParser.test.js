import { describe, it, expect } from '@jest/globals';
import { parseWindowsAuthEvent } from '../../src/hostAuth/parsers/windowsEventParser.js';
import { normalizeHostAuthEvent } from '../../src/hostAuth/normalizer/hostAuthNormalizer.js';

describe('windowsEventParser', () => {
    it('parses Windows 4624 JSON payload', () => {
        const payload = {
            event_id: 4624,
            hostname: 'WIN-SRV01',
            event_time: '2026-04-10T12:00:00.000Z',
            EventData: {
                TargetUserName: 'Administrator',
                TargetDomainName: 'CORP',
                IpAddress: '203.0.113.50',
                LogonType: '10',
                WorkstationName: 'LAPTOP01',
            },
        };
        const result = parseWindowsAuthEvent(payload);
        expect(result.ok).toBe(true);
        expect(result.data.username).toBe('CORP\\Administrator');
        expect(result.data.sourceClientIp).toBe('203.0.113.50');
        expect(result.data.authMethod).toBe('rdp');
        expect(result.data.hostname).toBe('WIN-SRV01');
    });

    it('rejects unsupported event ids', () => {
        const result = parseWindowsAuthEvent({ event_id: 4625, username: 'x' });
        expect(result.ok).toBe(false);
    });
});

describe('windows normalizer integration', () => {
    it('normalizes accepted Windows event for pipeline', () => {
        const parsed = parseWindowsAuthEvent({
            event_id: 4624,
            hostname: 'win01',
            event_time: '2026-04-10T12:00:00.000Z',
            EventData: {
                TargetUserName: 'ops',
                IpAddress: '10.1.1.5',
                LogonType: '10',
            },
        });
        const normalized = normalizeHostAuthEvent(parsed);
        expect(normalized.ok).toBe(true);
        expect(normalized.data.sourceOs).toBe('windows');
    });
});
