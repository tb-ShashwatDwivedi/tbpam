const trimTo = (value, maxLength) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
};

export const normalizeTransferPath = (value) => {
  const path = trimTo(value, 512);
  return path?.replace(/\/{2,}/g, '/') ?? null;
};

export const normalizeTransferDirection = (value) => {
  const direction = String(value || '').trim().toLowerCase();
  if (direction === 'upload' || direction === 'inbound') return 'inbound';
  if (direction === 'download' || direction === 'outbound') return 'outbound';
  return null;
};

export const normalizeTransferStatus = (value) => {
  const status = String(value || '').trim().toLowerCase();
  return ['in_progress', 'completed', 'failed', 'expired'].includes(status) ? status : null;
};

export const parseFileScanPagination = (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const exporting = ['1', 'true', 'yes'].includes(String(query.export ?? '').trim().toLowerCase());
  const maxLimit = exporting ? 5000 : 100;
  const fallback = exporting ? 5000 : 20;
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || fallback));
  return { page, limit, offset: (page - 1) * limit, exporting };
};

export const parseFileScanIntervalDays = (interval) => {
  const match = String(interval || '').trim().toLowerCase().match(/^(\d+)\s*d(?:ays?)?$/);
  if (!match) return null;
  const days = Number.parseInt(match[1], 10);
  if (!Number.isFinite(days) || days <= 0 || days > 365) return null;
  return days;
};

const DEFAULT_FILE_SCAN_REVIEW_TTL_HOURS = 24;
const MAX_FILE_SCAN_REVIEW_TTL_HOURS = 168;

/** Admin review window (pending_review). Not the per-scanner scan_timeout_sec (CAPE job timeout). */
export const fileScanReviewTtlMs = () => {
  const raw = process.env.FILE_SCAN_REVIEW_TTL_HOURS;
  const hours = raw === undefined || raw === '' ? DEFAULT_FILE_SCAN_REVIEW_TTL_HOURS : Number(raw);
  if (!Number.isFinite(hours) || hours <= 0) {
    return DEFAULT_FILE_SCAN_REVIEW_TTL_HOURS * 60 * 60 * 1000;
  }
  return Math.min(hours, MAX_FILE_SCAN_REVIEW_TTL_HOURS) * 60 * 60 * 1000;
};

export const fileScanReviewExpiresAt = () => new Date(Date.now() + fileScanReviewTtlMs());

export const isUserCancelledOutcomeMessage = (errorMessage) =>
  /cancelled\s+by\s+user/i.test(String(errorMessage ?? '').trim());

/** Guacamole cancel PATCH / PAM user_message after explicit user cancel only. */
export const isTransferCancelUserMessage = (message) =>
  isUserCancelledOutcomeMessage(message);

export const isReviewQueueRequest = (query = {}) => {
  const value = String(query.forReview ?? query.for_review ?? '').trim().toLowerCase();
  return value === '1' || value === 'true' || value === 'yes';
};

