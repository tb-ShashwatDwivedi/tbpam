import crypto from 'crypto';
import { directAccessConfig } from '../config/directAccessConfig.js';
import { directAccessRepository } from '../repository/directAccessRepository.js';
import { directAccessAlerter } from '../alerts/directAccessAlerter.js';

const buildFindingFingerprint = (loginEventId, findingType) =>
  crypto.createHash('sha256').update(`${loginEventId}:${findingType}`).digest('hex');

const normalizeIp = (ip) => (ip ? String(ip).trim() : '');

/** inet may arrive as 192.168.0.168/32 */
export const normalizeSourceIp = (ip) => {
  const raw = normalizeIp(ip);
  if (!raw) return '';
  return raw.split('/')[0];
};

/** Collapse multiple gateway Accepteds in one PAM open into one dedupe bucket (ingest + list). */
export const loginDedupeWallSecond = ({
  wallSecond,
  sourceIp,
  authResult,
  gatewayIps = directAccessConfig.gatewayIps,
  burstSec = directAccessConfig.pamGatewayLoginBurstSec,
}) => {
  if (authResult !== 'accepted') return wallSecond;
  const ip = normalizeSourceIp(sourceIp);
  const gateways = new Set((gatewayIps || []).map(normalizeSourceIp));
  if (!ip || !gateways.has(ip)) return wallSecond;
  const burst = Number(burstSec);
  if (!Number.isFinite(burst) || burst <= 0) return wallSecond;
  return Math.floor(wallSecond / burst) * burst;
};

/**
 * True only for the SSH session this collect opened (IP + client port from SSH_CLIENT).
 * Other logins from the same server IP stay in the table.
 */
export const isThisCollectSession = (sourceIp, message, pull) => {
  if (!pull?.ip || !pull?.port) return false;
  if (normalizeSourceIp(sourceIp) !== pull.ip) return false;
  return new RegExp(`\\bport\\s+${pull.port}\\b`).test(String(message || ''));
};

const SSH_CLIENT_PORT_RE = /\bport\s+(\d+)\b/;

export const extractSshClientPortFromMessage = (message) => {
  const m = SSH_CLIENT_PORT_RE.exec(String(message || ''));
  return m ? m[1] : null;
};

/** Cap per target — enough to cover repeated refreshes without unbounded growth. */
export const MAX_STORED_COLLECTOR_SSH_PORTS = 64;

/**
 * Drop collector sshd noise when backend and Guacamole core share one IP (production default).
 * IP-based skip is off in that case so real PAM SSH from the gateway is kept; we only drop
 * lines whose client port was recorded on a previous collect for this asset.
 */
export const shouldSkipCollectorSshLine = ({
  sourceIp,
  message,
  collectorIps,
  gatewayIps,
  knownCollectorPorts,
  pullSession,
}) => {
  const ip = normalizeSourceIp(sourceIp);
  if (ip && collectorIps?.has(ip)) return true;
  if (isThisCollectSession(ip, message, pullSession)) return true;
  if (!collectorIps?.size && ip) {
    const gateways = new Set((gatewayIps || []).map(normalizeSourceIp));
    if (gateways.has(ip)) {
      const port = extractSshClientPortFromMessage(message);
      if (port && knownCollectorPorts?.has(String(port))) return true;
    }
  }
  return false;
};

