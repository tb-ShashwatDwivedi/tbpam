import { parseLinuxRsyslogMessage } from '../../hostAuth/parsers/linuxRsyslogParser.js';
import { getLinuxPullParseOptions } from '../time/logEventTime.js';

/** auth.log / journal short-iso: 2026-10-07T15:31:50.143524+05:30 host sshd[1625845]: message */
const JOURNAL_SHORT_ISO =
  /^(\d{4}-\d{2}-\d{2}T[^\s]+)\s+(\S+)\s+([^\s]+):\s*(.*)$/s;

/**
 * journalctl short-iso line → synthetic RFC3164-style line for shared message parser.
 */
export const journalLineToSyslog = (line) => {
  const trimmed = String(line || '').trim();
  const m = trimmed.match(JOURNAL_SHORT_ISO);
  if (!m) return trimmed;
  const [, , hostname, processTag, message] = m;
  return `Jan  1 00:00:00 ${hostname} ${processTag}: ${message}`;
};

const RFC3164_PREFIX =
  /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(\S+)\s+([^\s]+):\s*(.*)$/s;

const parseSshdProbeMessage = (message, processName, hostname, eventTime) => {
  const msg = String(message || '');
  let m = msg.match(
    /Connection reset by authenticating user (\S+)\s+(\d{1,3}(?:\.\d{1,3}){3})/i,
  );
  if (m) {
    return {
      sourceOs: 'linux',
      eventTime,
      hostname,
      hostIp: null,
      username: m[1],
      sourceClientIp: m[2],
      processName: processName || 'sshd',
      authResult: 'failed',
      authMethod: 'probe',
      message: msg,
    };
  }
  m = msg.match(/Connection closed by (\d{1,3}(?:\.\d{1,3}){3})/i);
  if (m) {
    return {
      sourceOs: 'linux',
      eventTime,
      hostname,
      hostIp: null,
      username: null,
      sourceClientIp: m[1],
      processName: processName || 'sshd',
      authResult: 'failed',
      authMethod: 'probe',
      message: msg,
    };
  }
  return null;
};

/**
 * One sshd result line per login. Same text on every Linux auth.log, so one rule covers every host.
 * Drops the echoes: pam session opened/closed, systemd-logind, disconnect, cron, preauth scanner closes.
 * Example kept: "Accepted password for root from 192.168.0.54 port 58914 ssh2"
 */
const SSH_LOGIN_SIGNAL =
  /^(Accepted|Failed)\s+\S+\s+for\s+\S+\s+from\s+\S+|^Invalid user\s+\S+\s+from\s+\S+/i;

export const isSshLoginSignal = (message) =>
  SSH_LOGIN_SIGNAL.test(String(message || '').trim());

/** SQL twin of isSshLoginSignal — keep list and collector on the same rule. */
export const SSH_LOGIN_SIGNAL_SQL = `(
  e.message ILIKE 'Accepted % for % from %'
  OR e.message ILIKE 'Failed % for % from %'
  OR e.message ILIKE 'Invalid user % from %'
)`;

const finalizeAuthEvent = (data) => {
  const { authResult, username } = data;
  if (authResult === 'failed') {
    return { ok: true, data };
  }
  if (!username && authResult === 'other') {
    return { ok: false, error: 'not_auth_event' };
  }
  if (!['accepted', 'failed', 'session_opened'].includes(authResult)) {
    return { ok: false, error: 'ignored_auth_result' };
  }
  return { ok: true, data };
};

/**
 * @param {string} rawLine
 * @param {Date} [referenceDate]
 */
export const parseLinuxPullLine = (rawLine, referenceDate = new Date()) => {
  const parseOptions = getLinuxPullParseOptions();
  const trimmed = String(rawLine || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'empty_message' };
  }

  const journalMatch = trimmed.match(JOURNAL_SHORT_ISO);
  if (journalMatch) {
    const [, isoTs, hostname, processTag, message] = journalMatch;
    const eventTime = new Date(isoTs);
    const probe = parseSshdProbeMessage(message, processTag, hostname, eventTime);
    if (probe) return { ok: true, data: probe };

    const synthetic = `Jan  1 00:00:00 ${hostname} ${processTag}: ${message}`;
    const parsed = parseLinuxRsyslogMessage(synthetic, eventTime, parseOptions);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    parsed.data.eventTime = Number.isNaN(eventTime.getTime()) ? parsed.data.eventTime : eventTime;
    parsed.data.hostname = hostname;
    return finalizeAuthEvent(parsed.data);
  }

  const rfcMatch = trimmed.match(RFC3164_PREFIX);
  if (rfcMatch) {
    const [, , hostname, processTag, message] = rfcMatch;
    const headerParsed = parseLinuxRsyslogMessage(trimmed, referenceDate, parseOptions);
    const eventTime = headerParsed.ok ? headerParsed.data.eventTime : referenceDate;
    const probe = parseSshdProbeMessage(message, processTag, hostname, eventTime);
    if (probe) return { ok: true, data: probe };
  }

  const parsed = parseLinuxRsyslogMessage(trimmed, referenceDate, parseOptions);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  if (parsed.data.authResult === 'other') {
    const probe = parseSshdProbeMessage(
      parsed.data.message,
      parsed.data.processName,
      parsed.data.hostname,
      parsed.data.eventTime,
    );
    if (probe) return { ok: true, data: probe };
  }

  return finalizeAuthEvent(parsed.data);
};

export default parseLinuxPullLine;
