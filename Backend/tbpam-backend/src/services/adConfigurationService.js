import { query } from '../config/db.js';
import { createSSHConnection, executeSSHCommand } from '../helpers/helpers.js';
import {
    restartTbpamCoreCommand,
    wrapTbpamCoreCommand,
} from '../vault/hsmHostCommands.js';

export const adConfigurationService = {};

const GUACAMOLE_PROPERTIES_PATH =
    process.env.TBPAM_CORE_PROPERTIES_PATH || '/etc/guacamole/guacamole.properties';

const LDAP_PROPERTY_MAP = {
    ldapHostname: 'ldap-hostname',
    ldapPort: 'ldap-port',
    ldapEncryptionMethod: 'ldap-encryption-method',
    ldapSearchBindDn: 'ldap-search-bind-dn',
    ldapSearchBindPassword: 'ldap-search-bind-password',
    ldapUserBaseDn: 'ldap-user-base-dn',
    ldapUsernameAttribute: 'ldap-username-attribute',
    ldapUserSearchScope: 'ldap-user-search-scope',
    ldapUserSearchFilter: 'ldap-user-search-filter',
    ldapGroupBaseDn: 'ldap-group-base-dn',
    ldapGroupSearchFilter: 'ldap-group-search-filter',
    ldapGroupNameAttribute: 'ldap-group-name-attribute',
    ldapMemberAttribute: 'ldap-member-attribute',
};

// tbPAM: ensure AD sync fetches profile fields mapped to guac-* user attributes in LDAP extension
const DEFAULT_LDAP_USER_ATTRIBUTES =
    'mail,userPrincipalName,displayName,cn,givenName,sn,name,company,o,department,title,physicalDeliveryOfficeName,division';

const LDAP_PROFILE_PROPERTY = {
    ldapUserAttributes: 'ldap-user-attributes',
};

const REQUIRED_AD_CONFIG_FIELDS = Object.keys(LDAP_PROPERTY_MAP);

const getRemoteServerFromEnv = () => ({
    ip: process.env.TBPAM_CORE_HOST || '192.168.0.184',
    username: process.env.TBPAM_CORE_USERNAME || 'root',
    password: process.env.TBPAM_CORE_PASSWORD || '1234',
    port: parseInt(process.env.TBPAM_CORE_SSH_PORT || '22', 10),
});

const validateAdConfig = (adConfig) => {
    if (!adConfig || typeof adConfig !== 'object') {
        return 'ad_config must be a valid object';
    }

    const missing = REQUIRED_AD_CONFIG_FIELDS.filter(
        (field) => adConfig[field] === undefined || adConfig[field] === null || adConfig[field] === '',
    );

    if (missing.length > 0) {
        return `Missing required ad_config fields: ${missing.join(', ')}`;
    }

    return null;
};

const normalizeAdConfig = (adConfig) => {
    if (!adConfig || typeof adConfig !== 'object') return adConfig;

    const normalized = { ...adConfig };

    for (const configKey of REQUIRED_AD_CONFIG_FIELDS) {
        const propertyKey = LDAP_PROPERTY_MAP[configKey];
        if (
            (normalized[configKey] === undefined || normalized[configKey] === null || normalized[configKey] === '') &&
            normalized[propertyKey] !== undefined
        ) {
            normalized[configKey] = normalized[propertyKey];
        }
    }

    return normalized;
};

const buildLdapPropertyMap = (adConfig) => {
    const normalized = normalizeAdConfig(adConfig);
    const map = {};
    for (const [configKey, propertyKey] of Object.entries(LDAP_PROPERTY_MAP)) {
        map[propertyKey] = String(normalized[configKey]);
    }
    const profileKey = LDAP_PROFILE_PROPERTY.ldapUserAttributes;
    const profileValue =
        normalized.ldapUserAttributes?.trim() ||
        normalized[profileKey]?.trim() ||
        DEFAULT_LDAP_USER_ATTRIBUTES;
    map[profileKey] = profileValue;
    return map;
};

const parsePropertyLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return null;

    const match = trimmed.match(/^([^#=\s:]+)\s*[:=]\s*(.*)$/);
    if (!match) return null;

    return { key: match[1].trim(), value: match[2].trim() };
};

/**
 * guacamole.properties on the server uses "key: value" (colon) format.
 * The old logic only matched "key=value", so updates were appended as duplicate
 * lines that Guacamole ignored while the original colon entries stayed in effect.
 */
const updateLdapConfiguration = (fileContent, adConfig) => {
    const map = buildLdapPropertyMap(adConfig);
    const ldapKeys = new Set(Object.keys(map));
    const updatedKeys = new Set();
    const newLines = [];

    for (const line of fileContent.split('\n')) {
        const parsed = parsePropertyLine(line);

        if (parsed && ldapKeys.has(parsed.key)) {
            if (!updatedKeys.has(parsed.key)) {
                updatedKeys.add(parsed.key);
                newLines.push(`${parsed.key}: ${map[parsed.key]}`);
            }
            continue;
        }

        newLines.push(line);
    }

    Object.keys(map).forEach((key) => {
        if (!updatedKeys.has(key)) {
            newLines.push(`${key}: ${map[key]}`);
        }
    });

    return newLines.join('\n');
};

const writeRemoteFile = async (conn, remotePath, content) => {
    const tempPath = `${remotePath}.tmp`;
    const base64Content = Buffer.from(content, 'utf8').toString('base64');

    const writeResult = await executeSSHCommand(
        conn,
        wrapTbpamCoreCommand(`echo '${base64Content}' | base64 -d > ${tempPath}`),
    );
    if (writeResult.code !== 0) {
        throw new Error(writeResult.stderr || writeResult.stdout || 'Failed to write temp file');
    }

    const moveResult = await executeSSHCommand(
        conn,
        wrapTbpamCoreCommand(`mv ${tempPath} ${remotePath} && echo "SUCCESS" || echo "FAILED"`),
    );

    if (moveResult.code !== 0 || !moveResult.stdout.includes('SUCCESS')) {
        throw new Error(moveResult.stderr || moveResult.stdout || 'Failed to move temp file into place');
    }
};

const normalizeUnitName = (name) => {
    if (!name) return null;
    const trimmed = String(name).trim();
    if (!trimmed) return null;
    return trimmed.endsWith('.service') ? trimmed : `${trimmed}.service`;
};

const DEFAULT_GUACD_CANDIDATES = ['guacd.service'];
const DEFAULT_WEB_CANDIDATES = [
    'tomcat.service',
];

/**
 * Resolve systemd units that actually exist on the remote host before restart.
 * Env overrides:
 *   TBPAM_CORE_GUACD_SERVICE  (e.g. guacd)
 *   TBPAM_CORE_WEB_SERVICE    (e.g. tomcat10)
 */
const resolveGuacamoleRestartServices = async (conn) => {
    const guacdOverride = normalizeUnitName(process.env.TBPAM_CORE_GUACD_SERVICE);
    const webOverride = normalizeUnitName(process.env.TBPAM_CORE_WEB_SERVICE);

    const guacdCandidates = guacdOverride
        ? [guacdOverride]
        : DEFAULT_GUACD_CANDIDATES;
    const webCandidates = webOverride
        ? [webOverride]
        : DEFAULT_WEB_CANDIDATES;

    const allCandidates = [...new Set([...guacdCandidates, ...webCandidates])];
    const checkCmd = allCandidates
        .map(
            (unit) =>
                `if systemctl cat ${unit} >/dev/null 2>&1; then echo "FOUND:${unit}"; fi`,
        )
        .join('; ');

    const checkResult = await executeSSHCommand(conn, checkCmd);
    const found = new Set(
        (checkResult.stdout || '')
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line.startsWith('FOUND:'))
            .map((line) => line.slice('FOUND:'.length)),
    );

    const guacdService = guacdCandidates.find((unit) => found.has(unit)) || null;
    const webService = webCandidates.find((unit) => found.has(unit)) || null;

    return {
        guacdService,
        webService,
        foundServices: [...found],
        checkedCandidates: allCandidates,
    };
};

const restartSystemdUnit = async (conn, unit) => {
    const result = await executeSSHCommand(
        conn,
        `sudo systemctl restart ${unit} && echo "RESTART_OK:${unit}" || echo "RESTART_FAIL:${unit}"`,
    );
    const ok = result.stdout.includes(`RESTART_OK:${unit}`);
    return {
        unit,
        success: ok,
        detail: (result.stderr || result.stdout || '').trim(),
    };
};

const applyAdConfigToGuacamole = async (adConfig, remoteServer) => {
    if (!remoteServer?.ip || !remoteServer?.username || !remoteServer?.password) {
        return {
            status: 400,
            success: false,
            outcome: 'failed',
            message: 'Missing remote server credentials: ip, username, password',
        };
    }

    let conn;
    try {
        conn = await createSSHConnection({
            host: remoteServer.ip,
            port: remoteServer.port || 22,
            username: remoteServer.username,
            password: remoteServer.password,
        });

        const readResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`cat ${GUACAMOLE_PROPERTIES_PATH} 2>/dev/null || echo ""`),
        );

        if (readResult.code !== 0) {
            conn.end();
            return {
                status: 500,
                success: false,
                outcome: 'failed',
                message: `Failed to read guacamole.properties: ${readResult.stderr || 'Unknown error'}`,
            };
        }

        const updatedContent = updateLdapConfiguration(readResult.stdout, adConfig);

        try {
            await writeRemoteFile(conn, GUACAMOLE_PROPERTIES_PATH, updatedContent);
        } catch (writeError) {
            conn.end();
            return {
                status: 500,
                success: false,
                outcome: 'failed',
                message: `Failed to write guacamole.properties: ${writeError.message}`,
            };
        }

        const verifyResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`grep -E '^ldap-hostname[:=]' ${GUACAMOLE_PROPERTIES_PATH} | tail -1`),
        );
        const expectedHostname = buildLdapPropertyMap(adConfig)['ldap-hostname'];
        const verifyLine = verifyResult.stdout.trim();
        if (!verifyLine.includes(expectedHostname)) {
            conn.end();
            return {
                status: 500,
                success: false,
                outcome: 'failed',
                message: `guacamole.properties write verification failed. Expected ldap-hostname "${expectedHostname}", got "${verifyLine || 'empty'}"`,
            };
        }

        if (process.env.TBPAM_CORE_CONTAINER_NAME) {
            const restartResult = await executeSSHCommand(conn, restartTbpamCoreCommand());
            conn.end();
            const container = process.env.TBPAM_CORE_CONTAINER_NAME;
            const ok = (restartResult.stdout || '').includes('RESTART_SUCCESS');
            if (!ok) {
                return {
                    status: 207,
                    success: false,
                    outcome: 'partially_successful',
                    message:
                        `AD configuration saved to guacamole.properties, but failed to restart ${container}`,
                    warning: (restartResult.stderr || restartResult.stdout || 'docker restart failed').trim(),
                    data: {
                        config_saved: true,
                        services_restarted: [],
                        services_failed: [{ unit: container, detail: restartResult.stderr || restartResult.stdout }],
                    },
                };
            }
            return {
                status: 200,
                success: true,
                outcome: 'successful',
                message: `AD configuration applied and ${container} restarted successfully`,
                data: {
                    config_saved: true,
                    services_restarted: [container],
                    services_failed: [],
                },
            };
        }

        const resolved = await resolveGuacamoleRestartServices(conn);
        const webOverride = normalizeUnitName(process.env.TBPAM_CORE_WEB_SERVICE);
        const guacdOverride = normalizeUnitName(process.env.TBPAM_CORE_GUACD_SERVICE);
        const unitsToRestart = [resolved.guacdService, resolved.webService].filter(Boolean);

        if (unitsToRestart.length === 0) {
            conn.end();
            return {
                status: 207,
                success: false,
                outcome: 'partially_successful',
                message:
                    'AD configuration saved to guacamole.properties, but no Guacamole/Tomcat systemd unit was found to restart',
                warning:
                    `Checked units: ${resolved.checkedCandidates.join(', ')}. ` +
                    'Set TBPAM_CORE_GUACD_SERVICE / TBPAM_CORE_WEB_SERVICE, or restart the correct service manually.',
                data: {
                    config_saved: true,
                    services_restarted: [],
                    services_failed: [],
                    checked_candidates: resolved.checkedCandidates,
                },
            };
        }

        const restartResults = [];
        for (const unit of unitsToRestart) {
            restartResults.push(await restartSystemdUnit(conn, unit));
        }
        conn.end();

        const restarted = restartResults.filter((r) => r.success).map((r) => r.unit);
        const failed = restartResults.filter((r) => !r.success);

        if (failed.length > 0) {
            const failedDetails = failed
                .map((r) => `${r.unit}: ${r.detail || 'restart failed'}`)
                .join('; ');

            return {
                status: 207,
                success: false,
                outcome: 'partially_successful',
                message:
                    `AD configuration saved, but service restart was partially successful. ` +
                    `Restarted: ${restarted.length ? restarted.join(', ') : 'none'}. ` +
                    `Failed: ${failed.map((r) => r.unit).join(', ')}.`,
                warning: failedDetails,
                data: {
                    config_saved: true,
                    services_restarted: restarted,
                    services_failed: failed.map((r) => ({
                        unit: r.unit,
                        detail: r.detail,
                    })),
                    checked_candidates: resolved.checkedCandidates,
                },
            };
        }

        // Config + discovered units restarted, but expected web unit was missing
        if (!resolved.webService) {
            const expectedWeb = webOverride || DEFAULT_WEB_CANDIDATES.join(', ');
            return {
                status: 207,
                success: false,
                outcome: 'partially_successful',
                message:
                    `AD configuration saved and ${resolved.guacdService} restarted, ` +
                    `but no Tomcat/Guacamole web service was found (expected: ${expectedWeb})`,
                warning:
                    'LDAP config is on disk, but the web app process was not restarted. ' +
                    'Set TBPAM_CORE_WEB_SERVICE to the correct unit name, or restart it manually.',
                data: {
                    config_saved: true,
                    services_restarted: restarted,
                    services_failed: [],
                    checked_candidates: resolved.checkedCandidates,
                    missing_web_service: true,
                },
            };
        }

        if (guacdOverride && !resolved.guacdService) {
            return {
                status: 207,
                success: false,
                outcome: 'partially_successful',
                message:
                    `AD configuration saved and ${resolved.webService} restarted, ` +
                    `but configured guacd unit was not found (${guacdOverride})`,
                warning: 'Set TBPAM_CORE_GUACD_SERVICE to a valid unit, or restart guacd manually.',
                data: {
                    config_saved: true,
                    services_restarted: restarted,
                    services_failed: [],
                    checked_candidates: resolved.checkedCandidates,
                    missing_guacd_service: true,
                },
            };
        }

        return {
            status: 200,
            success: true,
            outcome: 'successful',
            message:
                `AD configuration applied and services restarted successfully (${restarted.join(', ')})`,
            data: {
                config_saved: true,
                services_restarted: restarted,
                services_failed: [],
            },
        };
    } catch (error) {
        if (conn) conn.end();

        let message = 'SSH connection failed';
        let status = 500;

        if (error.message.includes('ENOTFOUND') || error.message.includes('ECONNREFUSED')) {
            message = `Cannot reach remote server ${remoteServer.ip}`;
            status = 503;
        } else if (error.message.includes('authentication')) {
            message = 'Authentication failed: Invalid credentials';
            status = 401;
        } else if (error.message.includes('timeout')) {
            message = 'Connection timeout';
            status = 504;
        }

        return {
            status,
            success: false,
            outcome: 'failed',
            message: `${message}: ${error.message}`,
        };
    }
};

