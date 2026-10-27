import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';

import { directAccessConfig } from '../config/directAccessConfig.js';
import { resolveCollectorCredentials } from '../credentials/resolveCredentials.js';
import { directAccessRepository } from '../repository/directAccessRepository.js';
import { parseWindowsEventLogAsync } from '../parsers/windowsEventPullParser.js';
import {
  processLoginEvent,
  resolveCollectorSourceIps,
  isCoLocatedWinRmCollectorNoise,
  normalizeSourceIp,
} from '../correlation/directAccessCorrelator.js';

const WINRM_TARGET_COLLECT_MS = 120000;

/** Pull Ansible's {"msg": "..."} after => on FAILED/UNREACHABLE lines (may span lines). */
const ansibleResultMessage = (text) => {
  const unreachableIdx = text.search(/UNREACHABLE!/i);
  const failedIdx = text.search(/FAILED!/i);
  const idx =
    unreachableIdx >= 0 && (failedIdx < 0 || unreachableIdx <= failedIdx)
      ? unreachableIdx
      : failedIdx;
  if (idx < 0) return null;

  const afterArrow = text.slice(idx).split('=>').slice(1).join('=>').trim();
  if (!afterArrow) return null;

  try {
    const obj = JSON.parse(afterArrow);
    if (obj?.msg) return String(obj.msg);
  } catch {
    const msgMatch = afterArrow.match(/"msg"\s*:\s*"((?:\\.|[^"\\])*)"/);
    if (msgMatch) {
      return msgMatch[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
  }
  return null;
};

/** Ansible failure text is not PowerShell JSON — surface it instead of generic invalid_json. */
const classifyAnsibleFailure = (stdout, stderr) => {
  const text = `${stdout || ''}\n${stderr || ''}`;
  const ansibleMsg = ansibleResultMessage(text);

  if (/UNREACHABLE!/i.test(text)) {
    const detail =
      ansibleMsg ||
      'Host unreachable over WinRM (firewall, WinRM disabled, or wrong port).';
    return {
      kind: 'unreachable',
      message: `WinRM unreachable to host: ${detail}`,
      ansibleMsg: ansibleMsg || undefined,
    };
  }
  if (/FAILED!/i.test(text)) {
    const detail = ansibleMsg || 'WinRM command failed on the host.';
    return { kind: 'failed', message: detail, ansibleMsg: ansibleMsg || undefined };
  }
  if (/timed out|timeout/i.test(text)) {
    return {
      kind: 'timeout',
      message:
        'WinRM connection timed out — TCP 5985/5986 is likely blocked or WinRM is not listening.',
    };
  }
  return null;
};

/**
 * Reads the Windows Security log and prints one JSON object per logon event.
 *
 * `ids` is restricted to 4624/4625: a single interactive logon also writes 4626 (service
 * ticket), 4648 (explicit credentials) and TGS/Kerberos ticket events, which are echoes of the
 * same logon — same reason linuxPullParser keeps only sshd Accepted/Failed lines.
 */
const buildPowerShell = ({ sinceIso, maxEvents, eventIds }) => `
$ErrorActionPreference = 'SilentlyContinue'
$ids = @(${eventIds.join(',')})
$since = [datetime]::Parse('${sinceIso}').ToUniversalTime()
$events = Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = $ids; StartTime = $since } -MaxEvents ${maxEvents}
$out = @()
foreach ($e in $events) {
  $x = [xml]$e.ToXml()
  $h = @{}
  foreach ($d in $x.Event.EventData.Data) { $h[$d.Name] = $d.'#text' }
  $out += [pscustomobject]@{
    TimeCreated = $e.TimeCreated.ToUniversalTime().ToString('o')
    EventId     = $e.Id
    RecordId    = $e.RecordId
    Computer    = $env:COMPUTERNAME
    User        = $h['TargetUserName']
    Domain      = $h['TargetDomainName']
    IpAddress   = $h['IpAddress']
    LogonType   = $h['LogonType']
    Workstation = $h['WorkstationName']
    Status      = $h['Status']
  }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 3
`.trim();

/**
 * One WinRM round trip.
 *
 * node-ansible 0.5.x only shells out to the ansible CLI, so we drive `ansible` with a JSON
 * inventory (JSON avoids ini quoting problems with passwords) and `raw` + `-EncodedCommand`
 * (base64 UTF-16LE is quote-safe, unlike passing the script inline).
 */
