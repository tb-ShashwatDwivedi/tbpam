/**
 * Windows Security event-log pull parser (WinRM transport).
 *
 * Same job as linuxPullParser.js — turn one raw log line into the normalized shape the
 * direct-access repository and correlator already consume. Only the source differs: Windows
 * Security log instead of /var/log/auth.log.
 *
 * Windows writes several events per interactive logon (4624 + 4626 + 4648 + ticket events),
 * exactly like sshd writes "Accepted" + "pam_unix session opened". WINDOWS_LOGON_SIGNAL keeps
 * only the two that actually describe a login attempt:
 *   4624 successful logon   → the equivalent of sshd "Accepted ..."
 *   4625 failed logon       → the equivalent of sshd "Failed ..."
 */

/** Kept to login attempts. 4626 (service ticket) / 4648 (explicit creds) are echoes. */
export const WINDOWS_LOGON_EVENT_IDS = [4624, 4625];

const LOGON_TYPE_LABELS = {
  2: 'interactive',
  3: 'network',
  4: 'batch',
  5: 'service',
  7: 'unlock',
  8: 'networkcleartext',
  9: 'newcredentials',
  10: 'rdp',
  11: 'cachedinteractive',
};

/** 4624 = success, 4625 = failure. Mirrors sshd Accepted/Failed. */
const eventIdToAuthResult = (eventId) => (Number(eventId) === 4625 ? 'failed' : 'accepted');

const normalizeIp = (ip) => {
  const v = String(ip ?? '').trim();
  if (!v || v === '-' || v === '::1' || v === '127.0.0.1' || v === 'LOCAL') return null;
  return v;
};

const normalizeName = (v) => {
  const s = String(v ?? '').trim();
  return !s || s === '-' ? null : s;
};

/**
 * PowerShell `ConvertTo-Json` returns an object when a single event is emitted and an array
 * otherwise. Force an array so callers never branch on cardinality.
 */
const toEventArray = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    // Some hosts wrap a single record as { Value: {...} }.
    if (payload.Value && typeof payload.Value === 'object') return [payload.Value];
    return [payload];
  }
  return [];
};

/**
 * Accepts one JSON object or a JSON array of them (already parsed).
 * @param {object|object[]} payload
 * @param {Date} [referenceDate]
 */
export const parseWindowsEventRecord = (payload, referenceDate = new Date()) => {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'invalid_event_payload' };
  }

  const eventId = Number(payload.EventId ?? payload.eventId ?? payload.Id ?? payload.id);
  if (!WINDOWS_LOGON_EVENT_IDS.includes(eventId)) {
    return { ok: false, error: 'unsupported_event_id' };
  }

  const eventTime = new Date(payload.TimeCreated ?? payload.timeCreated ?? payload.timestamp ?? '');
  if (Number.isNaN(eventTime.getTime())) {
    return { ok: false, error: 'invalid_event_time' };
  }

  const user = normalizeName(payload.User ?? payload.TargetUserName);
  const domain = normalizeName(payload.Domain ?? payload.TargetDomainName);
  const username = domain && user ? `${domain}\\${user}` : user;
  const sourceClientIp = normalizeIp(payload.IpAddress ?? payload.ipAddress);
  const logonType = payload.LogonType ?? payload.logonType ?? null;
  const authMethod = LOGON_TYPE_LABELS[Number(logonType)] || String(logonType ?? 'unknown');
  const hostname = normalizeName(payload.Computer ?? payload.computer) || null;
  const authResult = eventIdToAuthResult(eventId);

  if (!username) {
    return { ok: false, error: 'missing_username' };
  }

  // Canonical one-line message, same shape as sshd's "Accepted password for root from 1.2.3.4".
  // This keeps the existing Linux SQL signal + dedupe rules valid for Windows rows too.
  const verb = authResult === 'accepted' ? 'Accepted' : 'Failed';
  const message = sourceClientIp
    ? `${verb} ${authMethod} for ${username} from ${sourceClientIp}`
    : `${verb} ${authMethod} for ${username}`;

  return {
    ok: true,
    data: {
      sourceOs: 'windows',
      eventTime,
      hostname,
      hostIp: null,
      username,
      sourceClientIp,
      processName: 'Security',
      pid: null,
      authResult,
      authMethod,
      message,
      normalized: {
        eventId,
        recordId: payload.RecordId ?? null,
        logonType: logonType == null ? null : String(logonType),
        workstation: normalizeName(payload.Workstation ?? payload.WorkstationName),
        status: payload.Status ?? null,
      },
      // Kept so the UI can show the actual event, not just our canonical one-liner.
      rawRecord: payload,
    },
  };
};