const formatRow = (row) => ({
    id: row.id,
    name: row.name,
    ad_config: row.ad_config,
    created_at: row.created_at,
    updated_at: row.updated_at,
});

adConfigurationService.createAdConfiguration = async (payload, remoteServer = getRemoteServerFromEnv()) => {
    try {
        const { name, ad_config: adConfig } = payload;

        if (!name) {
            return { status: 400, success: false, message: 'name is required' };
        }

        const normalizedAdConfig = normalizeAdConfig(adConfig);
        const validationError = validateAdConfig(normalizedAdConfig);
        if (validationError) {
            return { status: 400, success: false, message: validationError };
        }

        const applyResult = await applyAdConfigToGuacamole(normalizedAdConfig, remoteServer);
        // Hard failure before/while writing properties — do not persist
        if (applyResult.outcome === 'failed') {
            return applyResult;
        }

        const result = await query(
            `INSERT INTO ad_configuration (name, ad_config)
             VALUES ($1, $2)
             RETURNING *`,
            [name, JSON.stringify(normalizedAdConfig)],
            { isWrite: true },
        );

        const row = formatRow(result.rows[0]);
        if (applyResult.outcome === 'partially_successful') {
            return {
                status: 207,
                success: false,
                outcome: 'partially_successful',
                message: applyResult.message,
                warning: applyResult.warning,
                data: {
                    ...row,
                    apply: applyResult.data || null,
                },
            };
        }

        return {
            status: 201,
            success: true,
            outcome: 'successful',
            message: 'AD configuration created and applied to Guacamole successfully',
            data: row,
        };
    } catch (error) {
        console.error('[AdConfiguration] create error:', error);
        return { status: 500, success: false, message: error.message };
    }
};

