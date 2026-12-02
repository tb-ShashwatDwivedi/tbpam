import { query } from '../config/db.js';
import { getSystemAccessFlags } from '../helpers/guacamoleSystemPermission.js';
import { listConnectionAssets } from './connectionAssetsService.js';
import { listReadableConnectionIds, userCanReadConnection } from './connectionAccessService.js';
import {
    getTodayCalendarDateKey,
    normalizeAccessDateRange,
    sqlAccessToday,
    toCalendarDateKey,
    toCalendarDateString,
} from '../helpers/assetRequestDateUtils.js';
import { service } from './service.js';

const VALID_PRIORITIES = ['low', 'medium', 'high'];
const VALID_STATUSES = ['hold', 'pending', 'approved', 'rejected'];
const USER_DELETABLE_STATUSES = ['pending', 'hold', 'rejected'];
const ASSET_REQUEST_TYPE = 'Asset';

/**
 * Hand the access window to the UI as plain calendar days ("YYYY-MM-DD").
 *
 * The DB columns are DATE; serialising them as instants made the browser
 * re-read the day in its own timezone and shift it.
 */
const withCalendarAccessDates = (row) => {
    if (!row) return row;
    return {
        ...row,
        start_date: toCalendarDateString(row.start_date),
        end_date: toCalendarDateString(row.end_date),
    };
};

const withEffectiveAssetRequestStatus = (row) => {
    const dated = withCalendarAccessDates(row);
    if (!dated || dated.status !== 'approved') {
        return { ...dated, effective_status: dated?.status ?? null };
    }
    const endKey = toCalendarDateKey(dated.end_date);
    const todayKey = getTodayCalendarDateKey();
    if (endKey && todayKey && endKey < todayKey) {
        return { ...dated, effective_status: 'expired' };
    }
    // Approved, still inside the window, but the asset permission was removed
    // from the user afterwards — the grant no longer matches the request.
    if (dated.permission_revoked === true) {
        return { ...dated, effective_status: 'revoked' };
    }
    return { ...dated, effective_status: 'approved' };
};

/**
 * Flag approved requests whose asset permission is no longer granted to the user.
 *
 * An administrator can revoke an asset permission directly, which leaves the
 * request approved while the user has no access at all. Those rows are marked
 * `permission_revoked` so the UI can show them apart from a live approval and
 * the user can request the asset again.
 *
 * The readable connections are fetched once per user on the page — never once
 * per request.
 */
const markRevokedApprovals = async (rows) => {
    const list = (rows || []).filter(Boolean);
    if (!list.length) return list;

    const assetIdsByUser = new Map();
    list.forEach((row) => {
        if (row.status !== 'approved') return;
        const username = String(row.username || '').trim();
        const assetId = String(row.asset_id ?? '').trim();
        if (!username || !assetId) return;
        if (!assetIdsByUser.has(username)) assetIdsByUser.set(username, new Set());
        assetIdsByUser.get(username).add(assetId);
    });

    if (!assetIdsByUser.size) return list;

    const readableByUser = new Map();
    for (const username of assetIdsByUser.keys()) {
        // An administrator reaches every asset. A missing explicit grant is not
        // a revoked permission for them.
        const flags = await getSystemAccessFlags(username);
        if (flags?.isAdmin || flags?.bypass) continue;

        const readableIds = await listReadableConnectionIds(username);
        readableByUser.set(username, new Set((readableIds || []).map((id) => String(id))));
    }

    return list.map((row) => {
        if (row.status !== 'approved') return row;
        const username = String(row.username || '').trim();
        const readable = readableByUser.get(username);
        if (!readable) return row;
        if (readable.has(String(row.asset_id ?? '').trim())) return row;
        return { ...row, permission_revoked: true };
    });
};

/** User-facing errors: never show "Guacamole" / "guacadmin" in API responses. */
const formatTbpamMessage = (text) => {
    if (text == null || text === '') return text;
    return String(text)
        .replace(/guacamole/gi, 'TBPAM')
        .replace(/guacadmin/gi, 'tbpam');
};

