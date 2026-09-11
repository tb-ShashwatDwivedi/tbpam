import { query } from '../config/db.js';
import { createSSHConnection, executeSSHCommand } from '../helpers/helpers.js';
import { restartGuacdCommand, wrapTbpamCoreCommand } from '../vault/hsmHostCommands.js';
import {
    parseSyslogFromProperties,
    updateSyslogConfiguration,
    disableSyslogConfiguration,
    syslogConfigsMatch,
    normalizeSyslogConfig,
} from '../helpers/syslogConfigHelper.js';

export const syslogConfigurationService = {};

const GUACAMOLE_PROPERTIES_PATH =
    process.env.TBPAM_CORE_PROPERTIES_PATH || '/etc/guacamole/guacamole.properties';

export const getRemoteServerFromEnv = () => ({
    ip: process.env.TBPAM_CORE_HOST || '192.168.0.184',
    username: process.env.TBPAM_CORE_USERNAME || 'root',
    password: process.env.TBPAM_CORE_PASSWORD || '1234',
    port: parseInt(process.env.TBPAM_CORE_SSH_PORT || '22', 10),
});

const validateRemoteServer = (remoteServer) => {
    if (!remoteServer?.ip || !remoteServer?.username || !remoteServer?.password) {
        return 'Missing remote server credentials: ip, username, password';
    }
    return null;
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

const readGuacamoleProperties = async (remoteServer) => {
    const credsError = validateRemoteServer(remoteServer);
    if (credsError) {
        return { success: false, status: 400, message: credsError };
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
        conn.end();

        if (readResult.code !== 0) {
            return {
                success: false,
                status: 500,
                message: `Failed to read guacamole.properties: ${readResult.stderr || 'Unknown error'}`,
            };
        }

        return { success: true, content: readResult.stdout };
    } catch (error) {
        if (conn) conn.end();

        let message = 'SSH connection failed';
        let status = 500;

        if (error.message.includes('Cannot reach remote server')) {
            status = 503;
            message = error.message;
        } else if (error.message.includes('Authentication failed')) {
            status = 401;
            message = error.message;
        } else if (error.message.includes('timeout')) {
            status = 504;
            message = error.message;
        }

        return { success: false, status, message };
    }
};

const loadDbConfig = async () => {
    const result = await query(
        'SELECT config FROM syslog_configuration ORDER BY id DESC LIMIT 1',
        [],
        { isWrite: false },
    );
    return result.rows[0]?.config || null;
};

const persistSyslogConfiguration = async (configData) => {
    await query('DELETE FROM syslog_configuration WHERE true', [], { isWrite: true });
    await query(
        'INSERT INTO syslog_configuration (config) VALUES ($1)',
        [JSON.stringify(configData)],
        { isWrite: true },
    );
};

const clearSyslogConfiguration = async () => {
    await query('DELETE FROM syslog_configuration WHERE true', [], { isWrite: true });
};

const mergeFileAndDb = (fileConfig, dbConfig) => ({
    ...fileConfig,
    syslogName: dbConfig?.syslogName || fileConfig.syslogName,
});

/**
 * File is runtime authority. Read guacamole.properties, reconcile DB to match.
 */
export const reconcileSyslogFromFile = async (remoteServer = getRemoteServerFromEnv()) => {
    const readResult = await readGuacamoleProperties(remoteServer);
    if (!readResult.success) {
        return readResult;
    }

    const fileConfig = parseSyslogFromProperties(readResult.content);
    const dbConfig = await loadDbConfig();

    if (!fileConfig) {
        if (dbConfig) {
            await clearSyslogConfiguration();
        }
        return { success: true, config: null, syncStatus: 'cleared' };
    }

    const merged = mergeFileAndDb(fileConfig, dbConfig);
    const operationalMatch = syslogConfigsMatch(dbConfig, merged);
    const nameOnlyDrift = operationalMatch && dbConfig?.syslogName !== merged.syslogName;

    if (!operationalMatch || nameOnlyDrift) {
        const persisted = {
            ...merged,
            updatedAt: new Date().toISOString(),
            source: 'guacamole.properties',
        };
        await persistSyslogConfiguration(persisted);
        return {
            success: true,
            config: persisted,
            syncStatus: operationalMatch ? 'in_sync' : 'reconciled_from_file',
        };
    }

    return { success: true, config: merged, syncStatus: 'in_sync' };
};

const applySyslogToFile = async (remoteServer, config, { disable = false } = {}) => {
    const credsError = validateRemoteServer(remoteServer);
    if (credsError) {
        return { success: false, status: 400, message: credsError };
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
                success: false,
                status: 500,
                message: `Failed to read guacamole.properties: ${readResult.stderr || 'Unknown error'}`,
            };
        }

        const updatedContent = disable
            ? disableSyslogConfiguration(readResult.stdout)
            : updateSyslogConfiguration(readResult.stdout, config);

        await writeRemoteFile(conn, GUACAMOLE_PROPERTIES_PATH, updatedContent);

        const verifyResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`cat ${GUACAMOLE_PROPERTIES_PATH} 2>/dev/null || echo ""`),
        );

        if (verifyResult.code !== 0) {
            conn.end();
            return {
                success: false,
                status: 500,
                message: 'Failed to verify guacamole.properties after write',
            };
        }

        const verified = disable
            ? !parseSyslogFromProperties(verifyResult.stdout)
            : syslogConfigsMatch(
                config,
                parseSyslogFromProperties(verifyResult.stdout),
            );

        if (!verified) {
            conn.end();
            return {
                success: false,
                status: 500,
                message: 'guacamole.properties write verification failed',
            };
        }

        const restartResult = await executeSSHCommand(conn, restartGuacdCommand());
        conn.end();

        const restartOk = restartResult.stdout.includes('RESTART_SUCCESS');
        return {
            success: true,
            restartOk,
            restartDetail: (restartResult.stderr || restartResult.stdout || '').trim(),
        };
    } catch (error) {
        if (conn) conn.end();
        return {
            success: false,
            status: 500,
            message: error.message || 'Failed to apply syslog configuration',
        };
    }
};