adConfigurationService.getAdConfigurations = async () => {
    try {
        const result = await query(
            'SELECT * FROM ad_configuration ORDER BY created_at DESC',
            [],
            { isWrite: false },
        );

        return {
            status: 200,
            success: true,
            message: 'AD configurations retrieved successfully',
            data: result.rows.map(formatRow),
        };
    } catch (error) {
        console.error('[AdConfiguration] list error:', error);
        return { status: 500, success: false, message: error.message };
    }
};

adConfigurationService.getAdConfigurationById = async (id) => {
    try {
        const result = await query(
            'SELECT * FROM ad_configuration WHERE id = $1',
            [id],
            { isWrite: false },
        );

        if (result.rows.length === 0) {
            return { status: 404, success: false, message: 'AD configuration not found' };
        }

        return {
            status: 200,
            success: true,
            message: 'AD configuration retrieved successfully',
            data: formatRow(result.rows[0]),
        };
    } catch (error) {
        console.error('[AdConfiguration] getById error:', error);
        return { status: 500, success: false, message: error.message };
    }
};

adConfigurationService.updateAdConfiguration = async (id, payload, remoteServer = getRemoteServerFromEnv()) => {
    try {
        const existing = await query(
            'SELECT * FROM ad_configuration WHERE id = $1',
            [id],
            { isWrite: false },
        );

        if (existing.rows.length === 0) {
            return { status: 404, success: false, message: 'AD configuration not found' };
        }

        const current = existing.rows[0];
        const name = payload.name ?? current.name;
        const adConfig = normalizeAdConfig(payload.ad_config ?? current.ad_config);

        const validationError = validateAdConfig(adConfig);
        if (validationError) {
            return { status: 400, success: false, message: validationError };
        }

        const applyResult = await applyAdConfigToGuacamole(adConfig, remoteServer);
        // Hard failure before/while writing properties — do not persist
        if (applyResult.outcome === 'failed') {
            return applyResult;
        }

        const result = await query(
            `UPDATE ad_configuration
             SET name = $1,
                 ad_config = $2,
                 updated_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [name, JSON.stringify(adConfig), id],
            { isWrite: true },
        );

        const row = formatRow(result.rows[0]);
        if (applyResult.outcome === 'partially_successful') {
            return {
                status: 207,
                success: false,
                outcome: 'partially_successful',
                message: applyResult.message,
                warning: applyResult.warning,
                data: {
                    ...row,
                    apply: applyResult.data || null,
                },
            };
        }

        return {
            status: 200,
            success: true,
            outcome: 'successful',
            message: 'AD configuration updated and applied to Guacamole successfully',
            data: row,
        };
    } catch (error) {
        console.error('[AdConfiguration] update error:', error);
        return { status: 500, success: false, message: error.message };
    }
};

adConfigurationService.deleteAdConfiguration = async (id) => {
    try {
        const result = await query(
            'DELETE FROM ad_configuration WHERE id = $1 RETURNING id',
            [id],
            { isWrite: true },
        );

        if (result.rows.length === 0) {
            return { status: 404, success: false, message: 'AD configuration not found' };
        }

        return {
            status: 200,
            success: true,
            message: 'AD configuration deleted successfully',
        };
    } catch (error) {
        console.error('[AdConfiguration] delete error:', error);
        return { status: 500, success: false, message: error.message };
    }
};
