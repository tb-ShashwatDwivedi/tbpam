import { createSSHConnection, executeSSHCommand } from '../../helpers/helpers.js';
import { directAccessConfig } from '../config/directAccessConfig.js';
import { parseLinuxPullLine, isSshLoginSignal } from '../parsers/linuxPullParser.js';
import { resolveCollectorCredentials } from '../credentials/resolveCredentials.js';
import { directAccessRepository } from '../repository/directAccessRepository.js';
import {
  processLoginEvent,
  resolveCollectorSourceIps,
  shouldSkipCollectorSshLine,
  isPamVaultBrokerNoiseLine,
  loginDedupeWallSecond,
} from '../correlation/directAccessCorrelator.js';
import { linuxWallSecondFromLine } from '../time/logEventTime.js';

const SSH_READY_MS = 12000;
const SSH_CMD_MS = 15000;
const TARGET_COLLECT_MS = 35000;

/**
 * auth.log wall clock is stored as written (see logWallClockUtcOffsetMinutes = 0), so a
 * journald line (real instant) has to be shifted forward to land in the same space before
 * the two copies of one sshd line can be compared.
 */
const LOG_WALL_OFFSET_MS =
  (directAccessConfig.logWallClockUtcOffsetMinutes === 0 ? 330 : 0) * 60 * 1000;