const buildListQuery = ({ username, status, priority, search, page, limit }) => {
    const conditions = [`ar.type = $1`];
    const values = [ASSET_REQUEST_TYPE];

    if (username) {
        conditions.push(`ar.username = $${values.length + 1}`);
        values.push(username);
    }
    if (status) {
        conditions.push(`ar.status = $${values.length + 1}`);
        values.push(status);
    }
    if (priority) {
        conditions.push(`ar.priority = $${values.length + 1}`);
        values.push(priority);
    }
    if (search) {
        const idx = values.length + 1;
        conditions.push(`(
            ar.asset_name ILIKE $${idx}
            OR ar.asset_id::text ILIKE $${idx}
            OR ar.username ILIKE $${idx}
            OR ar.description ILIKE $${idx}
            OR ar.status ILIKE $${idx}
            OR ar.priority ILIKE $${idx}
            OR COALESCE(ar.command, '') ILIKE $${idx}
            OR COALESCE(ar.comment, '') ILIKE $${idx}
        )`);
        values.push(`%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = page * limit;

    return {
        whereClause,
        values,
        limit,
        offset,
    };
};

const insertWorkflowLog = async ({
    requestId,
    previousStatus,
    newStatus,
    action,
    actedByUsername,
    actedByRole,
    comments,
}) => {
    await query(
        `INSERT INTO asset_request_workflow_logs
           (request_id, previous_status, new_status, action, acted_by_username, acted_by_role, comments)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [requestId, previousStatus ?? null, newStatus, action, actedByUsername, actedByRole ?? null, comments ?? null],
        { isWrite: true }
    );
};

const validateRequiredFields = (data) => {
    const { asset_id, asset_name, description, start_date, end_date, priority, status } = data;
    if (!asset_id || !asset_name || !description || !start_date || !end_date || !priority || !status) {
        return 'asset_id, asset_name, description, start_date, end_date, priority and status are required';
    }
    if (!VALID_PRIORITIES.includes(priority)) {
        return 'priority must be one of: low, medium, high';
    }
    if (!VALID_STATUSES.includes(status)) {
        return 'status must be one of: hold, pending, approved, rejected';
    }
    const normalized = normalizeAccessDateRange(start_date, end_date);
    if (normalized.error) {
        return normalized.error;
    }
    return null;
};

const resolveStoredAccessDates = (start_date, end_date) => {
    const normalized = normalizeAccessDateRange(start_date, end_date);
    if (normalized.error) {
        return normalized;
    }
    return { start: normalized.start, end: normalized.end };
};

export const assetRequestService = {};

assetRequestService.createRequest = async (body, currentUser = {}) => {
    const {
        asset_id,
        asset_name,
        description,
        username,
        role,
        command,
        start_date,
        end_date,
        priority,
        status,
        comment,
    } = body;

    const resolvedStatus = status ?? 'pending';

    const validationError = validateRequiredFields({
        asset_id,
        asset_name,
        description,
        start_date,
        end_date,
        priority,
        status: resolvedStatus,
    });
    if (validationError) {
        return { status: 400, success: false, message: validationError };
    }

    if (body.type === 'Command') {
        return {
            status: 400,
            success: false,
            message: 'Command requests must be created via POST /command-requests',
        };
    }

    const storedDates = resolveStoredAccessDates(start_date, end_date);
    if (storedDates.error) {
        return { status: 400, success: false, message: storedDates.error };
    }

    const requestUsername = username || currentUser.username || null;
    const requestRole = role || currentUser.role || null;
    if (!requestUsername) {
        return { status: 400, success: false, message: 'username is required' };
    }

    const assetId = String(asset_id).trim();

    const pendingRequest = await query(
        `SELECT id, status
         FROM asset_requests
         WHERE asset_id = $1
           AND username = $2
           AND type = $3
           AND status IN ('pending', 'hold')
         LIMIT 1`,
        [assetId, requestUsername, ASSET_REQUEST_TYPE]
    );

    if (pendingRequest.rows.length > 0) {
        return {
            status: 409,
            success: false,
            message: 'You already have a pending access request for this asset.',
        };
    }

    const accessCheck = await assetRequestService.checkAssetAccess({
        username: requestUsername,
        asset_id: assetId,
    });

    if (accessCheck.success && accessCheck.data?.allowed) {
        return {
            status: 409,
            success: false,
            message: 'You already have access to this asset and cannot submit another request.',
        };
    }

    const actedByUsername = currentUser.username || requestUsername || 'unknown';
    const actedByRole = currentUser.role || requestRole || null;

    const result = await query(
        `INSERT INTO asset_requests
           (asset_id, asset_name, description, username, role, type, command, start_date, end_date, priority, status, comment)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
            String(asset_id),
            asset_name,
            description,
            requestUsername,
            requestRole,
            ASSET_REQUEST_TYPE,
            command ?? null,
            storedDates.start,
            storedDates.end,
            priority,
            resolvedStatus,
            comment != null && comment !== '' ? String(comment) : null,
        ],
        { isWrite: true }
    );

    const request = result.rows[0];
    await insertWorkflowLog({
        requestId: request.id,
        previousStatus: null,
        newStatus: resolvedStatus,
        action: 'created',
        actedByUsername,
        actedByRole,
        comments: 'Request created',
    });

    return { status: 201, success: true, message: 'Asset request created successfully', data: withCalendarAccessDates(request) };
};

assetRequestService.getRequests = async ({ username, status, priority, search = '', page = 0, limit = 10 }) => {
    const { whereClause, values, limit: lim, offset } = buildListQuery({
        username,
        status,
        priority,
        search,
        page,
        limit,
    });

    const dataQuery = `
        SELECT ar.*
        FROM asset_requests ar
        ${whereClause}
        ORDER BY ar.created_at DESC
        LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    const dataValues = [...values, lim, offset];
    const dataRes = await query(dataQuery, dataValues);

    const countQuery = `SELECT COUNT(*) FROM asset_requests ar ${whereClause}`;
    const countRes = await query(countQuery, values);
    const totalRecords = parseInt(countRes.rows[0].count, 10);
    const totalPages = Math.ceil(totalRecords / lim) || 0;

    const rows = await markRevokedApprovals(dataRes.rows);

    return {
        status: 200,
        success: true,
        message: 'Asset requests fetched successfully',
        data: rows.map(withEffectiveAssetRequestStatus),
        pagination: {
            totalRecords,
            totalPages,
            currentPage: page,
            limit: lim,
            hasNextPage: page + 1 < totalPages,
            hasPreviousPage: page > 0,
        },
    };
};

assetRequestService.getRequestStats = async () => {
    const statsRes = await query(
        `SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
            COUNT(*) FILTER (WHERE status = 'approved')::int AS approved,
            COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected,
            COUNT(*) FILTER (WHERE status = 'hold')::int AS hold
         FROM asset_requests
         WHERE type = $1`,
        [ASSET_REQUEST_TYPE]
    );

    const row = statsRes.rows[0] || {
        total: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        hold: 0,
    };

    return {
        status: 200,
        success: true,
        message: 'Asset request counts fetched successfully',
        data: {
            total: row.total,
            pending: row.pending,
            approved: row.approved,
            rejected: row.rejected,
            hold: row.hold,
        },
    };
};

const parseRequestId = (id) => {
    const s = String(id).trim();
    if (!/^\d+$/.test(s)) return null;
    return parseInt(s, 10);
};

assetRequestService.getRequestById = async (id) => {
    const requestId = parseRequestId(id);
    if (requestId == null) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }
    const result = await query(
        `SELECT * FROM asset_requests WHERE id = $1 AND type = $2`,
        [requestId, ASSET_REQUEST_TYPE],
    );
    if (!result.rows.length) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }
    const [row] = await markRevokedApprovals(result.rows);
    return { status: 200, success: true, data: withEffectiveAssetRequestStatus(row) };
};