/** Shared list/stats/export filters (alias `e` in SQL). */
export const buildFileScanEventListWhere = (queryParams = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  /*
   * Scan Result
   * Example:
   * ?scanResult=malicious
   */
  if (queryParams.scanResult) {
    conditions.push(`e.scan_result = $${idx++}`);
    values.push(queryParams.scanResult);
  }

  /*
   * Direction
   * Example:
   * ?direction=inbound
   */
  if (queryParams.direction) {
    conditions.push(`e.direction = $${idx++}`);
    values.push(queryParams.direction);
  }

  /*
   * Action
   * Example:
   * ?action=blocked
   */
  if (queryParams.action) {
    conditions.push(`e.action_taken = $${idx++}`);
    values.push(queryParams.action);

    // Keep blocked action behavior consistent with blocked status.
    if (String(queryParams.action).toLowerCase() === 'blocked') {
      conditions.push(
        `e.decision_reason IS DISTINCT FROM 'cancelled_by_user'`,
      );
    }
  }

  /*
   * Status
   *
   * Supported values:
   *   cancelled_by_user
   *   rejected
   *   allowed
   *
   * cancelled_by_user is stored in decision_reason.
   * rejected and allowed are stored in scan_status.
   */
  if (queryParams.status) {
    const status = String(queryParams.status).toLowerCase();

    switch (status) {
      case 'cancelled_by_user':
        conditions.push(
          `e.decision_reason = $${idx++}`,
        );
        values.push('cancelled_by_user');
        break;

      case 'rejected':
        conditions.push(
          `e.scan_status = $${idx++}`,
        );
        values.push('rejected');
        break;

      case 'allowed':
        conditions.push(
          `e.scan_status = $${idx++}`,
        );
        values.push('allowed');
        break;

      default:
        // Ignore unsupported status values rather than generating
        // an invalid/ambiguous query.
        break;
    }
  }

  /*
   * Review queue / scan status
   */
  if (isReviewQueueRequest(queryParams)) {
    conditions.push(`(
      e.scan_status IN (
        'pending_review',
        'approved',
        'rejected',
        'expired'
      )
      OR (
        e.action_taken = 'pending_approval'
        AND e.scan_status IS DISTINCT FROM 'allowed'
        AND e.scan_status IS DISTINCT FROM 'blocked'
      )
    )`);
  } else if (queryParams.scanStatus) {
    conditions.push(`e.scan_status = $${idx++}`);
    values.push(queryParams.scanStatus);

    // IMPORTANT:
    // Blocked list results exclude records cancelled by the user.
    if (String(queryParams.scanStatus).toLowerCase() === 'blocked') {
      conditions.push(
        `e.decision_reason IS DISTINCT FROM 'cancelled_by_user'`,
      );
    }
  }

  /*
   * Search
   */
  if (queryParams.search) {
    conditions.push(`(
      e.file_name ILIKE $${idx}
      OR e.username ILIKE $${idx}
      OR e.session_id ILIKE $${idx}
      OR e.transfer_id ILIKE $${idx}
      OR e.file_hash ILIKE $${idx}
      OR e.threat_name ILIKE $${idx}
      OR e.connection_name ILIKE $${idx}
      OR e.asset_hostname ILIKE $${idx}
      OR e.asset_ip ILIKE $${idx}
      OR e.source ILIKE $${idx}
      OR e.destination ILIKE $${idx}
    )`);

    values.push(`%${queryParams.search}%`);
    idx += 1;
  }

  /*
   * Time interval
   */
  const intervalDays = parseFileScanIntervalDays(queryParams.interval);

  if (intervalDays) {
    conditions.push(
      `e.scanned_at >= NOW() - ($${idx++}::text || ' days')::interval`,
    );
    values.push(String(intervalDays));
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : '';

  return {
    where,
    values,
  };
};


export const isTransferCancelledByUser = (row = {}) => {
  const reason = String(row.reason || row.decision_reason || '').toLowerCase();
  if (reason === 'expired') return false;
  const transfer = String(row.transfer_status || row.transferStatus || '').toLowerCase();
  const scanStatus = String(row.scan_status || row.scanStatus || '').toLowerCase();
  if (transfer === 'expired' || scanStatus === 'expired') return false;
  if (reason === 'cancelled_by_user') return true;
  const err = String(row.errorMessage || row.error_message || '');
  if (isTransferCancelUserMessage(err)) return true;
  const msg = String(row.userMessage || row.user_message || '');
  return isTransferCancelUserMessage(msg);
};

/** Display label for transfer column / exports (raw transfer_status alone is often misleading). */
export const resolveTransferDisplayLabel = (row = {}) => {
  if (isTransferCancelledByUser(row)) return 'Cancelled by user';

  const raw = String(row.transfer_status || row.transferStatus || 'not_started').toLowerCase();
  const scanStatus = String(row.scan_status || row.scanStatus || '').toLowerCase();
  const action = String(row.action_taken || row.action || '').toLowerCase();
  const direction = String(row.direction || '').toLowerCase();

  const labels = {
    not_started: 'Not started',
    in_progress: 'In progress',
    completed: 'Completed',
    failed: 'Failed',
    expired: 'Expired',
  };

  if (raw === 'completed') return labels.completed;
  if (raw === 'expired' || scanStatus === 'expired') return labels.expired;
  if (raw === 'failed') {
    const msg = row.user_message || row.userMessage || row.error_message || row.errorMessage;
    return isTransferCancelUserMessage(msg) ? 'Cancelled by user' : labels.failed;
  }

  const sandboxRunning = scanStatus === 'sandbox_queued' || scanStatus === 'sandbox_running';
  const scanDenied = scanStatus === 'rejected' || scanStatus === 'blocked';
  const actionDenied = action === 'blocked';
  const scanHeld = scanStatus === 'pending_review' || action === 'pending_approval' || sandboxRunning;

  if (raw === 'not_started') {
    if (scanDenied || actionDenied) return 'Blocked';
    if (scanHeld) return 'Held';
    if (scanStatus === 'approved') return 'Awaiting transfer';
  }

  if (raw === 'in_progress') {
    if (action === 'skipped' && scanStatus === 'allowed') {
      return direction === 'outbound' ? labels.completed : 'Allowed';
    }
    if (scanStatus === 'allowed' || scanStatus === 'approved' || action === 'allowed') {
      return labels.completed;
    }
    return labels.in_progress;
  }

  return labels[raw] || raw;
};

export const isAdminReviewQueueRow = (row = {}) => {
  const scanStatus = String(row.scanStatus || row.scan_status || '').toLowerCase();
  const action = String(row.action || row.action_taken || '').toLowerCase();
  const transfer = String(row.transferStatus || row.transfer_status || '').toLowerCase();
  if (isTransferCancelledByUser(row)) return false;
  if (transfer === 'failed') return false;
  if (scanStatus === 'pending_review' && transfer !== 'expired' && transfer !== 'failed') return true;
  if (scanStatus === 'approved' || scanStatus === 'rejected' || scanStatus === 'expired') return true;
  return action === 'pending_approval' && scanStatus !== 'allowed' && scanStatus !== 'blocked';
};

export const sanitizeFileScanMetadata = (input = {}) => ({
  fileName: trimTo(input.fileName, 512),
  username: trimTo(input.username, 255),
  sessionId: trimTo(input.sessionId, 255),
  transferId: trimTo(input.transferId, 255),
  connectionId: trimTo(input.connectionId, 255),
  connectionName: trimTo(input.connectionName, 255),
  assetHostname: trimTo(input.assetHostname, 255),
  assetIp: trimTo(input.assetIp, 64),
  source: normalizeTransferPath(input.source),
  destination: normalizeTransferPath(input.destination),
  contentType: trimTo(input.contentType, 128),
  direction: normalizeTransferDirection(input.direction),
});
