/**
 * Linux rsyslog auth.log parser (RFC3164 / RFC5424 syslog envelope + message body).
 */

const MONTHS = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

const SSHD_ACCEPTED = /Accepted\s+(?<method>password|publickey|keyboard-interactive(?:\/[\w-]+)?)\s+for\s+(?<user>[^\s]+)\s+from\s+(?<src>[^\s]+)\s+port\s+(?<port>\d+)/i;
const SSHD_FAILED = /Failed\s+(?<method>password|publickey|none)\s+for\s+(?<user>[^\s]+)\s+from\s+(?<src>[^\s]+)/i;
const SSHD_INVALID = /Invalid\s+user\s+(?<user>[^\s]+)\s+from\s+(?<src>[^\s]+)/i;
const PAM_SESSION = /pam_unix\((?<proc>[^:]+)(?::session)?\):\s*session\s+opened\s+for\s+user\s+(?<user>[^\s]+)(?:\s+by\s+\(uid=\d+\))?/i;
const SUDO_SESSION = /sudo:\s+(?<user>[^\s:]+)\s*:\s*(?<tty>[^\s;]+)?(?:;\s*)?(?<rest>.*)/i;

const stripSyslogPri = (line) => {
    const trimmed = line.trim();
    const priMatch = trimmed.match(/^<\d+>(.*)$/);
    return priMatch ? priMatch[1].trim() : trimmed;
};

const parseRfc5424Header = (line) => {
    const match = line.match(
        /^(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+|-)\s+(.*)$/s
    );
    if (!match) return null;
    const [, , timestamp, hostname, appName, procid] = match;
    return {
        timestamp,
        hostname: hostname === '-' ? null : hostname,
        processName: appName === '-' ? null : appName,
        pid: procid && procid !== '-' ? Number.parseInt(procid, 10) || null : null,
        message: match[8],
    };
};

const parseRfc3164Header = (line) => {
    const match = line.match(
        /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(\S+)\s+([^:\s]+(?:\[[^\]]+\])?)?:\s*(.*)$/s
    );
    if (!match) return null;
    const [, tsPart, hostname, tag, message] = match;
    let processName = tag;
    let pid = null;
    const pidMatch = tag?.match(/^(.+)\[(\d+)\]$/);
    if (pidMatch) {
        processName = pidMatch[1];
        pid = Number.parseInt(pidMatch[2], 10);
    }
    return {
        timestamp: tsPart,
        hostname,
        processName,
        pid,
        message,
    };
};

const parseSyslogTimestamp = (value, referenceDate = new Date(), parseOptions = {}) => {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const rfc3164 = value.match(/^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})$/);
    if (rfc3164) {
        const [, mon, day, hh, mm, ss] = rfc3164;
        const month = MONTHS[mon];
        if (month == null) return null;
        const year = referenceDate.getFullYear();
        const offsetMin = parseOptions.wallClockUtcOffsetMinutes;
        let candidate;
        if (Number.isFinite(offsetMin)) {
            let utcMs = Date.UTC(year, month, Number(day), Number(hh), Number(mm), Number(ss));
            utcMs -= offsetMin * 60 * 1000;
            candidate = new Date(utcMs);
            if (candidate.getTime() > referenceDate.getTime() + 86400000) {
                utcMs = Date.UTC(year - 1, month, Number(day), Number(hh), Number(mm), Number(ss));
                utcMs -= offsetMin * 60 * 1000;
                candidate = new Date(utcMs);
            }
        } else {
            candidate = new Date(year, month, Number(day), Number(hh), Number(mm), Number(ss));
            if (candidate.getTime() > referenceDate.getTime() + 86400000) {
                candidate.setFullYear(year - 1);
            }
        }
        return candidate;
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
};

const parseAuthMessage = (message, processName) => {
    let m = message.match(SSHD_ACCEPTED);
    if (m?.groups) {
        return {
            username: m.groups.user,
            sourceClientIp: m.groups.src,
            authResult: 'accepted',
            authMethod: m.groups.method?.split('/')[0]?.toLowerCase() || 'unknown',
            processName: processName || 'sshd',
        };
    }
    m = message.match(SSHD_FAILED);
    if (m?.groups) {
        return {
            username: m.groups.user,
            sourceClientIp: m.groups.src,
            authResult: 'failed',
            authMethod: m.groups.method?.toLowerCase() || 'unknown',
            processName: processName || 'sshd',
        };
    }
    m = message.match(SSHD_INVALID);
    if (m?.groups) {
        return {
            username: m.groups.user,
            sourceClientIp: m.groups.src,
            authResult: 'failed',
            authMethod: 'unknown',
            processName: processName || 'sshd',
        };
    }
    m = message.match(PAM_SESSION);
    if (m?.groups) {
        return {
            username: m.groups.user,
            sourceClientIp: null,
            authResult: 'session_opened',
            authMethod: 'pam',
            processName: m.groups.proc || processName || 'sshd',
        };
    }
    m = message.match(SUDO_SESSION);
    if (m?.groups) {
        return {
            username: m.groups.user,
            sourceClientIp: null,
            authResult: 'other',
            authMethod: 'sudo',
            processName: 'sudo',
        };
    }
    return {
        username: null,
        sourceClientIp: null,
        authResult: 'other',
        authMethod: null,
        processName: processName || null,
    };
};

/**
 * @param {string} rawMessage
 * @param {Date} [receivedAt]
 * @returns {{ ok: boolean, data?: object, error?: string }}
 */
export const parseLinuxRsyslogMessage = (rawMessage, receivedAt = new Date(), parseOptions = {}) => {
    if (!rawMessage || !String(rawMessage).trim()) {
        return { ok: false, error: 'empty_message' };
    }

    const line = stripSyslogPri(String(rawMessage).trim());
    const header = parseRfc5424Header(line) || parseRfc3164Header(line);
    if (!header) {
        return { ok: false, error: 'unrecognized_syslog_format' };
    }

    const eventTime = parseSyslogTimestamp(header.timestamp, receivedAt, parseOptions) || receivedAt;
    const auth = parseAuthMessage(header.message, header.processName);

    return {
        ok: true,
        data: {
            sourceOs: 'linux',
            eventTime,
            hostname: header.hostname,
            hostIp: null,
            username: auth.username,
            sourceClientIp: auth.sourceClientIp,
            processName: auth.processName,
            pid: header.pid,
            authResult: auth.authResult,
            authMethod: auth.authMethod,
            message: header.message,
            normalized: {
                syslogFormat: parseRfc5424Header(line) ? 'rfc5424' : 'rfc3164',
                syslogTimestamp: header.timestamp,
                tag: header.processName,
            },
        },
    };
};

export default parseLinuxRsyslogMessage;