/** Vault broker rotation probes gateway SSH as VAULT_SSH_USER before Guacamole opens the session. */
export const isPamVaultBrokerNoiseLine = ({
  sourceIp,
  message,
  username,
  authResult,
  gatewayIps,
  vaultSshUser = process.env.VAULT_SSH_USER || 'vault-ssh',
}) => {
  if (authResult !== 'failed') return false;
  const ip = normalizeSourceIp(sourceIp);
  const gateways = new Set((gatewayIps || []).map(normalizeSourceIp));
  if (!ip || !gateways.has(ip)) return false;
  const brokerUser = String(vaultSshUser || 'vault-ssh').trim().toLowerCase();
  const osUser = String(username || '').trim().toLowerCase();
  if (brokerUser && osUser === brokerUser) return true;
  const msg = String(message || '');
  if (brokerUser && new RegExp(`Invalid user\\s+${brokerUser.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(msg)) {
    return true;
  }
  return false;
};

/**
 * WinRM pulls on a co-located host show as Security 4624 type 3 (network) from the gateway IP.
 * PAM user RDP is type 10 (rdp) — keep those.
 */
export const isCoLocatedWinRmCollectorNoise = (event) => {
  const method = String(event?.authMethod || '').toLowerCase();
  return method === 'network' || method === '3';
};

/**
 * Addresses whose "Accepted …" lines are this backend pulling logs, not user activity.
 * SSH_CLIENT of the live pull is authoritative; configured HOST_IP is only a hint because
 * HOST_IP is often set to the PAM core. A gateway IP is never treated as the collector —
 * that would hide every PAM login.
 */
export const resolveCollectorSourceIps = ({
  pullIp,
  configuredIps = [],
  gatewayIps = [],
} = {}) => {
  const gateways = new Set((gatewayIps || []).map(normalizeSourceIp));
  const collectorIps = new Set();
  for (const candidate of [...(configuredIps || []), pullIp]) {
    const ip = normalizeSourceIp(candidate);
    if (ip && !gateways.has(ip)) collectorIps.add(ip);
  }
  return collectorIps;
};

/**
 * PAM access = sshd source is a Guacamole core host (from TBPAM_CORE_URLS).
 * Session match is optional — auth.log wall clock often does not line up with history UTC.
 * Workstation SSH stays Direct access, including from the backend host.
 * The collect SSH itself is skipped by port before insert, not by IP.
 */
export const classifyLogin = ({
  sourceIp,
  authResult,
  hasSession,
  gatewayIps,
}) => {
  const ip = normalizeSourceIp(sourceIp);
  const fromGateway = ip && gatewayIps.includes(ip);

  if (fromGateway) {
    if (authResult === 'failed') {
      return { outcome: 'pam_brokered_noise', reason: 'failed_from_pam_gateway' };
    }
    return {
      outcome: 'pam_brokered',
      reason: hasSession ? 'gateway_source_and_session' : 'gateway_source',
    };
  }
  if (authResult === 'failed') {
    return { outcome: 'suspicious', reason: 'ssh_auth_failed' };
  }
  return {
    outcome: 'direct_access',
    reason: hasSession ? 'workstation_ssh_during_unrelated_session' : 'no_pam_gateway_source',
  };
};

/**
 * @param {object} event - direct_access_login_events row
 */
export const processLoginEvent = async (event, { target, skipFindings = false } = {}) => {
  const connectionId = event.connection_id;
  const windowSec = directAccessConfig.correlationWindowSec;
  const sourceIp = normalizeSourceIp(event.source_client_ip);

  const session = await directAccessRepository.findMatchingPamSession({
    connectionId,
    eventTime: event.event_time,
    windowSec,
  });

  const classified = classifyLogin({
    sourceIp,
    authResult: event.auth_result,
    hasSession: Boolean(session),
    gatewayIps: directAccessConfig.gatewayIps,
  });

  const correlationDetail = {
    windowSec,
    gatewayIps: directAccessConfig.gatewayIps,
    matchedHistoryId: classified.outcome.startsWith('pam_') ? session?.history_id ?? null : null,
    pamUsername: session?.username ?? null,
    pamSessionStart: session?.start_date ?? null,
    pamRemoteHost: session?.remote_host ?? null,
    evaluation: classified.reason,
    sourceIp,
  };

  if (event.auth_result === 'failed') {
    if (classified.outcome === 'pam_brokered_noise') {
      await directAccessRepository.updateLoginEventCorrelation(event.id, {
        correlationOutcome: 'pam_brokered_noise',
        matchedHistoryId: session?.history_id,
        correlationDetail: { ...correlationDetail, note: 'failed_auth_during_pam_session' },
      });
      return { outcome: 'pam_brokered_noise' };
    }

    await directAccessRepository.updateLoginEventCorrelation(event.id, {
      correlationOutcome: 'suspicious',
      matchedHistoryId: null,
      correlationDetail,
    });

    if (!skipFindings) {
    const finding = await directAccessRepository.insertFinding({
      loginEventId: event.id,
      findingType: 'suspicious_failed_auth',
      severity: 'medium',
      connectionId,
      hostname: event.hostname,
      username: event.username,
      sourceClientIp: sourceIp,
      reasonCode: 'ssh_auth_failed',
      reasonDetail: 'Failed SSH authentication on target (not a PAM login log entry)',
      fingerprint: buildFindingFingerprint(event.id, 'suspicious_failed_auth'),
      alertMetadata: { message: event.message, correlation: correlationDetail },
    });
    if (finding) {
      await directAccessAlerter.notifyFinding(finding, event);
    }
    }
    return { outcome: 'suspicious' };
  }

  if (classified.outcome === 'pam_brokered' || classified.outcome === 'collector_self') {
    await directAccessRepository.updateLoginEventCorrelation(event.id, {
      correlationOutcome: classified.outcome,
      matchedHistoryId: classified.outcome === 'pam_brokered' ? session?.history_id : null,
      correlationDetail,
    });
    return { outcome: classified.outcome };
  }

  await directAccessRepository.updateLoginEventCorrelation(event.id, {
    correlationOutcome: 'direct_access',
    matchedHistoryId: session?.history_id ?? null,
    correlationDetail,
  });

  let findingType = 'pam_bypass';
  let severity = 'critical';
  let reasonCode = classified.reason || 'no_pam_gateway_source';
  let reasonDetail = `SSH accepted from ${sourceIp || 'unknown'} and that address is not the PAM gateway`;

  if (!sourceIp) {
    findingType = 'direct_console';
    severity = 'high';
    reasonCode = 'console_or_local_session';
    reasonDetail = 'Session on target without remote source IP (console / local TTY)';
  }

  const osUser = event.username ? String(event.username).toLowerCase() : null;
  const configuredOsUser = await directAccessRepository.getConnectionOsUsername(connectionId);
  if (osUser && configuredOsUser && osUser !== configuredOsUser) {
    findingType = 'unknown_user';
    severity = 'critical';
    reasonCode = 'os_user_not_entitled';
    reasonDetail = `OS user "${event.username}" does not match the connection service account (${configuredOsUser})`;
  }

  if (!skipFindings) {
    const finding = await directAccessRepository.insertFinding({
      loginEventId: event.id,
      findingType,
      severity,
      connectionId,
      hostname: event.hostname,
      username: event.username,
      sourceClientIp: sourceIp,
      reasonCode,
      reasonDetail,
      fingerprint: buildFindingFingerprint(event.id, findingType),
      alertMetadata: {
        message: event.message,
        connectionName: target?.connection_name,
        authMethod: event.auth_method,
        correlation: correlationDetail,
      },
    });

    if (finding) {
      await directAccessAlerter.notifyFinding(finding, event);
    }
  }

  return { outcome: 'direct_access', findingType };
};

/** Re-run correlator for an existing stored event (e.g. after gateway config change). */
export const reprocessLoginEvent = async (eventRow, targetMeta = {}) => {
  const { skipFindings, ...target } = targetMeta;
  return processLoginEvent(eventRow, { target, skipFindings: skipFindings !== false });
};

export default processLoginEvent;