assetRequestService.updateRequest = async (id, body, currentUser = {}, token) => {
    const requestId = parseRequestId(id);
    if (requestId == null) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }
    const existing = await query(
        `SELECT * FROM asset_requests WHERE id = $1 AND type = $2`,
        [requestId, ASSET_REQUEST_TYPE],
    );
    if (!existing.rows.length) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }

    const current = existing.rows[0];
    const {
        asset_id = current.asset_id,
        asset_name = current.asset_name,
        description = current.description,
        username = current.username,
        role = current.role,
        command = current.command,
        start_date = current.start_date,
        end_date = current.end_date,
        priority = current.priority,
        comments,
    } = body;

    if (body.type === 'Command') {
        return {
            status: 400,
            success: false,
            message: 'Command requests must be updated via PUT /edit/command-requests/:id',
        };
    }

    const commentValue =
        body.comment !== undefined
            ? body.comment === null || body.comment === ''
                ? null
                : String(body.comment)
            : current.comment ?? null;

    const storedDates = resolveStoredAccessDates(start_date, end_date);
    if (storedDates.error) {
        return { status: 400, success: false, message: storedDates.error };
    }

    const currentStartKey = toCalendarDateKey(current.start_date);
    const currentEndKey = toCalendarDateKey(current.end_date);
    const datesChanged =
        storedDates.start !== currentStartKey || storedDates.end !== currentEndKey;
    const resolvedStatus = datesChanged ? 'pending' : current.status;

    const validationError = validateRequiredFields({
        asset_id,
        asset_name,
        description,
        start_date,
        end_date,
        priority,
        status: resolvedStatus,
    });
    if (validationError) {
        return { status: 400, success: false, message: validationError };
    }

    let grantExecuted = current.grant_executed === true;
    let revokeExecuted = current.revoke_executed === true;

    // Was approved with Guacamole READ; new dates require re-approval — revoke access immediately
    if (datesChanged && resolvedStatus === 'pending' && grantExecuted) {
        const revokeResult = await revokeConnectionPermissionForRequest({
            username: current.username,
            assetId: current.asset_id,
            token,
        });
        if (!revokeResult.ok) {
            return {
                status: revokeResult.status || 500,
                success: false,
                message:
                    revokeResult.message || 'Failed to remove TBPAM connection permission',
            };
        }
        grantExecuted = false;
        revokeExecuted = true;
    }

    const result = await query(
        `UPDATE asset_requests
         SET asset_id = $1,
             asset_name = $2,
             description = $3,
             username = $4,
             role = $5,
             type = $6,
             command = $7,
             start_date = $8,
             end_date = $9,
             priority = $10,
             status = $11,
             comment = $12,
             grant_executed = $13,
             revoke_executed = $14,
             updated_at = NOW()
         WHERE id = $15 AND type = $16
         RETURNING *`,
        [
            String(asset_id),
            asset_name,
            description,
            username,
            role,
            ASSET_REQUEST_TYPE,
            command ?? null,
            storedDates.start,
            storedDates.end,
            priority,
            resolvedStatus,
            commentValue,
            grantExecuted,
            revokeExecuted,
            requestId,
            ASSET_REQUEST_TYPE,
        ],
        { isWrite: true }
    );

    if (!result.rows.length) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }

    const updated = result.rows[0];
    const actedByUsername = currentUser.username || 'unknown';
    const actedByRole = currentUser.role || null;

    const logNote =
        comments ??
        (datesChanged
            ? `Access dates changed; status reset to pending and Guacamole access revoked (${currentStartKey}–${currentEndKey} → ${storedDates.start}–${storedDates.end})`
            : body.comment !== undefined && commentValue
              ? String(commentValue)
              : 'Request details updated');

    if (resolvedStatus !== current.status) {
        await insertWorkflowLog({
            requestId,
            previousStatus: current.status,
            newStatus: resolvedStatus,
            action: 'status_change',
            actedByUsername,
            actedByRole,
            comments: logNote,
        });
    } else {
        await insertWorkflowLog({
            requestId,
            previousStatus: current.status,
            newStatus: resolvedStatus,
            action: 'updated',
            actedByUsername,
            actedByRole,
            comments: logNote,
        });
    }

    return { status: 200, success: true, message: 'Asset request updated successfully', data: withCalendarAccessDates(updated) };
};

