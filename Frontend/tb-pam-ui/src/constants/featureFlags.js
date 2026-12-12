/** SFTP Scan Gate product surface (intentionally disabled — hide UI and block scan APIs). */
export const SFTP_SCAN_GATE_ENABLED = false;

/**
 * PAM Session Gateway SSH pilot (CyberSIO + launch grant, no Guacamole authToken in UI).
 * Defaults on for decouple branch; set `PAM_SESSION_GATEWAY_ENABLED=false` to disable.
 */
export const PAM_SESSION_GATEWAY_ENABLED = (() => {
    const fromEnv =
        typeof process !== 'undefined' && process.env
            ? process.env.PAM_SESSION_GATEWAY_ENABLED
            : undefined;
    const raw = String(fromEnv ?? 'true').trim().toLowerCase();
    return raw !== 'false';
})();