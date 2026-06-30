import { query } from '../config/db.js';
import { service } from './service.js';

const VALID_PRIORITIES = ['low', 'medium', 'high'];
const VALID_STATUSES = ['hold', 'pending', 'approved', 'rejected'];

/** Stored when command requests have no access window (Postgres DATE columns are NOT NULL). */
export const COMMAND_PLACEHOLDER_DATE = '1970-01-01';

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
    [
      requestId,
      previousStatus ?? null,
      newStatus,
      action,
      actedByUsername,
      actedByRole ?? null,
      comments ?? null,
    ],
    { isWrite: true },
  );
};

const validateCommandRequestFields = (data) => {
  const { asset_id, asset_name, description, command, priority, status } = data;

  if (!asset_id || !asset_name || !description || !command || !priority || !status) {
    return 'asset_id, asset_name, description, command, priority and status are required';
  }

  if (parseAssetId(asset_id) == null) {
    return 'asset_id must be a numeric Guacamole connection ID';
  }

  if (typeof command !== 'string' || !command.trim()) {
    return 'command must be a non-empty string';
  }

  if (!VALID_PRIORITIES.includes(priority)) {
    return 'priority must be one of: low, medium, high';
  }

  if (!VALID_STATUSES.includes(status)) {
    return 'status must be one of: hold, pending, approved, rejected';
  }

  return null;
};

const parseRequestId = (id) => {
  const s = String(id).trim();
  if (!/^\d+$/.test(s)) return null;
  return parseInt(s, 10);
};

