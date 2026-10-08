/**
 * Host authentication log ingestion configuration (env-driven).
 * Shared across Linux rsyslog and future Windows HTTP collectors.
 */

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

export const hostAuthConfig = {
    enabled: process.env.HOST_AUTH_INGEST_ENABLED !== 'false',
    listenProtocol: (process.env.HOST_AUTH_LISTEN_PROTOCOL || 'udp').toLowerCase(),
    listenHost: process.env.HOST_AUTH_LISTEN_HOST || '0.0.0.0',
    listenPort: parseIntEnv('HOST_AUTH_LISTEN_PORT', 5514),
    correlationWindowSec: parseIntEnv('HOST_AUTH_CORRELATION_WINDOW_SEC', 5),
    queueMaxSize: parseIntEnv('HOST_AUTH_QUEUE_MAX_SIZE', 10000),
    workerConcurrency: parseIntEnv('HOST_AUTH_WORKER_CONCURRENCY', 4),
    rawRetentionDays: parseIntEnv('HOST_AUTH_RAW_RETENTION_DAYS', 30),
    eventRetentionDays: parseIntEnv('HOST_AUTH_EVENT_RETENTION_DAYS', 90),
    retentionPollMs: parseIntEnv('HOST_AUTH_RETENTION_POLL_MS', 86_400_000),
    ignoreUsers: parseListEnv('HOST_AUTH_IGNORE_USERS').map((u) => u.toLowerCase()),
    ignoreProcesses: parseListEnv('HOST_AUTH_IGNORE_PROCESSES').map((p) => p.toLowerCase()),
    jumpHostIps: parseListEnv('HOST_AUTH_JUMP_HOST_IPS'),
    correlateOnlyAccepted: process.env.HOST_AUTH_CORRELATE_ONLY_ACCEPTED !== 'false',
    /**
     * sshd writes TWO lines per login: "Accepted password for <user> from <ip>" and then
     * "pam_unix(sshd:session): session opened for user <user>(uid=0) by (uid=0)". They are the
     * same login, so the echo used to land as a second entry. The Accepted line is always the
     * authoritative one (it carries the source IP, the pam echo never does), so the echo is
     * dropped by default. Set HOST_AUTH_INCLUDE_SESSION_ECHOES=true to keep it again.
     */
    includeSessionEchoes: process.env.HOST_AUTH_INCLUDE_SESSION_ECHOES === 'true',
    bypassSeverity: process.env.HOST_AUTH_BYPASS_SEVERITY || 'critical',
    notificationEventType: process.env.HOST_AUTH_NOTIFICATION_EVENT_TYPE || 'pam_bypass_detected',
    httpIngestEnabled: process.env.HOST_AUTH_HTTP_INGEST_ENABLED !== 'false',
};

export default hostAuthConfig;