/**
 * Ansible wraps stdout in a `PLAY [all] *** / ok: [host] => … / PLAY RECAP` banner.
 *
 * Walks lines and tries a bounded number of parses per line, so the work stays linear in the
 * payload. Measured cost is dominated by the unavoidable JSON.parse of the body (~10ms for a
 * 900-event pull), so this is a predictable-bounds cleanup rather than a speed fix.
 */
const scanForJson = (text) => {
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Strip the `ok: [hostname] => ` prefix ansible puts in front of module output.
    let candidate = trimmed;
    if (/^ok:/i.test(trimmed)) {
      const arrow = trimmed.indexOf('=>');
      if (arrow < 0) continue;
      candidate = trimmed.slice(arrow + 2).trim();
    }

    const first = candidate[0];
    if (first !== '[' && first !== '{') continue;

    try {
      const value = JSON.parse(candidate);
      if (value && typeof value === 'object') return value;
    } catch {
      // Trailing text after the JSON (e.g. a recap on the same line) — retry trimmed to the
      // matching last brace/bracket.
      for (const close of [candidate.lastIndexOf('}'), candidate.lastIndexOf(']')]) {
        if (close <= 0) continue;
        try {
          const value = JSON.parse(candidate.slice(0, close + 1));
          if (value && typeof value === 'object') return value;
        } catch {
          /* next candidate */
        }
      }
    }
  }
  return null;
};

/** Records mapped between event-loop yields while parsing a large pull. */
const YIELD_EVERY = 100;

/**
 * Parse the stdout of one Get-WinEvent run.
 * @param {string} stdout - JSON array (or single object) from ConvertTo-Json
 * @param {Date} [referenceDate]
 */
export const parseWindowsEventLog = (stdout, referenceDate = new Date()) => {
  const raw = String(stdout || '').trim();
  if (!raw) return { ok: false, error: 'empty_message' };

  const parsed = scanForJson(raw);
  if (!parsed) return { ok: false, error: 'invalid_json' };

  const records = toEventArray(parsed);
  const events = [];
  let skipped = 0;
  for (const record of records) {
    const result = parseWindowsEventRecord(record, referenceDate);
    if (result.ok) events.push(result.data);
    else skipped += 1;
  }
  return { ok: true, events, skipped };
};

/**
 * Same result as parseWindowsEventLog, but hands the event loop back every YIELD_EVERY records.
 *
 * The collector runs inside the API process. A normal 900-event pull costs ~10ms of mapping, so
 * this is a worst-case guard (e.g. a much larger maxEvents) rather than a fix for an observed
 * stall — the collector's real database pressure came from one INSERT per event, now batched.
 */
export const parseWindowsEventLogAsync = async (stdout, referenceDate = new Date()) => {
  const raw = String(stdout || '').trim();
  if (!raw) return { ok: false, error: 'empty_message' };

  const parsed = scanForJson(raw);
  if (!parsed) return { ok: false, error: 'invalid_json' };

  const records = toEventArray(parsed);
  const events = [];
  let skipped = 0;
  for (let i = 0; i < records.length; i += 1) {
    const result = parseWindowsEventRecord(records[i], referenceDate);
    if (result.ok) events.push(result.data);
    else skipped += 1;
    if ((i + 1) % YIELD_EVERY === 0) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  return { ok: true, events, skipped };
};

/** SQL twin of the Windows logon rule, so list queries keep Windows rows. */
export const WINDOWS_LOGIN_SIGNAL_SQL = `(
  (e.source_os = 'windows' AND e.message ILIKE 'Accepted % for %')
  OR (e.source_os = 'windows' AND e.message ILIKE 'Failed % for %')
)`;

export default parseWindowsEventLog;