assetRequestService.deleteRequest = async (id, currentUser = {}, token) => {
    const requestId = parseRequestId(id);
    if (requestId == null) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }

    const existing = await query(
        `SELECT * FROM asset_requests WHERE id = $1 AND type = $2`,
        [requestId, ASSET_REQUEST_TYPE],
    );
    if (!existing.rows.length) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }

    const row = existing.rows[0];
    const actor = currentUser.username || 'unknown';
    const systemFlags = await getSystemAccessFlags(actor);
    const isAdmin = systemFlags.isAdmin === true;

    if (!isAdmin) {
        if (row.username !== actor) {
            return {
                status: 403,
                success: false,
                message: 'You can only delete your own requests',
            };
        }

        if (!USER_DELETABLE_STATUSES.includes(row.status)) {
            return {
                status: 403,
                success: false,
                message: 'You can only delete requests that are pending, on hold, or rejected',
            };
        }
    } else if (row.status === 'approved' || row.grant_executed === true) {
        const removeResult = await revokeConnectionPermissionForRequest({
            username: row.username,
            assetId: row.asset_id,
            token,
        });
        if (!removeResult.ok) {
            return {
                status: removeResult.status || 500,
                success: false,
                message:
                    removeResult.message ||
                    'Failed to remove TBPAM connection permission before delete',
            };
        }
    }

    await query(
        `DELETE FROM asset_requests WHERE id = $1 AND type = $2`,
        [requestId, ASSET_REQUEST_TYPE],
        { isWrite: true },
    );

    return {
        status: 200,
        success: true,
        message: isAdmin
            ? 'Asset request deleted successfully'
            : 'Asset request cancelled successfully',
    };
};

