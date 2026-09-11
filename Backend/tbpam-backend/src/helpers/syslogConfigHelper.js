import { createHash } from 'crypto';

const SYSLOG_PROPERTY_KEYS = new Set([
    'audit.enable',
    'audit.format',
    'audit.syslog.transport',
    'audit.syslog.host',
    'audit.syslog.port',
]);

const SYSLOG_COMPARE_KEYS = ['protocol', 'host', 'port', 'format'];

export const parsePropertyLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return null;

    const match = trimmed.match(/^([^:=]+)[:=]\s*(.*)$/);
    if (!match) return null;

    return { key: match[1].trim(), value: match[2].trim() };
};

export const parseSyslogFromProperties = (content) => {
    const found = {};

    for (const line of content.split('\n')) {
        const parsed = parsePropertyLine(line);
        if (parsed && SYSLOG_PROPERTY_KEYS.has(parsed.key)) {
            found[parsed.key] = parsed.value;
        }
    }

    if (found['audit.enable'] !== 'true' || !found['audit.syslog.host'] || !found['audit.syslog.transport']) {
        return null;
    }

    return {
        syslogName: 'guacamole-syslog',
        protocol: found['audit.syslog.transport'].toLowerCase(),
        host: found['audit.syslog.host'],
        port: parseInt(found['audit.syslog.port'], 10) || 514,
        format: (found['audit.format'] || 'rfc5424').toLowerCase(),
        updatedAt: new Date().toISOString(),
        source: 'guacamole.properties',
    };
};

export const updateSyslogConfiguration = (fileContent, config) => {
    const filtered = fileContent.split('\n').filter((line) => {
        const trimmed = line.trim();
        if (trimmed === '#Syslog') return false;
        if (!trimmed || trimmed.startsWith('#')) return true;

        const parsed = parsePropertyLine(line);
        return !(parsed && SYSLOG_PROPERTY_KEYS.has(parsed.key));
    });

    while (filtered.length > 0 && filtered[filtered.length - 1].trim() === '') {
        filtered.pop();
    }

    const newSyslogConfig = [
        '#Syslog',
        'audit.enable=true',
        `audit.format=${config.format}`,
        `audit.syslog.transport=${config.protocol}`,
        `audit.syslog.host=${config.host}`,
        `audit.syslog.port=${config.port}`,
    ];

    return [...filtered, '', ...newSyslogConfig, ''].join('\n');
};

export const disableSyslogConfiguration = (fileContent) => {
    const filtered = fileContent.split('\n').filter((line) => {
        const trimmed = line.trim();
        if (trimmed === '#Syslog') return false;
        if (!trimmed || trimmed.startsWith('#')) return true;

        const parsed = parsePropertyLine(line);
        return !(parsed && SYSLOG_PROPERTY_KEYS.has(parsed.key));
    });

    while (filtered.length > 0 && filtered[filtered.length - 1].trim() === '') {
        filtered.pop();
    }

    return filtered.length ? `${filtered.join('\n')}\n` : '';
};

export const normalizeSyslogConfig = (config) => {
    if (!config) return null;

    return {
        syslogName: String(config.syslogName || config.name || 'guacamole-syslog').trim(),
        protocol: String(config.protocol || '').toLowerCase(),
        host: String(config.host || '').trim(),
        port: parseInt(config.port, 10) || 514,
        format: String(config.format || 'rfc5424').toLowerCase(),
    };
};

export const syslogConfigsMatch = (a, b) => {
    const left = normalizeSyslogConfig(a);
    const right = normalizeSyslogConfig(b);
    if (!left || !right) return false;

    return SYSLOG_COMPARE_KEYS.every((key) => left[key] === right[key]);
};

export const syslogConfigFingerprint = (config) => {
    const normalized = normalizeSyslogConfig(config);
    if (!normalized) return null;
    return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
};