syslogConfigurationService.getSyslogConfiguration = async (remoteServer = getRemoteServerFromEnv()) => {
    try {
        const reconcile = await reconcileSyslogFromFile(remoteServer);
        if (!reconcile.success) {
            return {
                status: reconcile.status || 500,
                success: false,
                message: reconcile.message,
            };
        }

        if (!reconcile.config) {
            return {
                status: 404,
                success: false,
                message: 'No syslog configuration found',
            };
        }

        return {
            status: 200,
            success: true,
            message:
                reconcile.syncStatus === 'reconciled_from_file'
                    ? 'Syslog configuration synced from guacamole.properties'
                    : 'Syslog configuration retrieved successfully',
            syncStatus: reconcile.syncStatus,
            data: reconcile.config,
        };
    } catch (error) {
        console.error('Error retrieving syslog configuration:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve syslog configuration: ${error.message}`,
        };
    }
};

syslogConfigurationService.configureSyslog = async (payload, remoteServer = getRemoteServerFromEnv()) => {
    const normalized = normalizeSyslogConfig(payload);
    if (!normalized?.protocol || !normalized?.host || !normalized?.format) {
        return {
            status: 400,
            success: false,
            message: 'Missing required fields: syslogName, protocol, host, port, format',
        };
    }

    const applyResult = await applySyslogToFile(remoteServer, normalized);
    if (!applyResult.success) {
        return {
            status: applyResult.status || 500,
            success: false,
            message: applyResult.message,
        };
    }

    const configData = {
        ...normalized,
        updatedAt: new Date().toISOString(),
        source: 'api',
    };

    try {
        await persistSyslogConfiguration(configData);
    } catch (dbError) {
        console.error('Error storing syslog configuration in database:', dbError);
        return {
            status: 207,
            success: true,
            message: 'Syslog configuration applied to guacamole.properties but failed to store in database',
            warning: 'Configuration not saved to database. Re-fetch to reconcile.',
            syncStatus: 'file_only',
            data: configData,
        };
    }

    if (!applyResult.restartOk) {
        return {
            status: 207,
            success: true,
            message: `Syslog configuration saved but failed to restart guacd: ${applyResult.restartDetail || 'Unknown error'}`,
            warning: 'Service restart failed. Please restart guacd manually.',
            syncStatus: 'in_sync',
            data: configData,
        };
    }

    return {
        status: 200,
        success: true,
        message: 'Syslog configuration updated and guacd service restarted successfully',
        syncStatus: 'in_sync',
        data: configData,
    };
};

syslogConfigurationService.deleteSyslogConfiguration = async (remoteServer = getRemoteServerFromEnv()) => {
    const applyResult = await applySyslogToFile(remoteServer, null, { disable: true });
    if (!applyResult.success) {
        return {
            status: applyResult.status || 500,
            success: false,
            message: applyResult.message,
        };
    }

    await clearSyslogConfiguration();

    if (!applyResult.restartOk) {
        return {
            status: 207,
            success: true,
            message: `Syslog disabled in guacamole.properties but failed to restart guacd: ${applyResult.restartDetail || 'Unknown error'}`,
            warning: 'Service restart failed. Please restart guacd manually.',
            syncStatus: 'cleared',
        };
    }

    return {
        status: 200,
        success: true,
        message: 'Syslog configuration removed successfully',
        syncStatus: 'cleared',
    };
};

export const syncSyslogOnStartup = () => {
    reconcileSyslogFromFile(getRemoteServerFromEnv()).catch((err) => {
        console.warn('[syslog] startup sync skipped:', err.message);
    });
};