const runWinrm = ({ host, creds, script, timeoutSec }) =>
  new Promise((resolve, reject) => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tbpam-winrm-'));
    const inventoryFile = path.join(workDir, 'inventory.json');
    try {
      fs.writeFileSync(
        inventoryFile,
        JSON.stringify({
          all: {
            hosts: {
              [host]: {
                ansible_connection: 'winrm',
                ansible_user: creds.username,
                ansible_password: creds.password,
                ansible_port: creds.port,
                ansible_winrm_scheme: directAccessConfig.winrmScheme,
                ansible_winrm_transport: directAccessConfig.winrmTransport,
                ansible_winrm_server_cert_validation: directAccessConfig.winrmCertValidation
                  ? 'validate'
                  : 'ignore',
                ansible_python_interpreter: 'auto_primitive',
              },
            },
          },
        }),
        { mode: 0o600 },
      );

      const encoded = Buffer.from(script, 'utf16le').toString('base64');
      const args = [
        'all',
        '-i',
        inventoryFile,
        '-m',
        'raw',
        '-a',
        `powershell.exe -NoProfile -NonInteractive -EncodedCommand ${encoded}`,
        '--tree',
        workDir,
      ];

      execFile(
        'ansible',
        args,
        { timeout: timeoutSec * 1000, maxBuffer: 32 * 1024 * 1024, windowsHide: true },
        (err, stdout, stderr) => {
          try {
            fs.rmSync(workDir, { recursive: true, force: true });
          } catch {
            /* best effort */
          }
          // ansible returns non-zero when the host is unreachable; surface its message.
          if (err && !String(stdout || '').trim()) {
            reject(new Error(String(stderr || err.message || '').trim().slice(0, 300) || 'winrm_failed'));
            return;
          }
          resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
        },
      );
    } catch (err) {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        /* best effort */
      }
      reject(err);
    }
  });

const buildSinceDate = (checkpoint, overlapSec) => {
  if (checkpoint) {
    return new Date(new Date(checkpoint).getTime() - overlapSec * 1000);
  }
  const days = directAccessConfig.initialLookbackDays;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
};

/**
 * Same behaviour as the Linux collector: classify what this run inserted, then drain rows an
 * earlier run left 'pending' (collect timeout, backend restart mid-correlation).
 */
