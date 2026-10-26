import { getCoreHostIps } from '../../config/coreUrls.js';

const parseIntEnv = (key, fallback) => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) ? value : fallback;
};

const parseListEnv = (key) => {
  const raw = process.env[key];
  if (!raw || !String(raw).trim()) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

export const directAccessConfig = {
  enabled: process.env.DIRECT_ACCESS_ENABLED === 'true',
  intervalSec: Math.min(900, Math.max(60, parseIntEnv('DIRECT_ACCESS_INTERVAL_SEC', 300))),
  workers: Math.min(10, Math.max(1, parseIntEnv('DIRECT_ACCESS_WORKERS', 4))),
  /**
   * Kept below the DB pool headroom on purpose. Every collector worker holds a connection for
   * each query it runs, so letting all of them saturate the pool would make unrelated endpoints
   * wait on pool.connect() while a collect is in flight.
   */
  maxConcurrentTargets: Math.min(8, Math.max(1, parseIntEnv('DIRECT_ACCESS_MAX_CONCURRENT_TARGETS', 4))),
  correlateOnCollect: process.env.DIRECT_ACCESS_CORRELATE_ON_COLLECT !== 'false',
  correlateOnCollectMax: Math.min(80, Math.max(0, parseIntEnv('DIRECT_ACCESS_CORRELATE_ON_COLLECT_MAX', 12))),
  correlationWindowSec: parseIntEnv('DIRECT_ACCESS_CORRELATION_WINDOW_SEC', 300),
  /** Guacamole often opens 2+ SSH sessions per PAM connect (different client ports, ~1s apart). */
  pamGatewayLoginBurstSec: Math.min(
    120,
    Math.max(5, parseIntEnv('DIRECT_ACCESS_PAM_GATEWAY_BURST_SEC', 30)),
  ),
  /**
   * SSH source of Guacamole. From DIRECT_ACCESS_GATEWAY_IPS, else host(s) in
   * TBPAM_CORE_URLS / TBPAM_BASE_URL (no hardcoded lab IP).
   */
  gatewayIps: (() => {
    const fromEnv = parseListEnv('DIRECT_ACCESS_GATEWAY_IPS');
    if (fromEnv.length) return fromEnv;
    return getCoreHostIps();
  })(),
  /** This backend’s IP when it SSH-pulls logs (HOST_IP / HOST). Override with DIRECT_ACCESS_COLLECTOR_SOURCE_IPS. */
  collectorSourceIps: (() => {
    const fromEnv = parseListEnv('DIRECT_ACCESS_COLLECTOR_SOURCE_IPS');
    if (fromEnv.length) return fromEnv;
    const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
    return [...new Set(
      [process.env.HOST_IP, process.env.HOST]
        .map((h) => String(h || '').trim())
        .filter((h) => ipv4.test(h)),
    )];
  })(),
  /** 0 = store the auth.log clock as written (matches rows already saved). A non-zero offset sorts new lines behind the checkpoint and they never appear. */
  logWallClockUtcOffsetMinutes: 0,
  logTimezone: 'Asia/Kolkata',
  initialLookbackDays: Math.min(90, Math.max(1, parseIntEnv('DIRECT_ACCESS_INITIAL_LOOKBACK_DAYS', 2))),
  overlapSecDefault: parseIntEnv('DIRECT_ACCESS_OVERLAP_SEC', 300),
  sshPortDefault: parseIntEnv('DIRECT_ACCESS_SSH_PORT', 22),
  sshVerifyHost: process.env.DIRECT_ACCESS_SSH_VERIFY_HOST === 'true',

  /**
   * Windows: same collector, different transport. Instead of grepping auth.log over SSH we read
   * the Security event log over WinRM. Everything downstream (dedupe, fingerprint, PAM
   * correlation, findings) is shared with Linux.
   */
  windowsEnabled: process.env.DIRECT_ACCESS_WINDOWS_ENABLED === 'true',
  winrmPortDefault: parseIntEnv('DIRECT_ACCESS_WINRM_PORT', 5985),
  /** http = 5985 plain, https = 5986 TLS. */
  winrmScheme: (process.env.DIRECT_ACCESS_WINRM_SCHEME || 'http').toLowerCase(),
  /** ntlm is what a workgroup Windows host accepts; kerberos needs a domain-trusted KDC. */
  winrmTransport: (process.env.DIRECT_ACCESS_WINRM_TRANSPORT || 'ntlm').toLowerCase(),
  winrmCertValidation: process.env.DIRECT_ACCESS_WINRM_CERT_VALIDATION === 'true',
  winrmTimeoutSec: Math.min(120, Math.max(20, parseIntEnv('DIRECT_ACCESS_WINRM_TIMEOUT_SEC', 60))),
  /** 4624 / 4625 only — 4626 and 4648 are echoes of the same logon. */
  windowsLogonEventIds: [4624, 4625],
  notificationEventType: process.env.DIRECT_ACCESS_NOTIFICATION_EVENT_TYPE || 'direct_access_detected',
  advisoryLockKey: 8842001,

  /**
   * Vault-backed assets: the secret is stored per asset address, so a connection whose
   * `hostname` is a DNS name would miss it while the app itself (getConnectionVault) keys the
   * secret off the same `hostname` parameter. resolveCredentials therefore tries the hostname
   * first and its resolved IPv4 address second, before falling back to Guacamole parameters.
   *
   * `DIRECT_ACCESS_VAULT_REQUIRED=true` turns that fallback into a hard failure: on an asset
   * switched to Vault, a missing secret must not silently degrade into a stale static password.
   */
  vaultRequired: process.env.DIRECT_ACCESS_VAULT_REQUIRED === 'true',
  /** Resolve a DNS `hostname` to its IPv4 address for a second Vault lookup attempt. */
  vaultResolveDns: process.env.DIRECT_ACCESS_VAULT_RESOLVE_DNS !== 'false',
  /** Drop stored SSH events (and their findings) older than this. */
  retentionDays: Math.min(365, Math.max(7, parseIntEnv('DIRECT_ACCESS_RETENTION_DAYS', 30))),
};

export default directAccessConfig;
