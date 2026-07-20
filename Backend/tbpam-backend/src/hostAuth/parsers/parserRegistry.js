import { parseLinuxRsyslogMessage } from './linuxRsyslogParser.js';
import { parseWindowsAuthEvent } from './windowsEventParser.js';

/** @typedef {'linux'|'windows'} SourceOs */
/** @typedef {'rsyslog_udp'|'rsyslog_tcp'|'http_json'} CollectorType */

/**
 * OS-specific parser registry. Collectors call `parseBySource` with source OS hint.
 */
export const parserRegistry = {
    linux: {
        rsyslog_udp: parseLinuxRsyslogMessage,
        rsyslog_tcp: parseLinuxRsyslogMessage,
        http_json: (payload, receivedAt) => {
            if (typeof payload === 'string') return parseLinuxRsyslogMessage(payload, receivedAt);
            return parseLinuxRsyslogMessage(payload?.message || payload?.raw_message || '', receivedAt);
        },
    },
    windows: {
        http_json: parseWindowsAuthEvent,
        rsyslog_udp: null,
        rsyslog_tcp: null,
    },
};

/**
 * @param {SourceOs} sourceOs
 * @param {CollectorType} collectorType
 * @param {string|object} payload
 * @param {Date} [receivedAt]
 */
export const parseBySource = (sourceOs, collectorType, payload, receivedAt = new Date()) => {
    const osParsers = parserRegistry[sourceOs];
    if (!osParsers) {
        return { ok: false, error: `unsupported_source_os:${sourceOs}` };
    }
    const parser = osParsers[collectorType];
    if (!parser) {
        return { ok: false, error: `unsupported_collector:${sourceOs}/${collectorType}` };
    }
    return parser(payload, receivedAt);
};

export default parserRegistry;
