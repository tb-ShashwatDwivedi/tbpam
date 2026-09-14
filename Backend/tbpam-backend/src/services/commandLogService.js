import { query } from '../config/db.js';
import { createSSHConnection, executeSSHCommand } from '../helpers/helpers.js';
import { wrapTbpamCoreCommand } from '../vault/hsmHostCommands.js';
import { notificationService } from './notificationService.js';

const NOTIFY_CURSOR_KEY = '__command_log_notify_cursor__';

const getCommandLogsPath = () =>
    process.env.GUACAMOLE_COMMAND_LOGS_PATH
    || process.env.TBPAM_CORE_COMMAND_LOGS_PATH
    || '/var/log/guacamole/commands';

const getSshCommandsLogName = () =>
    process.env.GUACAMOLE_SSH_COMMANDS_LOG || 'ssh_commands.log';

const getRestrictedCommandsLogName = () =>
    process.env.GUACAMOLE_RESTRICTED_COMMANDS_LOG || 'restricted_commands.log';

export const isAlertWorthyCommandLog = (row) => {
    const type = String(row?.type || '').toLowerCase();
    const status = String(row?.command_status || '').toLowerCase();
    return type === 'dangerous'
        || type === 'restricted'
        || status === 'blocked'
        || status === 'denied';
};

export const notifyCommandLogAlert = async (row) => {
    if (!isAlertWorthyCommandLog(row)) return false;
    if (row.id != null) {
        const dup = await query(
            `SELECT 1 FROM notification_events
             WHERE event_type IN ('command_executed', 'command_execution')
               AND context->>'command_log_id' = $1
             LIMIT 1`,
            [String(row.id)],
        );
        if (dup.rows.length) return false;
    }

    const context = {
        command_log_id: row.id ?? null,
        action: 'COMMAND_BLOCKED',
        username: row.username,
        asset_ip: row.asset_ip,
        command: row.command,
        command_type: row.type,
        status: row.command_status || row.type,
        connection_id: row.connection_session_id,
        session_id: row.session_id,
        severity: row.type === 'dangerous' ? 'high' : 'medium',
        detail: `Blocked/dangerous command by ${row.username || 'unknown'} on ${row.asset_ip || 'unknown'}: ${row.command || '(empty)'}`,
    };

    await notificationService.triggerNotification('command_executed', context).catch(() => { });
    return true;
};

const getNotifyCursor = async () => {
    const result = await query(
        `SELECT last_line_offset FROM log_sync_state WHERE log_file = $1 LIMIT 1`,
        [NOTIFY_CURSOR_KEY],
    );
    return Number(result.rows[0]?.last_line_offset || 0);
};

const setNotifyCursor = async (commandLogId) => {
    await query(
        `INSERT INTO log_sync_state (log_file, last_line_offset, last_synced_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (log_file) DO UPDATE
         SET last_line_offset = EXCLUDED.last_line_offset,
             last_synced_at = NOW()`,
        [NOTIFY_CURSOR_KEY, commandLogId],
        { isWrite: true },
    );
};

/** Notify for alert-worthy rows inserted outside sync (e.g. Guacamole JDBC). */
export const processPendingCommandLogNotifications = async () => {
    const cursor = await getNotifyCursor();
    const result = await query(
        `SELECT *
         FROM command_logs
         WHERE id > $1
           AND (
             type IN ('dangerous', 'restricted')
             OR LOWER(COALESCE(command_status, '')) IN ('blocked', 'denied')
           )
         ORDER BY id ASC`,
        [cursor],
    );

    let lastId = cursor;
    let notified = 0;
    for (const row of result.rows) {
        if (await notifyCommandLogAlert(row)) notified += 1;
        lastId = row.id;
    }

    if (lastId > cursor) {
        await setNotifyCursor(lastId);
    }

    return notified;
};

const getLogSyncOffset = async (logFile) => {
    const result = await query(
        `SELECT last_line_offset FROM log_sync_state WHERE log_file = $1 LIMIT 1`,
        [logFile],
    );
    return Number(result.rows[0]?.last_line_offset || 0);
};

const setLogSyncOffset = async (logFile, offset) => {
    await query(
        `INSERT INTO log_sync_state (log_file, last_line_offset, last_synced_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (log_file) DO UPDATE
         SET last_line_offset = EXCLUDED.last_line_offset,
             last_synced_at = NOW()`,
        [logFile, offset],
        { isWrite: true },
    );
};

const normalizeCommandLogEntry = (parsed, defaults = {}) => {
    const timestamp = parsed.timestamp || parsed.time || parsed.created_at;
    const command = parsed.command != null ? String(parsed.command).trim() : '';
    if (!timestamp || !command) return null;

    const type = String(parsed.type || defaults.type || 'normal').toLowerCase();
    const commandStatus = String(
        parsed.command_status || parsed.status || defaults.command_status || 'executed',
    ).toLowerCase();

    return {
        timestamp: new Date(timestamp).toISOString(),
        asset_ip: String(parsed.asset_ip || parsed.host || defaults.asset_ip || 'unknown'),
        connection_session_id: String(
            parsed.connection_session_id || parsed.session_id || defaults.connection_session_id || 'unknown',
        ),
        session_id: String(parsed.session_id || parsed.connection_session_id || 'unknown'),
        username: String(parsed.username || parsed.user || defaults.username || 'unknown'),
        execution_path: String(parsed.execution_path || parsed.path || 'unknown'),
        asset_username: String(parsed.asset_username || parsed.asset_user || 'unknown'),
        command,
        type: ['normal', 'dangerous', 'restricted'].includes(type) ? type : defaults.type || 'normal',
        command_status: commandStatus,
        exit_code: parsed.exit_code ?? null,
        output: parsed.output ?? null,
        error_message: parsed.error_message ?? null,
    };
};