const STATUS_ACTION_MAP = {
    approved: 'approved',
    rejected: 'rejected',
    hold: 'hold',
    pending: 'pending',
};

/** Identical to PATCH /users/permission/:username (service.assignConnectionToUser). */
const buildConnectionPermissionPayload = (op, assetId) => [
    {
        op,
        path: `/connectionPermissions/${String(assetId).trim()}`,
        value: 'READ',
    },
];

/**
 * Grant/revoke — same as PATCH /users/permission/:username.
 * Uses the logged-in admin session token only (tbpam_token / access_token).
 */
const patchUserConnectionPermissionPam = async ({ username, assetId, op, token }) => {
    const safeUsername = String(username || '').trim();
    const connectionId = String(assetId ?? '').trim();
    if (!safeUsername || !connectionId) {
        return { ok: false, status: 400, message: 'Missing username or asset_id' };
    }

    if (!token) {
        return {
            ok: false,
            status: 401,
            message:
                'Missing admin session token. Send tbpam_token or access_token from an admin login.',
        };
    }

    const payload = buildConnectionPermissionPayload(op, connectionId);
    const res = await service.assignConnectionToUser(safeUsername, payload, token);

    if (res?.status !== 200 && res?.status !== 204) {
        const raw =
            typeof res?.message === 'string'
                ? res.message
                : res?.message?.message || `TBPAM permission ${op} failed`;
        return {
            ok: false,
            status: res?.status || 500,
            message: formatTbpamMessage(raw),
        };
    }

    return { ok: true, status: res.status };
};

const grantConnectionPermissionForApproval = async ({ username, assetId, token }) =>
    patchUserConnectionPermissionPam({ username, assetId, op: 'add', token });

const revokeConnectionPermissionForRequest = async ({ username, assetId, token }) =>
    patchUserConnectionPermissionPam({ username, assetId, op: 'remove', token });

assetRequestService.changeRequestStatus = async (id, newStatus, currentUser = {}, payload = {}, token) => {
    const { comment, comments } = payload;
    const hasCommentKey = Object.prototype.hasOwnProperty.call(payload, 'comment');
    const rowComment = hasCommentKey
        ? comment == null || comment === ''
            ? null
            : String(comment)
        : undefined;

    if (!VALID_STATUSES.includes(newStatus)) {
        return {
            status: 400,
            success: false,
            message: 'status must be one of: hold, pending, approved, rejected',
        };
    }

    const requestId = parseRequestId(id);
    if (requestId == null) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }

    const existing = await query(
        `SELECT * FROM asset_requests WHERE id = $1 AND type = $2`,
        [requestId, ASSET_REQUEST_TYPE],
    );
    if (!existing.rows.length) {
        return { status: 404, success: false, message: 'Asset request not found' };
    }

    const current = existing.rows[0];
    if (current.status === newStatus) {
        return {
            status: 200,
            success: true,
            message: `Request is already ${newStatus}`,
            data: withCalendarAccessDates(current),
        };
    }

    let grantExecuted = current.grant_executed === true;
    let revokeExecuted = current.revoke_executed === true;

    if (newStatus === 'approved') {
        const grantResult = await grantConnectionPermissionForApproval({
            username: current.username,
            assetId: current.asset_id,
            token,
        });
        if (!grantResult.ok) {
            return {
                status: grantResult.status || 500,
                success: false,
                message: grantResult.message,
            };
        }
        grantExecuted = true;
        revokeExecuted = false;
    } else if (current.status === 'approved' && grantExecuted) {
        const revokeResult = await revokeConnectionPermissionForRequest({
            username: current.username,
            assetId: current.asset_id,
            token,
        });
        if (!revokeResult.ok) {
            return {
                status: revokeResult.status || 500,
                success: false,
                message:
                    revokeResult.message || 'Failed to remove TBPAM connection permission',
            };
        }
        grantExecuted = false;
        revokeExecuted = true;
    }

    const result = hasCommentKey
        ? await query(
              `UPDATE asset_requests
               SET status = $1,
                   comment = $2,
                   grant_executed = $3,
                   revoke_executed = $4,
                   updated_at = NOW()
               WHERE id = $5 AND type = $6
               RETURNING *`,
              [newStatus, rowComment, grantExecuted, revokeExecuted, requestId, ASSET_REQUEST_TYPE],
              { isWrite: true }
          )
        : await query(
              `UPDATE asset_requests
               SET status = $1,
                   grant_executed = $2,
                   revoke_executed = $3,
                   updated_at = NOW()
               WHERE id = $4 AND type = $5
               RETURNING *`,
              [newStatus, grantExecuted, revokeExecuted, requestId, ASSET_REQUEST_TYPE],
              { isWrite: true }
          );

    const actedByUsername = currentUser.username || 'unknown';
    const actedByRole = currentUser.role || null;
    const action = STATUS_ACTION_MAP[newStatus] || 'status_change';
    const defaultComment = `Status changed from ${current.status} to ${newStatus}`;
    const logText =
        (comment != null && String(comment).trim() !== '' && String(comment)) ||
        (comments != null && String(comments).trim() !== '' && String(comments)) ||
        defaultComment;

    await insertWorkflowLog({
        requestId,
        previousStatus: current.status,
        newStatus,
        action,
        actedByUsername,
        actedByRole,
        comments: logText,
    });

    return {
        status: 200,
        success: true,
        message: `Request ${newStatus} successfully`,
        data: withCalendarAccessDates(result.rows[0]),
    };
};