const correlateWindowsEvents = async (newRows, target) => {
  const rows = [...newRows];
  const seenIds = new Set(rows.map((r) => r.id));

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
 * @param {object} target - row from listWindowsTargets
 */
export const collectWindowsTarget = async (target) => {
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

  const host = target.hostname;
  const winrmCreds = {
    host,
    // RDP port on the connection is not the WinRM port; winrm_port wins, then config default.
    port: target.winrm_port || directAccessConfig.winrmPortDefault,
    username: creds.username,
    password: creds.password,
  };
  if (!winrmCreds.username || !winrmCreds.password) {
    const error = 'credential_unavailable: winrm needs username and password';
    await directAccessRepository.updateTargetRun({
      connectionId: target.connection_id,
      lastStatus: 'failed',
      lastError: error,
      eventsCollected: 0,
    });
    return { ok: false, error };
  }

  const overlapSec = target.overlap_sec ?? directAccessConfig.overlapSecDefault;
  const sinceDate = buildSinceDate(target.checkpoint_event_time, overlapSec);
  const incremental = Boolean(target.checkpoint_event_time);
  const maxEvents = incremental ? 500 : 900;

  let events = [];
  try {
    const script = buildPowerShell({
      sinceIso: sinceDate.toISOString(),
      maxEvents,
      eventIds: directAccessConfig.windowsLogonEventIds,
    });
    const res = await runWinrm({
      host,
      creds: winrmCreds,
      script,
      timeoutSec: directAccessConfig.winrmTimeoutSec,
    });
    // Async variant: yields to the event loop while mapping a large pull, so other API
    // requests in this process are not stalled behind the collect.
    const ansibleFailure = classifyAnsibleFailure(res.stdout, res.stderr);
    if (ansibleFailure?.kind === 'unreachable' || ansibleFailure?.kind === 'failed') {
      const errText = ansibleFailure.message.slice(0, 300);
      await directAccessRepository.updateTargetRun({
        connectionId: target.connection_id,
        lastStatus: 'failed',
        lastError: errText,
        eventsCollected: 0,
      });
      return {
        ok: false,
        error: errText,
        hint: errText,
        winrmPort: winrmCreds.port,
        winrmHost: host,
        ansibleKind: ansibleFailure.kind,
      };
    }
    if (ansibleFailure?.kind === 'timeout') {
      await directAccessRepository.updateTargetRun({
        connectionId: target.connection_id,
        lastStatus: 'failed',
        lastError: ansibleFailure.message,
        eventsCollected: 0,
      });
      return {
        ok: false,
        error: ansibleFailure.message,
        hint: ansibleFailure.message,
        winrmPort: winrmCreds.port,
        winrmHost: host,
      };
    }

    const parsed = await parseWindowsEventLogAsync(res.stdout, sinceDate);
    if (!parsed.ok) {
      const parseHint =
        parsed.error === 'invalid_json'
          ? 'WinRM returned non-JSON (wrong port, blocked WinRM, or auth failure). Use winrm_port 5985/5986 — not RDP 3389.'
          : parsed.error === 'empty_message'
            ? 'WinRM returned no output (host unreachable, firewall, or WinRM disabled).'
            : `winrm_parse_${parsed.error}`;
      await directAccessRepository.updateTargetRun({
        connectionId: target.connection_id,
        checkpointEventTime: sinceDate,
        lastStatus: 'ok',
        lastError: parseHint,
        eventsCollected: 0,
      });
      return {
        ok: true,
        inserted: 0,
        records: 0,
        parsedCount: 0,
        warning: parsed.error,
        hint: parseHint,
        winrmPort: winrmCreds.port,
        winrmHost: host,
      };
    }
    events = parsed.events;
  } catch (err) {
    await directAccessRepository.updateTargetRun({
      connectionId: target.connection_id,
      lastStatus: 'failed',
      lastError: `winrm_${err.message}`.slice(0, 300),
      eventsCollected: 0,
    });
    const errText = String(err.message || 'winrm_failed');
    const hint = /timeout|timed out/i.test(errText)
      ? 'WinRM timed out — check firewall and that WinRM listens on the configured port.'
      : /unreachable|connection refused|failed to connect/i.test(errText)
        ? 'Cannot reach WinRM — open TCP from PAM backend to this host on the WinRM port (5985/5986).'
        : errText;
    return { ok: false, error: errText, hint };
  }

  /**
   * This collect's own WinRM logon is a real 4624 from the PAM core IP, so it has to be
   * dropped the same way the SSH pull drops its own "Accepted ... from <collector ip>" —
   * otherwise every refresh reports direct access on the very host being watched.
   */
  const collectorIps = resolveCollectorSourceIps({
    pullIp: null,
    configuredIps: directAccessConfig.collectorSourceIps,
    gatewayIps: directAccessConfig.gatewayIps,
  });
  const gatewaySet = new Set(
    (directAccessConfig.gatewayIps || []).map((ip) => normalizeSourceIp(ip)).filter(Boolean),
  );
  const coLocatedCollector = collectorIps.size === 0 && gatewaySet.size > 0;

  let maxEventTime = target.checkpoint_event_time ? new Date(target.checkpoint_event_time) : null;
  let parsedCount = 0;
  const candidates = [];
  // one row per login, same rule as the Linux collector
  const seenLogins = new Set();

  for (const data of events) {
    const eventTime = data.eventTime instanceof Date ? data.eventTime : new Date(data.eventTime);
    if (Number.isNaN(eventTime.getTime())) continue;
    if (eventTime < sinceDate) continue;

    const sourceIp = normalizeSourceIp(data.sourceClientIp);
    if (sourceIp && collectorIps.has(sourceIp)) continue;
    if (
      coLocatedCollector
      && sourceIp
      && gatewaySet.has(sourceIp)
      && isCoLocatedWinRmCollectorNoise(data)
    ) {
      continue;
    }

    const loginKey = [
      data.username || '',
      sourceIp,
      data.authResult || '',
      Math.floor(eventTime.getTime() / 1000),
    ].join('|');
    if (seenLogins.has(loginKey)) continue;
    seenLogins.add(loginKey);

    parsedCount += 1;
    if (!maxEventTime || eventTime > maxEventTime) {
      maxEventTime = eventTime;
    }

    candidates.push({
      connectionId: target.connection_id,
      sourceOs: 'windows',
      eventTime,
      hostname: data.hostname || target.hostname,
      username: data.username,
      sourceClientIp: data.sourceClientIp,
      authResult: data.authResult,
      authMethod: data.authMethod,
      message: data.message,
      // Store the real event so the detail modal can show it; fall back to the canonical line.
      rawLine: data.rawRecord ? JSON.stringify(data.rawRecord) : data.message,
      eventFingerprint: directAccessRepository.buildEventFingerprint({
        connectionId: target.connection_id,
        eventTime,
        username: data.username,
        sourceClientIp: data.sourceClientIp,
        authResult: data.authResult,
        message: data.message,
      }),
    });
  }

  // One batched insert rather than one query per event.
  const newRows = await directAccessRepository.insertLoginEventsBatch(candidates);
  const inserted = newRows.length;

  if (directAccessConfig.correlateOnCollect) {
    await correlateWindowsEvents(newRows, target);
  }

  await directAccessRepository.updateTargetRun({
    connectionId: target.connection_id,
    checkpointEventTime: maxEventTime || target.checkpoint_event_time,
    lastStatus: 'ok',
    lastError: parsedCount === 0 ? 'security_log_read_but_none_in_time_window' : null,
    eventsCollected: inserted,
  });

  return { ok: true, inserted, records: events.length, parsedCount };
};

export const collectWindowsTargetBounded = (target) => {
  const ms = Math.max(directAccessConfig.winrmTimeoutSec * 1000 + 30000, WINRM_TARGET_COLLECT_MS);
  const timeout = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('winrm_timeout')), ms).unref?.();
  });
  return Promise.race([collectWindowsTarget(target), timeout]).catch(async (err) => {
    await directAccessRepository.updateTargetRun({
      connectionId: target.connection_id,
      lastStatus: 'failed',
      lastError: err.message,
      eventsCollected: 0,
    });
    return { ok: false, error: err.message };
  });
};

export default collectWindowsTarget;