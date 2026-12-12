/**
 * Feature flags for incremental Guacamole decoupling migrations.
 * On feat/decouple-guacamole, PAM Session Gateway defaults on; set to "false" to disable.
 */

export const pamSessionGatewayEnabled = () => {
    const raw = String(process.env.PAM_SESSION_GATEWAY_ENABLED ?? 'true').trim().toLowerCase();
    return raw !== 'false';
};

export const sftpScanGateEnabled = () =>
    String(process.env.TBPAM_SFTP_SCAN_GATE_ENABLED || '').trim().toLowerCase() === 'true';

export const pamLaunchGrantTtlSeconds = () => {
    const raw = parseInt(process.env.PAM_LAUNCH_GRANT_TTL_SECONDS || '120', 10);
    return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 600) : 120;
};