assetRequestService.getWorkflowLogs = async ({
    request_id,
    asset_id,
    status,
    search = '',
    page = 0,
    limit = 10,
}) => {
    const conditions = [`ar.type = $1`];
    const values = [ASSET_REQUEST_TYPE];

    if (request_id) {
        conditions.push(`l.request_id = $${values.length + 1}`);
        values.push(request_id);
    }
    if (asset_id) {
        conditions.push(`ar.asset_id = $${values.length + 1}`);
        values.push(String(asset_id));
    }
    if (status) {
        conditions.push(`l.new_status = $${values.length + 1}`);
        values.push(status);
    }
    if (search) {
        const idx = values.length + 1;
        conditions.push(`(
            ar.asset_name ILIKE $${idx}
            OR ar.asset_id::text ILIKE $${idx}
            OR l.acted_by_username ILIKE $${idx}
            OR l.action ILIKE $${idx}
            OR l.new_status ILIKE $${idx}
            OR COALESCE(l.comments, '') ILIKE $${idx}
        )`);
        values.push(`%${search}%`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = page * limit;

    const dataRes = await query(
        `SELECT l.*,
                ar.asset_id,
                ar.asset_name,
                ar.type AS request_type,
                ar.username AS request_username
         FROM asset_request_workflow_logs l
         INNER JOIN asset_requests ar ON ar.id = l.request_id
         ${whereClause}
         ORDER BY l.created_at DESC
         LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
    );

    const countRes = await query(
        `SELECT COUNT(*)
         FROM asset_request_workflow_logs l
         INNER JOIN asset_requests ar ON ar.id = l.request_id
         ${whereClause}`,
        values
    );

    const totalRecords = parseInt(countRes.rows[0].count, 10);
    const totalPages = Math.ceil(totalRecords / limit) || 0;

    return {
        status: 200,
        success: true,
        message: 'Workflow logs fetched successfully',
        data: dataRes.rows,
        pagination: {
            totalRecords,
            totalPages,
            currentPage: page,
            limit,
            hasNextPage: page + 1 < totalPages,
            hasPreviousPage: page > 0,
        },
    };
};

assetRequestService.listAvailableAssets = (params) => listConnectionAssets(params);

assetRequestService.checkAssetAccess = async ({ username, asset_id }) => {
    if (!username || username === 'unknown') {
        return {
            status: 400,
            success: false,
            message: 'username is required',
            data: { allowed: false, asset_id: asset_id ?? null, source: null },
        };
    }

    if (!asset_id) {
        return {
            status: 400,
            success: false,
            message: 'asset_id is required',
            data: { allowed: false, asset_id: null, source: null },
        };
    }

    const assetId = String(asset_id).trim();

    // 0) Guacamole ADMINISTER system permission — always allowed (cached lookup)
    const systemFlags = await getSystemAccessFlags(username);
    if (systemFlags.bypass) {
        return {
            status: 200,
            success: true,
            message: 'Access granted via Guacamole ADMINISTER system permission',
            data: {
                allowed: true,
                asset_id: assetId,
                source: 'system_admin',
                request_id: null,
                start_date: null,
                end_date: null,
            },
        };
    }

    // Active approved request: inclusive calendar days (DATE columns, Asia/Kolkata)
    const activeRequest = await query(
        `SELECT id, asset_id, asset_name, start_date, end_date, status
         FROM asset_requests
         WHERE asset_id = $1
           AND username = $2
           AND type = 'Asset'
           AND status = 'approved'
           AND ${sqlAccessToday} >= start_date
           AND ${sqlAccessToday} <= end_date
         ORDER BY created_at DESC
         LIMIT 1`,
        [assetId, username]
    );

    if (activeRequest.rows.length > 0) {
        const match = activeRequest.rows[0];

        // The request is approved and inside its window, but the asset
        // permission may have been revoked from the user afterwards. Without
        // the grant the user has no access at all, so this must not report
        // "allowed" — the user has to be able to request the asset again.
        const stillGranted = await userCanReadConnection(username, assetId);
        if (!stillGranted) {
            return {
                status: 200,
                success: true,
                message:
                    'Approved request, but the asset permission was removed from this user',
                data: {
                    allowed: false,
                    asset_id: assetId,
                    source: 'asset_request_permission_missing',
                    request_id: match.id,
                    permission_revoked: true,
                    start_date: toCalendarDateString(match.start_date),
                    end_date: toCalendarDateString(match.end_date),
                },
            };
        }

        return {
            status: 200,
            success: true,
            message: 'Access granted via approved asset request',
            data: {
                allowed: true,
                asset_id: assetId,
                source: 'asset_request',
                request_id: match.id,
                start_date: toCalendarDateString(match.start_date),
                end_date: toCalendarDateString(match.end_date),
            },
        };
    }

    // Expired approved request: deny even if Guacamole READ was granted on approval
    const expiredRequest = await query(
        `SELECT id, start_date, end_date
         FROM asset_requests
         WHERE asset_id = $1
           AND username = $2
           AND type = 'Asset'
           AND status = 'approved'
           AND ${sqlAccessToday} > end_date
         ORDER BY created_at DESC
         LIMIT 1`,
        [assetId, username]
    );

    if (expiredRequest.rows.length > 0) {
        const expired = expiredRequest.rows[0];
        return {
            status: 200,
            success: true,
            message: 'Approved access window has expired',
            data: {
                allowed: false,
                asset_id: assetId,
                source: null,
                request_id: expired.id,
                start_date: toCalendarDateString(expired.start_date),
                end_date: toCalendarDateString(expired.end_date),
            },
        };
    }

    // Pending / on-hold re-request (e.g. extended end date) — deny until admin approves again
    const awaitingApproval = await query(
        `SELECT id, status, start_date, end_date
         FROM asset_requests
         WHERE asset_id = $1
           AND username = $2
           AND type = 'Asset'
           AND status IN ('pending', 'hold')
         ORDER BY created_at DESC
         LIMIT 1`,
        [assetId, username]
    );

    if (awaitingApproval.rows.length > 0) {
        const pending = awaitingApproval.rows[0];
        return {
            status: 200,
            success: true,
            message: 'Asset request is pending approval; access is not active',
            data: {
                allowed: false,
                asset_id: assetId,
                source: null,
                request_id: pending.id,
                start_date: toCalendarDateString(pending.start_date),
                end_date: toCalendarDateString(pending.end_date),
                request_status: pending.status,
            },
        };
    }

    /* Native Guacamole assignment (not via asset-request workflow).
       Uses the same READ rule as the asset listing, so an asset can never be
       reported as accessible while it is missing from the user's asset list
       (leftover owner rows without READ used to trigger exactly that). */
    const canRead = await userCanReadConnection(username, assetId);

    if (canRead) {
        return {
            status: 200,
            success: true,
            message: 'Access granted via Guacamole connection permission',
            data: {
                allowed: true,
                asset_id: assetId,
                source: 'guacamole',
                request_id: null,
                start_date: null,
                end_date: null,
            },
        };
    }

    return {
        status: 200,
        success: true,
        message: 'No active approved asset request or Guacamole permission found for this asset',
        data: {
            allowed: false,
            asset_id: assetId,
            source: null,
            request_id: null,
            start_date: null,
            end_date: null,
        },
    };
};