/** Guacamole connection_id — used in ACL keys connection:ip:user:asset_id */
const parseAssetId = (assetId) => {
  const s = String(assetId ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  return s;
};

const STATUS_ACTION_MAP = {
  approved: 'approved',
  rejected: 'rejected',
  hold: 'hold',
  pending: 'pending',
};

const parseUnblockAudit = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const syncAclAfterRequestChange = async () => {
  await service.syncAclAfterCommandRequestChange();
};

/** One visible row per user + asset + command in list APIs. */
const COMMAND_REQUEST_LIST_SQL = `
  SELECT
    ar.*,
    CASE WHEN ar.status = 'approved' THEN approval.acted_by_username END AS approved_by,
    CASE WHEN ar.status = 'approved' THEN approval.acted_by_role END AS approved_by_role,
    CASE WHEN ar.status = 'approved' THEN approval.approved_at END AS approved_at
  FROM asset_requests ar
  LEFT JOIN LATERAL (
    SELECT
      l.acted_by_username,
      l.acted_by_role,
      l.created_at AS approved_at
    FROM asset_request_workflow_logs l
    WHERE l.request_id = ar.id
      AND l.new_status = 'approved'
    ORDER BY l.created_at DESC
    LIMIT 1
  ) approval ON TRUE
  WHERE ar.type = 'Command'
    AND (
      ar.status <> 'rejected'
      OR NOT EXISTS (
        SELECT 1 FROM asset_requests active
        WHERE active.type = 'Command'
          AND active.username = ar.username
          AND active.asset_id = ar.asset_id
          AND active.command = ar.command
          AND active.id <> ar.id
          AND active.status IN ('approved', 'pending', 'hold')
      )
    )
`;

const findCanonicalCommandRequest = async (username, assetId, command) => {
  const result = await query(
    `SELECT * FROM asset_requests
     WHERE type = 'Command'
       AND username = $1
       AND asset_id = $2
       AND command = $3
     ORDER BY
       CASE status
         WHEN 'approved' THEN 0
         WHEN 'pending' THEN 1
         WHEN 'hold' THEN 2
         ELSE 3
       END,
       id ASC
     LIMIT 1`,
    [username, assetId, command],
  );
  return result.rows[0] ?? null;
};

export const commandRequestService = {};

commandRequestService.createRequest = async (body, currentUser = {}) => {
  const {
    asset_id,
    asset_name,
    description,
    username,
    role,
    command,
    priority,
    status,
    comment,
  } = body;

  const resolvedStatus = status ?? 'pending';

  const validationError = validateCommandRequestFields({
    asset_id,
    asset_name,
    description,
    command,
    priority,
    status: resolvedStatus,
  });
  if (validationError) {
    return { status: 400, success: false, message: validationError };
  }

  const requestUsername = username || currentUser.username || null;
  const requestRole = role || currentUser.role || null;
  const actedByUsername = currentUser.username || requestUsername || 'unknown';
  const actedByRole = currentUser.role || requestRole || null;
  const commandValue = String(command).trim();
  const assetIdValue = parseAssetId(asset_id);

  const existing = await findCanonicalCommandRequest(
    requestUsername,
    assetIdValue,
    commandValue,
  );

  if (existing) {
    if (existing.status === 'approved') {
      return {
        status: 200,
        success: true,
        message: 'This command is already approved for this asset',
        data: existing,
      };
    }

    const commentValue = comment != null && comment !== '' ? String(comment) : null;
    const result = await query(
      `UPDATE asset_requests
       SET asset_name = $1,
           description = $2,
           priority = $3,
           status = 'pending',
           comment = $4,
           unblock_audit = NULL,
           updated_at = NOW()
       WHERE id = $5 AND type = 'Command'
       RETURNING *`,
      [asset_name, description, priority, commentValue, existing.id],
      { isWrite: true },
    );

    await service.consolidateCommandRequestsForTriple({
      username: requestUsername,
      assetId: assetIdValue,
      command: commandValue,
      keepRequestId: existing.id,
    });

    const request = result.rows[0];
    await insertWorkflowLog({
      requestId: request.id,
      previousStatus: existing.status,
      newStatus: 'pending',
      action: 'reopened',
      actedByUsername,
      actedByRole,
      comments: 'Command request re-opened for approval',
    });

    return {
      status: 200,
      success: true,
      message: 'Command request updated',
      data: request,
    };
  }

  const result = await query(
    `INSERT INTO asset_requests
       (asset_id, asset_name, description, username, role, type, command, start_date, end_date, priority, status, comment)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      assetIdValue,
      asset_name,
      description,
      requestUsername,
      requestRole,
      'Command',
      commandValue,
      COMMAND_PLACEHOLDER_DATE,
      COMMAND_PLACEHOLDER_DATE,
      priority,
      resolvedStatus,
      comment != null && comment !== '' ? String(comment) : null,
    ],
    { isWrite: true },
  );

  const request = result.rows[0];
  await service.consolidateCommandRequestsForTriple({
    username: requestUsername,
    assetId: assetIdValue,
    command: commandValue,
    keepRequestId: request.id,
  });

  await insertWorkflowLog({
    requestId: request.id,
    previousStatus: null,
    newStatus: resolvedStatus,
    action: 'created',
    actedByUsername,
    actedByRole,
    comments: 'Command request created',
  });

  return {
    status: 201,
    success: true,
    message: 'Command request created successfully',
    data: request,
  };
};

commandRequestService.editRequest = async (id, body, currentUser = {}) => {
  const requestId = parseRequestId(id);
  if (requestId == null) {
    return { status: 404, success: false, message: 'Command request not found' };
  }

  const existing = await query(
    `SELECT * FROM asset_requests WHERE id = $1 AND type = 'Command'`,
    [requestId],
  );
  if (!existing.rows.length) {
    return { status: 404, success: false, message: 'Command request not found' };
  }

  const current = existing.rows[0];
  const {
    asset_id = current.asset_id,
    asset_name = current.asset_name,
    description = current.description,
    command = current.command,
    priority = current.priority,
  } = body;

  const commentValue =
    body.comment !== undefined
      ? body.comment === null || body.comment === ''
        ? null
        : String(body.comment)
      : current.comment ?? null;

  const commandValue = String(command).trim();
  const materialChanged =
    String(asset_id) !== String(current.asset_id) ||
    asset_name !== current.asset_name ||
    description !== current.description ||
    commandValue !== String(current.command).trim() ||
    priority !== current.priority;

  const needsReapproval =
    materialChanged && ['approved', 'rejected', 'hold'].includes(current.status);
  const newStatus = needsReapproval ? 'pending' : current.status;

  const validationError = validateCommandRequestFields({
    asset_id,
    asset_name,
    description,
    command,
    priority,
    status: newStatus,
  });
  if (validationError) {
    return { status: 400, success: false, message: validationError };
  }

  const clearUnblockAudit = current.status === 'approved' && newStatus === 'pending';
  const needsAclSync = current.status === 'approved' && newStatus === 'pending';
  const assetIdValue = parseAssetId(asset_id);

  const result = await query(
    `UPDATE asset_requests
     SET asset_id = $1,
         asset_name = $2,
         description = $3,
         command = $4,
         priority = $5,
         status = $6,
         comment = $7,
         unblock_audit = $8,
         updated_at = NOW()
     WHERE id = $9 AND type = 'Command'
     RETURNING *`,
    [
      assetIdValue,
      asset_name,
      description,
      commandValue,
      priority,
      newStatus,
      commentValue,
      clearUnblockAudit ? null : current.unblock_audit ?? null,
      requestId,
    ],
    { isWrite: true },
  );

  const updated = result.rows[0];
  const logNote = needsReapproval
    ? 'Request details changed; status reset to pending for re-approval'
    : commentValue ?? 'Command request updated';

  await insertWorkflowLog({
    requestId,
    previousStatus: current.status,
    newStatus,
    action: current.status !== newStatus ? 'status_change' : 'updated',
    actedByUsername: currentUser.username || 'unknown',
    actedByRole: currentUser.role || null,
    comments: logNote,
  });

  if (needsAclSync) {
    try {
      await syncAclAfterRequestChange();
    } catch (error) {
      console.error('[CommandRequest] editRequest ACL sync error:', error.message);
      return {
        status: 500,
        success: false,
        message: error.message || 'Failed to sync ACL configuration',
      };
    }
  }

  return {
    status: 200,
    success: true,
    message: needsReapproval
      ? 'Command request updated and reset to pending for re-approval'
      : 'Command request updated successfully',
    data: updated,
  };
};

commandRequestService.changeRequestStatus = async (id, body, currentUser = {}) => {
  const { status: newStatus, comment, comments } = body;
  const hasCommentKey = Object.prototype.hasOwnProperty.call(body, 'comment');
  const rowComment = hasCommentKey
    ? comment == null || comment === ''
      ? null
      : String(comment)
    : undefined;

  if (!newStatus) {
    return { status: 400, success: false, message: 'status is required' };
  }

  if (!VALID_STATUSES.includes(newStatus)) {
    return {
      status: 400,
      success: false,
      message: 'status must be one of: hold, pending, approved, rejected',
    };
  }

  const requestId = parseRequestId(id);
  if (requestId == null) {
    return { status: 404, success: false, message: 'Command request not found' };
  }

  const existing = await query(
    `SELECT * FROM asset_requests WHERE id = $1 AND type = 'Command'`,
    [requestId],
  );
  if (!existing.rows.length) {
    return { status: 404, success: false, message: 'Command request not found' };
  }

  const current = existing.rows[0];
  if (current.status === newStatus) {
    return {
      status: 200,
      success: true,
      message: `Request is already ${newStatus}`,
      data: current,
    };
  }

  let unblockAudit = parseUnblockAudit(current.unblock_audit);
  const needsAclSync = newStatus === 'approved' || current.status === 'approved';

  if (newStatus === 'approved') {
    const approveAssetId = parseAssetId(current.asset_id);
    if (!approveAssetId) {
      return {
        status: 400,
        success: false,
        message: 'Request asset_id must be a numeric Guacamole connection ID',
      };
    }
    const unblockResult = await service.approveCommandUnblock({
      username: current.username,
      assetId: approveAssetId,
      command: current.command,
      requestId,
    });
    if (!unblockResult.ok) {
      return {
        status: unblockResult.status || 400,
        success: false,
        message: unblockResult.message || 'This command is not blocked for this user on this asset',
      };
    }
    unblockAudit = unblockResult.audit;
  } else if (current.status === 'approved') {
    unblockAudit = null;
  }

  const result = hasCommentKey
    ? await query(
        `UPDATE asset_requests
         SET status = $1,
             comment = $2,
             unblock_audit = $3,
             updated_at = NOW()
         WHERE id = $4 AND type = 'Command'
         RETURNING *`,
        [newStatus, rowComment, unblockAudit ? JSON.stringify(unblockAudit) : null, requestId],
        { isWrite: true },
      )
    : await query(
        `UPDATE asset_requests
         SET status = $1,
             unblock_audit = $2,
             updated_at = NOW()
         WHERE id = $3 AND type = 'Command'
         RETURNING *`,
        [newStatus, unblockAudit ? JSON.stringify(unblockAudit) : null, requestId],
        { isWrite: true },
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

  if (newStatus === 'approved') {
    await service.consolidateCommandRequestsForTriple({
      username: current.username,
      assetId: current.asset_id,
      command: current.command,
      keepRequestId: requestId,
    });
  }

  if (needsAclSync) {
    try {
      await syncAclAfterRequestChange();
    } catch (error) {
      console.error('[CommandRequest] changeRequestStatus ACL sync error:', error.message);
      return {
        status: 500,
        success: false,
        message: error.message || 'Failed to sync ACL configuration',
      };
    }
  }

  return {
    status: 200,
    success: true,
    message: `Command request ${newStatus} successfully`,
    data: result.rows[0],
  };
};

commandRequestService.deleteRequest = async (id) => {
  try {
    const requestId = parseRequestId(id);
    if (requestId == null) {
      return { status: 404, success: false, message: 'Command request not found' };
    }
    const existing = await query(
      `SELECT * FROM asset_requests WHERE id = $1 AND type = 'Command'`,
      [requestId],
    );
    if (!existing.rows.length) {
      return { status: 404, success: false, message: 'Command request not found' };
    }
    const wasApproved = existing.rows[0].status === 'approved';
    const result = await query(
      `DELETE FROM asset_requests WHERE id = $1 AND type = 'Command' RETURNING *`,
      [requestId],
      { isWrite: true },
    );
    const deleted = result.rows[0];
    if (wasApproved) {
      try {
        await syncAclAfterRequestChange();
      } catch (error) {
        console.error('[CommandRequest] deleteRequest ACL sync error:', error.message);
        return {
          status: 500,
          success: false,
          message: error.message || 'Failed to sync ACL configuration',
        };
      }
    }
    return {
      status: 200,
      success: true,
      message: 'Command request deleted successfully',
      data: deleted,
    };
  } catch (error) {
    console.error('[CommandRequest] deleteRequest error:', error);
    return {
      status: 500,
      success: false,
      message: error.message,
    }
  }
};

commandRequestService.getMyRequests = async (username) => {
  const result = await query(
    `${COMMAND_REQUEST_LIST_SQL}
     AND ar.username = $1
     ORDER BY ar.updated_at DESC`,
    [username],
  );
  return {
    status: 200,
    success: true,
    data: result.rows,
  };
};

commandRequestService.getAllRequests = async () => {
  try {
    const result = await query(
      `${COMMAND_REQUEST_LIST_SQL}
       ORDER BY ar.updated_at DESC`,
    );
    return {
      status: 200,
      success: true,
      data: result.rows,
    }
  } catch (error) {
    console.error('[CommandRequest] getAllRequests error:', error.message);
    return {
      status: 500,
      success: false,
      message: error.message,
    }
  }
};
