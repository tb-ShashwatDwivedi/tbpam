import { query } from '../config/db.js';
import { createSSHConnection, executeSSHCommand } from '../helpers/helpers.js';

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
    const tempPath = '/tmp/guacamole_ad_temp.properties';

    await new Promise((resolve, reject) => {
        conn.sftp((err, sftp) => {
            if (err) return reject(err);

            const stream = sftp.createWriteStream(tempPath);

            stream.on('error', (streamErr) => {
                sftp.end();
                reject(streamErr);
            });

            stream.on('close', () => {
                sftp.end();
                resolve();
            });

            stream.end(content);
        });
    });

    const moveResult = await executeSSHCommand(
        conn,
        `mv ${tempPath} ${remotePath} && echo "SUCCESS" || echo "FAILED"`,
    );

    if (moveResult.code !== 0 || !moveResult.stdout.includes('SUCCESS')) {
        throw new Error(moveResult.stderr || moveResult.stdout || 'Failed to move temp file into place');
    }
};

const applyAdConfigToGuacamole = async (adConfig, remoteServer) => {
    if (!remoteServer?.ip || !remoteServer?.username || !remoteServer?.password) {
        return {
            status: 400,
            success: false,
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
            `cat ${GUACAMOLE_PROPERTIES_PATH} 2>/dev/null || echo ""`,
        );

        if (readResult.code !== 0) {
            return {
                status: 500,
                success: false,
                message: `Failed to read guacamole.properties: ${readResult.stderr || 'Unknown error'}`,
            };
        }

        const updatedContent = updateLdapConfiguration(readResult.stdout, adConfig);

        try {
            await writeRemoteFile(conn, GUACAMOLE_PROPERTIES_PATH, updatedContent);
        } catch (writeError) {
            return {
                status: 500,
                success: false,
                message: `Failed to write guacamole.properties: ${writeError.message}`,
            };
        }

        const verifyResult = await executeSSHCommand(
            conn,
            `grep -E '^ldap-hostname[:=]' ${GUACAMOLE_PROPERTIES_PATH} | tail -1`,
        );
        const expectedHostname = buildLdapPropertyMap(adConfig)['ldap-hostname'];
        const verifyLine = verifyResult.stdout.trim();
        if (!verifyLine.includes(expectedHostname)) {
            return {
                status: 500,
                success: false,
                message: `guacamole.properties write verification failed. Expected ldap-hostname "${expectedHostname}", got "${verifyLine || 'empty'}"`,
            };
        }

        const restartCommand =
            'sudo systemctl restart guacd.service && ' +
            'sudo systemctl restart tomcat9.service && ' +
            'echo "RESTART_SUCCESS" || echo "RESTART_FAILED"';

        const restartResult = await executeSSHCommand(conn, restartCommand);
        conn.end();

        if (restartResult.code !== 0 || !restartResult.stdout.includes('RESTART_SUCCESS')) {
            return {
                status: 207,
                success: true,
                message:
                    'AD configuration updated in guacamole.properties but failed to restart Guacamole services',
                warning: restartResult.stderr || 'Please restart guacd and tomcat9 manually.',
            };
        }

        return {
            status: 200,
            success: true,
            message: 'AD configuration applied to guacamole.properties and services restarted successfully',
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
        if (!applyResult.success && applyResult.status !== 207) {
            return applyResult;
        }

        const result = await query(
            `INSERT INTO ad_configuration (name, ad_config)
             VALUES ($1, $2)
             RETURNING *`,
            [name, JSON.stringify(normalizedAdConfig)],
            { isWrite: true },
        );

        return {
            status: 201,
            success: true,
            message: applyResult.warning
                ? 'AD configuration created but Guacamole service restart had issues'
                : 'AD configuration created and applied to Guacamole successfully',
            warning: applyResult.warning,
            data: formatRow(result.rows[0]),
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
        if (!applyResult.success && applyResult.status !== 207) {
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

        return {
            status: 200,
            success: true,
            message: applyResult.warning
                ? 'AD configuration updated but Guacamole service restart had issues'
                : 'AD configuration updated and applied to Guacamole successfully',
            warning: applyResult.warning,
            data: formatRow(result.rows[0]),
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
