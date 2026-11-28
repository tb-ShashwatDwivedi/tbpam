import axios from 'axios';
import https from 'https';
import { query } from '../config/db.js';
import { TBPAM_BASE_URL } from '../constants/backend_api.js';
import { getCoreLoginOrder, getDefaultCoreUrl } from '../config/coreUrls.js';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// ── Admin token cache (refreshed every 25 min) ────────────────────────────────
let _cachedToken = null;
let _tokenExpiry = 0;

export const getAdminToken = async () => {
   
    const username = process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin';
    const password = process.env.TBPAM_CORE_API_ADMIN_PASSWORD || 'Admin@123456';
    const body = new URLSearchParams({ username, password }).toString();

    const coreOrder = getCoreLoginOrder();
    let lastError = null;

    for (const core of coreOrder) {
        try {
            const response = await axios.post(
                `${core.url}/api/tokens`,
                body,
                {
                    httpsAgent,
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    validateStatus: () => true,
                }
            );

    


            const authToken = response.data?.authToken;
            if (authToken) {
                return authToken;
            }

            lastError = new Error(
                typeof response.data === 'string'
                    ? response.data
                    : response.data?.message || JSON.stringify(response.data)
            );
        } catch (error) {
            lastError = error;
        }
    }

    const fallbackBaseUrl = getDefaultCoreUrl() || TBPAM_BASE_URL;
    const detail = lastError?.message || 'Unknown error';
    throw new Error(
        `TBPAM admin login failed for "${username}" via configured cores (${coreOrder.map((core) => core.url).join(', ')}): ${detail}`
    );
};

// ── Resolve Guacamole connection_id from asset name ───────────────────────────
const resolveConnectionId = async (assetName) => {
    const result = await query(
        `SELECT connection_id FROM guacamole_connection WHERE connection_name = $1 LIMIT 1`,
        [assetName]
    );
    if (!result.rows.length) {
        throw new Error(`Asset "${assetName}" not found in guacamole_connection`);
    }
    return String(result.rows[0].connection_id);
};

// ── Call Guacamole PATCH permissions API (exported for asset-request revoke) ─
export const patchUserConnectionPermission = async (username, connectionId, op) => {
    const token = await getAdminToken();
    const url = `${TBPAM_BASE_URL}/api/session/data/postgresql/users/${encodeURIComponent(username)}/permissions`;
    const body = [{ op, path: `/connectionPermissions/${connectionId}`, value: 'READ' }];

    const response = await axios.patch(url, body, {
        httpsAgent,
        headers: {
            'Content-Type': 'application/json',
            'Guacamole-Token': token,
        },
        validateStatus: () => true,
    });

    if (response.status !== 200 && response.status !== 204) {
        const errMsg =
            typeof response.data === 'string'
                ? response.data
                : response.data?.message || JSON.stringify(response.data);
        throw new Error(`Guacamole permission ${op} failed (${response.status}): ${errMsg}`);
    }

    return response;
};

// ── Grant access and update schedule record ───────────────────────────────────
const grantAccess = async (scheduleId, username, connectionId) => {
    try {
        await patchUserConnectionPermission(username, connectionId, 'add');
        await query(
            `UPDATE itsm_permission_schedules
             SET status = 'granted', grant_executed = TRUE, updated_at = NOW()
             WHERE id = $1`,
            [scheduleId],
            { isWrite: true }
        );
        console.log(`[ITSM] Access GRANTED — schedule=${scheduleId} user=${username} conn=${connectionId}`);
    } catch (err) {
        // Invalidate cached token so next attempt re-auths
        _cachedToken = null;
        await query(
            `UPDATE itsm_permission_schedules
             SET status = 'failed', error_message = $1, updated_at = NOW()
             WHERE id = $2`,
            [err.message, scheduleId],
            { isWrite: true }
        ).catch(() => {});
        console.error(`[ITSM] Grant FAILED — schedule=${scheduleId}`, err.message);
    }
};

// ── Revoke access and update schedule record ──────────────────────────────────
const revokeAccess = async (scheduleId, username, connectionId) => {
    try {
        await patchUserConnectionPermission(username, connectionId, 'remove');
        await query(
            `UPDATE itsm_permission_schedules
             SET status = 'revoked', revoke_executed = TRUE, updated_at = NOW()
             WHERE id = $1`,
            [scheduleId],
            { isWrite: true }
        );
        console.log(`[ITSM] Access REVOKED — schedule=${scheduleId} user=${username} conn=${connectionId}`);
    } catch (err) {
        _cachedToken = null;
        await query(
            `UPDATE itsm_permission_schedules
             SET status = 'failed', error_message = $1, updated_at = NOW()
             WHERE id = $2`,
            [err.message, scheduleId],
            { isWrite: true }
        ).catch(() => {});
        console.error(`[ITSM] Revoke FAILED — schedule=${scheduleId}`, err.message);
    }
};

