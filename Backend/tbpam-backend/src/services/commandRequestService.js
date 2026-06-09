import { query } from '../config/db.js';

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


commandRequestService.getMyRequests = async (username) => {
  console.log(username)
  const result = await query(
    `SELECT * FROM asset_requests WHERE username = $1 AND type = 'Command'`,
    [username],
  );
  return {
    status: 200,
    success: true,
    data: result.rows,
  };
}

commandRequestService.getAllRequests = async () => {
  try {
    const result = await query(`SELECT * FROM asset_requests WHERE type='Command'`)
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

