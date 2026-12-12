import crypto from 'crypto';
import { query } from '../config/db.js';
import { getDefaultCoreUrl, getCoreLoginOrder } from '../config/coreUrls.js';
import { userCanReadConnection } from './connectionAccessService.js';
import { prepareConnectionVaultForLaunch } from './pamConnectionVaultPrep.js';
import {
    pamSessionGatewayEnabled,
    pamLaunchGrantTtlSeconds,
} from '../constants/featureFlags.js';

const PAM_SESSION_STATES = {
    REQUESTED: 'requested',
    AUTHORIZED: 'authorized',
    LAUNCH_GRANT_ISSUED: 'launch_grant_issued',
    CONNECTING: 'connecting',
    ACTIVE: 'active',
    FAILED: 'failed',
    TERMINATED: 'terminated',
};

const sha256Hex = (value) =>
    crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');

const randomGrantSecret = () => crypto.randomBytes(32).toString('base64url');

const loadConnectionMeta = async (connectionId) => {
    const result = await query(
        `SELECT connection_id, connection_name, protocol
         FROM guacamole_connection
         WHERE connection_id = $1
         LIMIT 1`,
        [connectionId],
    );
    return result.rows?.[0] || null;
};

const markPamSessionState = async (pamSessionId, status, extra = {}) => {
    const fields = ['status = $2', 'updated_at = NOW()'];
    const values = [pamSessionId, status];
    let idx = 3;

    if (extra.failureReason != null) {
        fields.push(`failure_reason = $${idx}`);
        values.push(String(extra.failureReason).slice(0, 2000));
        idx += 1;
    }
    if (extra.tunnelUuid != null) {
        fields.push(`tunnel_uuid = $${idx}`);
        values.push(String(extra.tunnelUuid));
        idx += 1;
    }

    await query(
        `UPDATE pam_sessions SET ${fields.join(', ')} WHERE id = $1`,
        values,
        { isWrite: true },
    );
};

/**
 * Create a PAM-owned session and single-use launch grant (SSH pilot).
 */
