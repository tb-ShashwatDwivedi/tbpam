import net from 'net';
import { query } from '../config/db.js';
import { script } from '../constants/Scripts.js';
import { breakGlass, getLinuxCreds } from '../vault/vaultBroker.js';
import {
    getSyncedGuacamoleCredentials,
    isVaultInfrastructureError,
    logHsmGlassBreakEvent,
} from '../vault/vaultConnectionFallback.js';
import { writeHsmEscrowSnapshot } from '../vault/hsmEscrowFileStore.js';
import { queueVaultRotateOnSessionEnd, resolveVaultTargetHost } from './vaultSessionRotateService.js';
import { notificationService } from './notificationService.js';

const loadConnectionParameters = async (connectionId) => {
    const result = await query(
        `SELECT parameter_name, parameter_value
         FROM guacamole_connection_parameter
         WHERE connection_id = $1`,
        [connectionId],
    );
    const map = {};
    for (const row of result.rows || []) {
        map[row.parameter_name] = row.parameter_value;
    }
    return map;
};

const isVaultPlaceholderCreds = (params) => {
    const paramUser = String(params.username || '').trim();
    const paramPass = String(params.password || '').trim();
    return (
        /^\$\{\s*tbpam_username\s*\}/i.test(paramUser)
        || /^\$\{\s*tbpam_password\s*\}/i.test(paramPass)
    );
};

/**
 * Prepare Guacamole JDBC connection parameters for launch using the existing
 * vault broker (no Guacamole authToken / REST).
 */
export const prepareConnectionVaultForLaunch = async (connectionId, protocol = 'ssh') => {
    const id = Number.parseInt(String(connectionId), 10);
    if (!Number.isFinite(id)) {
        return { status: 400, success: false, message: 'Invalid connection id' };
    }

    const params = await loadConnectionParameters(id);
    const modeRes = await query(
        `SELECT attribute_value FROM guacamole_connection_attribute
         WHERE connection_id = $1 AND attribute_name = 'tbpam-auth-mode' LIMIT 1`,
        [id],
    ).catch(() => null);
    const persistedMode = String(modeRes?.rows?.[0]?.attribute_value || '').trim().toLowerCase();

    if (!isVaultPlaceholderCreds(params) && persistedMode !== 'vault') {
        return { status: 200, success: true, message: 'Non-vault connection ready', data: null };
    }

    let connectionIp = String(params.hostname || '').trim();
    if (!connectionIp) {
        const connectionIpRow = await query(script.GET_CONNECTION_IP, [id]);
        if (!connectionIpRow?.rows?.length) {
            return { status: 404, success: false, message: 'Connection ip not found', data: null };
        }
        connectionIp = connectionIpRow.rows[0].parameter_value;
    }

    const vaultKeyHost = await resolveVaultTargetHost(connectionIp);
    if (!vaultKeyHost || net.isIP(vaultKeyHost) === 0) {
        return {
            status: 400,
            success: false,
            message: 'Connection hostname must resolve to an IPv4 address for Vault',
        };
    }
    connectionIp = vaultKeyHost;

    const proto = String(protocol || 'ssh').toLowerCase();
    if (proto !== 'ssh') {
        return {
            status: 400,
            success: false,
            code: 'PROTOCOL_NOT_SUPPORTED',
            message: 'Gateway vault prep supports SSH in this milestone',
        };
    }

    let vaultData;
    let vaultUnavailable = false;
    let usedGlassBreak = false;

    try {
        vaultData = { status: 200, data: await getLinuxCreds(connectionIp), success: true };
    } catch (error) {
        vaultUnavailable = isVaultInfrastructureError(error);
        if (!vaultUnavailable) {
            try {
                const escrow = await breakGlass(connectionIp);
                vaultData = {
                    status: 200,
                    success: true,
                    data: {
                        username: escrow.username,
                        password: escrow.password,
                        port: escrow.port || 22,
                        ttl: 3600,
                    },
                };
                usedGlassBreak = true;
            } catch {
                vaultData = {
                    status: error.statusCode || 500,
                    success: false,
                    message: error.message,
                    data: null,
                };
            }
        }
        if (vaultData?.status !== 200 && vaultUnavailable) {
            const synced = await getSyncedGuacamoleCredentials(id);
            if (synced) {
                vaultData = { status: 200, success: true, data: synced };
                usedGlassBreak = true;
                await logHsmGlassBreakEvent({
                    ip: connectionIp,
                    connectionId: id,
                    source: 'vault_container_down',
                    detail: `last-synced Guacamole credentials for connection ${id}`,
                });
            } else {
                vaultData = {
                    status: error.statusCode || 500,
                    success: false,
                    message: error.message,
                    data: null,
                };
            }
        }
    }

    if (usedGlassBreak && vaultData?.status === 200 && !vaultUnavailable) {
        await logHsmGlassBreakEvent({
            ip: connectionIp,
            connectionId: id,
            source: 'escrow_transit',
        });
    }

    if (vaultData.status !== 200) {
        notificationService.triggerNotification('vault_out_of_sync', {
            action: 'VAULT_SYNC_FAILED',
            asset_ip: connectionIp,
            status: `HTTP ${vaultData.status}`,
            detail: `Vault password sync failed for connection ID ${id} (${connectionIp})`,
        }).catch(() => {});
        return vaultData;
    }

    await query(script.SET_CONNECTION_VAULT_PASSWORD, [id, vaultData?.data?.password || ''], { isWrite: true });
    await query(script.SET_CONNECTION_VAULT_USERNAME, [id, vaultData?.data?.username || ''], { isWrite: true });
    await query(
        `INSERT INTO guacamole_connection_attribute (connection_id, attribute_name, attribute_value)
         VALUES ($1, 'tbpam-auth-mode', 'vault')
         ON CONFLICT (connection_id, attribute_name) DO UPDATE SET attribute_value = EXCLUDED.attribute_value`,
        [id],
        { isWrite: true },
    ).catch(() => {});

    await writeHsmEscrowSnapshot(
        connectionIp,
        vaultData?.data?.username,
        vaultData?.data?.password,
    );

    if (!vaultUnavailable) {
        queueVaultRotateOnSessionEnd(id, connectionIp, proto);
    }

    return {
        status: 200,
        success: true,
        message: usedGlassBreak
            ? 'Vault unavailable; session opened using break-glass credentials'
            : 'Vault credentials synced to connection',
        data: { broker: 'tbpam-vault', rotatedOnClose: !vaultUnavailable },
    };
};