const withTimeout = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label}_timeout_${ms}ms`)), ms);
    }),
  ]);

const isRelevantSshAuthLine = (data) => isSshLoginSignal(data.message);

const buildSinceDate = (checkpoint, overlapSec) => {
  if (checkpoint) {
    return new Date(new Date(checkpoint).getTime() - overlapSec * 1000);
  }
  const days = directAccessConfig.initialLookbackDays;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
};

const fetchLogLines = async (conn, { incremental, sinceDate }) => {
  const tailN = incremental ? 350 : 900;
  // `-a` matters: an unclean shutdown (or a journal replay into syslog) can leave NUL bytes
  // in auth.log. Plain grep then treats the file as binary and silently drops EVERY line
  // after the first NUL — which hid all recent logins (PAM logins never reached the table).
  const authCmd = `for f in /var/log/auth.log /var/log/secure; do
    if [ -r "$f" ]; then
      grep -aE 'sshd\\[|Accepted |Failed |Invalid user|authentication failure|Connection closed|Connection reset' "$f" 2>/dev/null | tail -n ${tailN}
      exit 0
    fi
  done
  for f in /var/log/auth.log /var/log/secure; do
    if [ -f "$f" ]; then
      sudo -n grep -aE 'sshd\\[|Accepted |Failed |Invalid user|authentication failure|Connection closed|Connection reset' "$f" 2>/dev/null | tail -n ${tailN}
      exit 0
    fi
  done
  exit 0`;

  const authRes = await withTimeout(
    executeSSHCommand(conn, authCmd),
    SSH_CMD_MS,
    'auth_grep',
  );

  const seen = new Set();
  const lines = [];
  const add = (chunk) => {
    for (const line of String(chunk || '').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      lines.push(trimmed);
    }
  };
  // auth.log first: its copy of a login wins over the journald copy (same login, two clocks).
  add(authRes.stdout);

  // journalctl needs a real epoch. The checkpoint holds auth.log wall clock as-is, so a
  // checkpoint read at 09:54 IST would ask journald for 09:54 UTC (15:24 IST) and journald
  // would answer with nothing. Shift it back by the log zone before asking.
  const rawSinceMs = sinceDate
    ? sinceDate.getTime() - LOG_WALL_OFFSET_MS
    : Date.now() - 2 * 86400 * 1000 - LOG_WALL_OFFSET_MS;
  const sinceEpoch = Math.min(
    Math.floor(rawSinceMs / 1000) - 120,
    Math.floor(Date.now() / 1000) - 60,
  );
  const journalTail = incremental ? 500 : 900;
  const journalCmd = `journalctl -u sshd -u ssh.service --since "@${sinceEpoch}" -o short-iso --no-pager 2>/dev/null | grep -aE 'sshd\\[|Accepted |Failed |Invalid user|authentication failure|Connection closed|Connection reset' | tail -n ${journalTail} || true`;
  try {
    const journalRes = await withTimeout(
      executeSSHCommand(conn, journalCmd),
      SSH_CMD_MS,
      'journal',
    );
    add(journalRes.stdout);
  } catch {
    /* journal optional */
  }

  return lines;
};

const correlateNewEvents = async (newRows, target) => {
  const rows = [...newRows];
  const seenIds = new Set(rows.map((r) => r.id));

  // Rows left 'pending' by an earlier run (collect timeout, backend restart mid-correlation)
  // would otherwise never be classified. Drain them on the next collect.
  if (target?.connection_id) {
    const pending = await directAccessRepository.listPendingLoginEvents(
      target.connection_id,
      directAccessConfig.correlateOnCollectMax,
    );
    for (const row of pending) {
      if (seenIds.has(row.id)) continue;
      seenIds.add(row.id);
      rows.push(row);
    }
  }

  for (const row of rows) {
    await processLoginEvent(row, { target, skipFindings: true });
  }
  return rows.length;
};

/**
 * @param {object} target - row from listLinuxSshTargets
 */
export const collectLinuxTarget = async (target) => {
  let creds;
  try {
    creds = await resolveCollectorCredentials(target);
  } catch (err) {
    await directAccessRepository.updateTargetRun({
      connectionId: target.connection_id,
      lastStatus: 'failed',
      lastError: err.message,
      eventsCollected: 0,
    });
    return { ok: false, error: err.message };
  }

  let conn;
  try {
    conn = await withTimeout(
      createSSHConnection({
        host: creds.host,
        port: creds.port || directAccessConfig.sshPortDefault,
        username: creds.username,
        password: creds.password,
        privateKey: creds.privateKey,
        readyTimeout: SSH_READY_MS,
        ...(directAccessConfig.sshVerifyHost ? {} : { hostVerifier: () => true }),
      }),
      SSH_READY_MS + 2000,
      'ssh_connect',
    );
  } catch (err) {
    await directAccessRepository.updateTargetRun({
      connectionId: target.connection_id,
      lastStatus: 'failed',
      lastError: err.message,
      eventsCollected: 0,
    });
    return { ok: false, error: err.message };
  }

  const overlapSec = target.overlap_sec ?? directAccessConfig.overlapSecDefault;
  const sinceDate = buildSinceDate(target.checkpoint_event_time, overlapSec);
  const incremental = Boolean(target.checkpoint_event_time);
  let lines = [];
  let pullSession = null;
  try {
    try {
      const who = await withTimeout(
        executeSSHCommand(conn, 'printf %s "$SSH_CLIENT"'),
        4000,
        'ssh_client',
      );
      const [ip, port] = String(who.stdout || '').trim().split(/\s+/);
      if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip || '') && /^\d+$/.test(port || '')) {
        pullSession = { ip, port };
      }
    } catch {
      /* SSH_CLIENT optional */
    }
    lines = await fetchLogLines(conn, { incremental, sinceDate });
  } finally {
    conn.end();
  }

  /**
   * This collect's own sshd login, plus earlier pulls from the same host. Without this every
   * refresh left its own "Accepted ... from <collector ip>" row behind, which showed up as
   * Direct access on the very asset being watched. HOST_IP can point at the PAM core, so a
   * gateway IP is never treated as the collector.
   */
  const collectorIps = resolveCollectorSourceIps({
    pullIp: pullSession?.ip,
    configuredIps: directAccessConfig.collectorSourceIps,
    gatewayIps: directAccessConfig.gatewayIps,
  });

  const storedPorts = await directAccessRepository.getCollectorSshPorts(target.connection_id);
  const knownCollectorPorts = new Set(storedPorts);
  if (pullSession?.port) knownCollectorPorts.add(String(pullSession.port));

  let maxEventTime = target.checkpoint_event_time
    ? new Date(target.checkpoint_event_time)
    : null;
  let parsedCount = 0;
  const candidates = [];
  // one row per real login: auth.log and journald both carry the same sshd line
  const seenLogins = new Set();

  if (!lines.length) {
    await directAccessRepository.updateTargetRun({
      connectionId: target.connection_id,
      checkpointEventTime: maxEventTime,
      lastStatus: 'ok',
      lastError: 'no_auth_log_lines_readable_check_adm_or_sudo',
      eventsCollected: 0,
    });
    return { ok: true, inserted: 0, linesScanned: 0, parsedCount: 0, warning: 'no_lines' };
  }

  for (const line of lines) {
    const parsed = parseLinuxPullLine(line);
    if (!parsed.ok) continue;

    const data = parsed.data;
    if (!isRelevantSshAuthLine(data, line)) continue;
    if (
      isPamVaultBrokerNoiseLine({
        sourceIp: data.sourceClientIp,
        message: data.message || line,
        username: data.username,
        authResult: data.authResult,
        gatewayIps: directAccessConfig.gatewayIps,
      })
    ) {
      continue;
    }
    if (
      shouldSkipCollectorSshLine({
        sourceIp: data.sourceClientIp,
        message: data.message || line,
        collectorIps,
        gatewayIps: directAccessConfig.gatewayIps,
        knownCollectorPorts,
        pullSession,
      })
    ) {
      continue;
    }

    const eventTime = data.eventTime instanceof Date ? data.eventTime : new Date(data.eventTime);
    if (Number.isNaN(eventTime.getTime())) continue;
    if (eventTime < sinceDate) continue;

    // auth.log is read before journald, so the RFC3164 copy is the one that gets stored.
    const wallSecond = linuxWallSecondFromLine(line, eventTime);
    if (wallSecond == null) continue;
    const dedupeWallSecond = loginDedupeWallSecond({
      wallSecond,
      sourceIp: data.sourceClientIp,
      authResult: data.authResult,
    });
    const loginKey = [
      data.username || '',
      String(data.sourceClientIp || '').split('/')[0],
      data.authResult || '',
      dedupeWallSecond,
    ].join('|');
    if (seenLogins.has(loginKey)) continue;
    seenLogins.add(loginKey);

    parsedCount += 1;
    if (!maxEventTime || eventTime > maxEventTime) {
      maxEventTime = eventTime;
    }

    const fingerprint = directAccessRepository.buildEventFingerprint({
      connectionId: target.connection_id,
      eventTime,
      username: data.username,
      sourceClientIp: data.sourceClientIp,
      authResult: data.authResult,
      wallSecond: dedupeWallSecond,
    });

    candidates.push({
      connectionId: target.connection_id,
      sourceOs: 'linux',
      eventTime,
      hostname: data.hostname || target.hostname,
      username: data.username,
      sourceClientIp: data.sourceClientIp,
      authResult: data.authResult,
      authMethod: data.authMethod,
      message: data.message,
      rawLine: line,
      eventFingerprint: fingerprint,
    });
  }

  const byFingerprint = new Map();
  for (const row of candidates) {
    if (!byFingerprint.has(row.eventFingerprint)) {
      byFingerprint.set(row.eventFingerprint, row);
    }
  }
  const dedupedCandidates = [...byFingerprint.values()];

  const newRows = await directAccessRepository.insertLoginEventsBatch(dedupedCandidates);
  const inserted = newRows.length;

  if (pullSession?.port) {
    await directAccessRepository.appendCollectorSshPort(target.connection_id, pullSession.port);
    if (!collectorIps.size) {
      await directAccessRepository.deleteCoLocatedCollectorSshNoise(
        target.connection_id,
        directAccessConfig.gatewayIps,
        [...knownCollectorPorts],
      );
    }
  }

  // Also runs when nothing new was inserted, so pending rows still get classified.
  if (directAccessConfig.correlateOnCollect) {
    await correlateNewEvents(newRows, target);
  }

  await directAccessRepository.updateTargetRun({
    connectionId: target.connection_id,
    checkpointEventTime: maxEventTime || target.checkpoint_event_time,
    lastStatus: 'ok',
    lastError: parsedCount === 0 ? 'lines_read_but_none_in_time_window' : null,
    eventsCollected: inserted,
  });

  return {
    ok: true,
    inserted,
    linesScanned: lines.length,
    parsedCount,
  };
};

export const collectLinuxTargetBounded = (target) =>
  withTimeout(collectLinuxTarget(target), TARGET_COLLECT_MS, 'target_collect').catch(
    async (err) => {
      await directAccessRepository.updateTargetRun({
        connectionId: target.connection_id,
        lastStatus: 'failed',
        lastError: err.message,
        eventsCollected: 0,
      });
      return { ok: false, error: err.message };
    },
  );

export default collectLinuxTarget;