export const createPamLaunchSession = async ({
    connectionId,
    protocol,
    username,
    tenantId = null,
    userId = null,
    sourceIp = 'unknown',
}) => {
    if (!pamSessionGatewayEnabled()) {
        return {
            status: 503,
            success: false,
            code: 'GATEWAY_DISABLED',
            message: 'PAM Session Gateway is not enabled (set PAM_SESSION_GATEWAY_ENABLED=true)',
        };
    }

    const connId = Number.parseInt(String(connectionId), 10);
    if (!Number.isFinite(connId)) {
        return { status: 400, success: false, message: 'connectionId must be numeric' };
    }

    const proto = String(protocol || '').trim().toLowerCase();
    if (proto !== 'ssh') {
        return {
            status: 400,
            success: false,
            code: 'PROTOCOL_NOT_SUPPORTED',
            message: 'PAM Session Gateway pilot supports SSH only',
        };
    }

    const pamUsername = String(username || '').trim();
    if (!pamUsername) {
        return { status: 401, success: false, message: 'Authenticated username required' };
    }

    const allowed = await userCanReadConnection(pamUsername, connId);
    if (!allowed) {
        return {
            status: 403,
            success: false,
            code: 'ASSET_ACCESS_DENIED',
            message: 'You are not authorized to access this asset',
        };
    }

    const meta = await loadConnectionMeta(connId);
    if (!meta) {
        return { status: 404, success: false, message: 'Connection not found' };
    }
    if (String(meta.protocol || '').trim().toLowerCase() !== 'ssh') {
        return {
            status: 400,
            success: false,
            code: 'PROTOCOL_MISMATCH',
            message: 'Connection protocol is not SSH',
        };
    }

    const cores = getCoreLoginOrder();
    const core = cores[0];
    const coreUrl = core?.url || getDefaultCoreUrl();
    if (!coreUrl) {
        return { status: 503, success: false, message: 'No Guacamole core URL configured' };
    }

    const vaultResult = await prepareConnectionVaultForLaunch(connId, proto);

    if (!vaultResult?.success) {
        return {
            status: vaultResult?.status || 500,
            success: false,
            code: 'VAULT_PREP_FAILED',
            message: vaultResult?.message || 'Vault credential preparation failed',
        };
    }

    const pamSessionId = crypto.randomUUID();
    const grantSecret = randomGrantSecret();
    const grantHash = sha256Hex(grantSecret);
    const grantJti = crypto.randomUUID();
    const ttl = pamLaunchGrantTtlSeconds();

    const sessionInsert = await query(
        `INSERT INTO pam_sessions (
            id, tenant_id, user_id, username, connection_id, protocol, core_id, core_url,
            status, source_ip, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
        RETURNING id`,
        [
            pamSessionId,
            tenantId,
            userId,
            pamUsername,
            connId,
            proto,
            core?.id || null,
            coreUrl,
            PAM_SESSION_STATES.LAUNCH_GRANT_ISSUED,
            sourceIp,
        ],
        { isWrite: true },
    );

    if (!sessionInsert.rows?.length) {
        return { status: 500, success: false, message: 'Failed to create PAM session' };
    }

    await query(
        `INSERT INTO pam_launch_grants (
            id, pam_session_id, grant_hash, tenant_id, username, connection_id, protocol,
            core_id, core_url, expires_at, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW() + ($10::text || ' seconds')::interval, NOW())`,
        [
            grantJti,
            pamSessionId,
            grantHash,
            tenantId,
            pamUsername,
            connId,
            proto,
            core?.id || null,
            coreUrl,
            String(ttl),
        ],
        { isWrite: true },
    );

    const clientPath = process.env.PAM_LAUNCH_CLIENT_PATH || '/tbPAM/pam-launch.html';

    return {
        status: 200,
        success: true,
        data: {
            pamSessionId,
            launchGrant: grantSecret,
            grantExpiresInSeconds: ttl,
            coreUrl,
            coreId: core?.id || null,
            connectionId: connId,
            protocol: proto,
            connectionName: meta.connection_name,
            clientLaunchUrl: `${coreUrl.replace(/\/$/, '')}${clientPath}`,
            tunnelPath: '/tbPAM/pam-tunnel',
        },
    };
};

/**
 * Atomically consume a launch grant (used by core gateway JDBC and integration tests).
 */
export const consumePamLaunchGrant = async ({
    grantSecret,
    connectionId,
    protocol = 'ssh',
}) => {
    if (!grantSecret) {
        return { ok: false, code: 'GRANT_REQUIRED' };
    }

    const grantHash = sha256Hex(grantSecret);
    const connId = Number.parseInt(String(connectionId), 10);
    if (!Number.isFinite(connId)) {
        return { ok: false, code: 'INVALID_CONNECTION' };
    }

    const proto = String(protocol || '').trim().toLowerCase();

    const result = await query(
        `UPDATE pam_launch_grants g
         SET consumed_at = NOW()
         FROM pam_sessions s
         WHERE g.grant_hash = $1
           AND g.consumed_at IS NULL
           AND g.expires_at > NOW()
           AND g.connection_id = $2
           AND g.protocol = $3
           AND s.id = g.pam_session_id
           AND s.connection_id = g.connection_id
         RETURNING g.pam_session_id, g.tenant_id, g.username, g.core_url, g.core_id, s.status`,
        [grantHash, connId, proto],
        { isWrite: true },
    );

    if (!result.rows?.length) {
        return { ok: false, code: 'GRANT_INVALID_OR_EXPIRED' };
    }

    const row = result.rows[0];
    await markPamSessionState(row.pam_session_id, PAM_SESSION_STATES.CONNECTING);

    return {
        ok: true,
        pamSessionId: row.pam_session_id,
        tenantId: row.tenant_id,
        username: row.username,
        coreUrl: row.core_url,
        coreId: row.core_id,
    };
};

export const pamSessionConstants = { PAM_SESSION_STATES };