/** Supports JSON lines and pipe-delimited log rows from Guacamole command logging. */
export const parseCommandLogLine = (line, defaults = {}) => {
    const trimmed = String(line || '').trim();
    if (!trimmed || trimmed.startsWith('#')) return null;

    if (trimmed.startsWith('{')) {
        try {
            return normalizeCommandLogEntry(JSON.parse(trimmed), defaults);
        } catch {
            return null;
        }
    }

    const parts = trimmed.split('|').map((part) => part.trim());
    if (parts.length < 6) return null;

    const [
        timestamp,
        connectionSessionId,
        sessionId,
        username,
        assetIp,
        command,
        type,
        commandStatus,
        executionPath,
        assetUsername,
    ] = parts;

    return normalizeCommandLogEntry({
        timestamp,
        connection_session_id: connectionSessionId,
        session_id: sessionId,
        username,
        asset_ip: assetIp,
        command,
        type,
        command_status: commandStatus,
        execution_path: executionPath,
        asset_username: assetUsername,
    }, defaults);
};

const insertCommandLog = async (entry) => {
    const result = await query(
        `INSERT INTO command_logs (
            timestamp, asset_ip, connection_session_id, session_id, username,
            execution_path, asset_username, command, type, command_status,
            exit_code, output, error_message
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (timestamp, connection_session_id, type) DO NOTHING
         RETURNING *`,
        [
            entry.timestamp,
            entry.asset_ip,
            entry.connection_session_id,
            entry.session_id,
            entry.username,
            entry.execution_path,
            entry.asset_username,
            entry.command,
            entry.type,
            entry.command_status,
            entry.exit_code,
            entry.output,
            entry.error_message,
        ],
        { isWrite: true },
    );

    return result.rows[0] ?? null;
};

const syncLogFile = async (conn, logFilePath, defaults = {}) => {
    const offset = await getLogSyncOffset(logFilePath);
    const readCmd = wrapTbpamCoreCommand(
        `if [ -f ${logFilePath} ]; then tail -c +$(( ${offset} + 1 )) ${logFilePath}; else echo ""; fi`,
    );
    const readResult = await executeSSHCommand(conn, readCmd);
    const chunk = readResult.stdout || '';

    if (!chunk) {
        return { synced: 0 };
    }

    let synced = 0;
    const lines = chunk.split('\n');

    for (const line of lines) {
        const entry = parseCommandLogLine(line, defaults);
        if (!entry) continue;

        const inserted = await insertCommandLog(entry);
        if (inserted) synced += 1;
    }

    await setLogSyncOffset(logFilePath, offset + Buffer.byteLength(chunk, 'utf8'));
    return { synced };
};

const getRemoteServerConfig = () => {
    const host = process.env.TBPAM_CORE_HOST || process.env.GUACAMOLE_HOST;
    const username = process.env.TBPAM_CORE_USERNAME || process.env.GUACAMOLE_USERNAME;
    const password = process.env.TBPAM_CORE_PASSWORD || process.env.GUACAMOLE_PASSWORD;
    const port = parseInt(process.env.TBPAM_CORE_SSH_PORT || process.env.GUACAMOLE_SSH_PORT || '22', 10);

    if (!host || !username || !password) {
        return null;
    }

    return { host, username, password, port };
};

export const syncCommandLogs = async () => {
    try {
        let fileSynced = 0;

        const remote = getRemoteServerConfig();
        if (remote) {
            const conn = await createSSHConnection({
                host: remote.host,
                port: remote.port,
                username: remote.username,
                password: remote.password,
                readyTimeout: 20000,
            });

            try {
                const basePath = getCommandLogsPath();
                const sshLog = `${basePath}/${getSshCommandsLogName()}`;
                const restrictedLog = `${basePath}/${getRestrictedCommandsLogName()}`;

                const sshResult = await syncLogFile(conn, sshLog, {
                    type: 'normal',
                    command_status: 'executed',
                });
                const restrictedResult = await syncLogFile(conn, restrictedLog, {
                    type: 'restricted',
                    command_status: 'blocked',
                });

                fileSynced = sshResult.synced + restrictedResult.synced;
            } finally {
                conn.end();
            }
        }

        const notified = await processPendingCommandLogNotifications();

        return {
            status: 200,
            success: true,
            message: 'Command logs synced',
            synced: fileSynced,
            notified,
        };
    } catch (error) {
        console.error('[CommandLogService] syncCommandLogs error:', error.message);
        return {
            status: 500,
            success: false,
            message: `Failed to sync command logs: ${error.message}`,
        };
    }
};

export const startCommandLogSyncOnStartup = () => {
    const intervalMs = parseInt(process.env.COMMAND_LOG_SYNC_INTERVAL || '60000', 10);
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;

    const run = () => {
        syncCommandLogs().catch((err) => {
            console.warn('[CommandLogService] periodic sync failed:', err.message);
        });
    };

    run();
    setInterval(run, intervalMs);
};

export const commandLogService = {
    isAlertWorthyCommandLog,
    notifyCommandLogAlert,
    parseCommandLogLine,
    processPendingCommandLogNotifications,
    syncCommandLogs,
    startCommandLogSyncOnStartup,
};