// ── Scheduler tick — runs every 30 seconds ────────────────────────────────────
const runSchedulerTick = async () => {
    try {
        const now = new Date();

        // Grants that are due and not yet executed
        const toGrant = await query(
            `SELECT id, username, connection_id
             FROM itsm_permission_schedules
             WHERE grant_executed = FALSE
               AND status NOT IN ('cancelled', 'failed')
               AND grant_at <= $1`,
            [now]
        );
        for (const row of toGrant.rows) {
            await grantAccess(row.id, row.username, row.connection_id);
        }

        // Revocations that are due (already granted, not yet revoked)
        const toRevoke = await query(
            `SELECT id, username, connection_id
             FROM itsm_permission_schedules
             WHERE grant_executed = TRUE
               AND revoke_executed = FALSE
               AND status NOT IN ('cancelled', 'failed')
               AND revoke_at <= $1`,
            [now]
        );
        for (const row of toRevoke.rows) {
            await revokeAccess(row.id, row.username, row.connection_id);
        }
    } catch (err) {
        console.error('[ITSM] Scheduler tick error:', err.message);
    }
};

// ── Start background scheduler (call once on server boot) ─────────────────────
export const startItsmScheduler = () => {
    console.log('[ITSM] Permission scheduler started — polling every 30 seconds');
    runSchedulerTick();
    setInterval(runSchedulerTick, 30_000);
};

// ── Service methods ───────────────────────────────────────────────────────────
export const itsmService = {};

itsmService.createTicket = async ({ username, asset_name, asset_ip, start_time, end_time }) => {
    if (!username || !asset_name || !asset_ip || !start_time || !end_time) {
        return { status: 400, success: false, message: 'username, asset_name, asset_ip, start_time and end_time are required' };
    }

    const start = new Date(start_time);
    const end = new Date(end_time);

    if (isNaN(start) || isNaN(end)) {
        return { status: 400, success: false, message: 'Invalid start_time or end_time' };
    }
    if (end <= start) {
        return { status: 400, success: false, message: 'end_time must be after start_time' };
    }

    // Resolve Guacamole connection_id by asset name
    let connectionId;
    try {
        connectionId = await resolveConnectionId(asset_name);
    } catch (err) {
        return { status: 404, success: false, message: err.message };
    }

    // Insert ticket
    const ticketRes = await query(
        `INSERT INTO itsm_ticket_details (username, asset_name, asset_ip, start_time, end_time)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [username, asset_name, asset_ip, start, end],
        { isWrite: true }
    );
    const ticket = ticketRes.rows[0];

    // Insert permission schedule
    await query(
        `INSERT INTO itsm_permission_schedules
           (ticket_id, username, connection_id, asset_name, grant_at, revoke_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [ticket.id, username, connectionId, asset_name, start, end],
        { isWrite: true }
    );

    console.log(`[ITSM] Ticket #${ticket.id} created — user=${username} asset=${asset_name} conn=${connectionId} grant=${start.toISOString()} revoke=${end.toISOString()}`);

    return { status: 201, success: true, data: ticket };
};

itsmService.getTickets = async ({ page = 0, limit = 10 }) => {
    const offset = page * limit;
    const data = await query(
        `SELECT t.*,
                s.status          AS permission_status,
                s.connection_id,
                s.grant_at,
                s.revoke_at,
                s.grant_executed,
                s.revoke_executed,
                s.error_message
         FROM itsm_ticket_details t
         LEFT JOIN itsm_permission_schedules s ON s.ticket_id = t.id
         ORDER BY t.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
    );
    const countRes = await query(`SELECT COUNT(*) FROM itsm_ticket_details`);

    return {
        status: 200,
        success: true,
        data: data.rows,
        pagination: {
            total: parseInt(countRes.rows[0].count),
            page,
            limit,
        },
    };
};

itsmService.getTicket = async (id) => {
    const result = await query(
        `SELECT t.*,
                s.status          AS permission_status,
                s.connection_id,
                s.grant_at,
                s.revoke_at,
                s.grant_executed,
                s.revoke_executed,
                s.error_message
         FROM itsm_ticket_details t
         LEFT JOIN itsm_permission_schedules s ON s.ticket_id = t.id
         WHERE t.id = $1`,
        [id]
    );
    if (!result.rows.length) {
        return { status: 404, success: false, message: 'Ticket not found' };
    }
    return { status: 200, success: true, data: result.rows[0] };
};

itsmService.cancelTicket = async (id) => {
    const schedules = await query(
        `SELECT * FROM itsm_permission_schedules
         WHERE ticket_id = $1 AND status NOT IN ('cancelled', 'revoked')`,
        [id]
    );

    for (const row of schedules.rows) {
        if (row.grant_executed && !row.revoke_executed) {
            await revokeAccess(row.id, row.username, row.connection_id);
        }
        await query(
            `UPDATE itsm_permission_schedules
             SET status = 'cancelled', updated_at = NOW()
             WHERE id = $1`,
            [row.id],
            { isWrite: true }
        );
    }

    return { status: 200, success: true, message: 'Ticket cancelled and access revoked if it was active' };
};
