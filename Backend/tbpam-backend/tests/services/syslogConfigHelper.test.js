import {
    parseSyslogFromProperties,
    updateSyslogConfiguration,
    disableSyslogConfiguration,
    syslogConfigsMatch,
    normalizeSyslogConfig,
} from '../../src/helpers/syslogConfigHelper.js';

describe('parseSyslogFromProperties', () => {
    it('returns null when syslog is disabled or incomplete', () => {
        expect(parseSyslogFromProperties('#Syslog\naudit.enable=false')).toBeNull();
        expect(parseSyslogFromProperties('audit.enable=true')).toBeNull();
    });

    it('uses the last duplicate audit.syslog values in the file', () => {
        const content = [
            '#Syslog',
            'audit.enable=true',
            'audit.format=rfc5424',
            'audit.syslog.transport=udp',
            'audit.syslog.host=192.168.0.149',
            'audit.syslog.port=514',
            '',
            '#Syslog',
            'audit.enable=true',
            'audit.format=rfc5424',
            'audit.syslog.transport=udp',
            'audit.syslog.host=192.168.0.148',
            'audit.syslog.port=1516',
        ].join('\n');

        expect(parseSyslogFromProperties(content)).toMatchObject({
            host: '192.168.0.148',
            port: 1516,
            protocol: 'udp',
            format: 'rfc5424',
        });
    });
});

describe('updateSyslogConfiguration', () => {
    it('removes all syslog blocks and writes a single canonical section', () => {
        const input = [
            'other=value',
            '#Syslog',
            'audit.enable=true',
            'audit.syslog.host=192.168.0.149',
            'audit.syslog.port=514',
            'audit.syslog.transport=udp',
            'audit.format=rfc5424',
            '#SMTP',
            'smtp-hostname: smtp.example.com',
            '#Syslog',
            'audit.enable=true',
            'audit.syslog.host=192.168.0.148',
            'audit.syslog.port=1516',
            'audit.syslog.transport=udp',
            'audit.format=rfc5424',
        ].join('\n');

        const output = updateSyslogConfiguration(input, {
            protocol: 'tcp',
            host: '192.168.0.220',
            port: 514,
            format: 'rfc5424',
        });

        expect(output.match(/#Syslog/g)).toHaveLength(1);
        expect(output).toContain('audit.syslog.host=192.168.0.220');
        expect(output).toContain('audit.syslog.transport=tcp');
        expect(output).not.toContain('192.168.0.149');
        expect(output).not.toContain('192.168.0.148');
    });
});

describe('disableSyslogConfiguration', () => {
    it('removes syslog keys from guacamole.properties', () => {
        const input = [
            'other=value',
            '#Syslog',
            'audit.enable=true',
            'audit.syslog.host=192.168.0.148',
            'audit.syslog.port=1516',
            'audit.syslog.transport=udp',
            'audit.format=rfc5424',
        ].join('\n');

        const output = disableSyslogConfiguration(input);

        expect(output).toContain('other=value');
        expect(output).not.toContain('audit.syslog.host');
        expect(output).not.toContain('#Syslog');
    });
});

describe('syslogConfigsMatch', () => {
    it('compares operational fields case-insensitively', () => {
        expect(
            syslogConfigsMatch(
                { protocol: 'UDP', host: '10.0.0.1', port: '514', format: 'RFC5424' },
                { protocol: 'udp', host: '10.0.0.1', port: 514, format: 'rfc5424' },
            ),
        ).toBe(true);
        expect(
            syslogConfigsMatch(
                normalizeSyslogConfig({ protocol: 'udp', host: '10.0.0.1', port: 514, format: 'rfc5424' }),
                { protocol: 'tcp', host: '10.0.0.1', port: 514, format: 'rfc5424' },
            ),
        ).toBe(false);
    });
});
