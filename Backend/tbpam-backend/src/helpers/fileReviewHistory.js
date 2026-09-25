import { query } from '../config/db.js';
import { parseFileScanIntervalDays } from './fileScanEvent.js';

export const REVIEW_HISTORY_STATUSES = new Set([
  'pending', 'approved', 'rejected', 'expired', 'cancelled',
]);

/** List filters for GET file-scan-events?forReview=true (alias `h` / `e`). */
export const buildReviewHistoryListWhere = (queryParams = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (queryParams.scanResult) {
    conditions.push(`e.scan_result = $${idx++}`);
    values.push(queryParams.scanResult);
  }
  if (queryParams.direction) {
    conditions.push(`e.direction = $${idx++}`);
    values.push(queryParams.direction);
  }
  if (queryParams.action) {
    conditions.push(`e.action_taken = $${idx++}`);
    values.push(queryParams.action);
  }
  if (queryParams.search) {
    conditions.push(`(
      h.file_name ILIKE $${idx} OR h.username ILIKE $${idx}
      OR h.session_id ILIKE $${idx} OR e.transfer_id ILIKE $${idx}
      OR e.file_hash ILIKE $${idx} OR h.threat_name ILIKE $${idx}
      OR e.connection_name ILIKE $${idx} OR e.asset_hostname ILIKE $${idx}
      OR e.asset_ip ILIKE $${idx} OR e.source ILIKE $${idx}
      OR e.destination ILIKE $${idx}
    )`);
    values.push(`%${queryParams.search}%`);
    idx += 1;
  }
  const intervalDays = parseFileScanIntervalDays(queryParams.interval);
  if (intervalDays) {
    conditions.push(`h.submitted_at >= NOW() - ($${idx++}::text || ' days')::interval`);
    values.push(String(intervalDays));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return { where, values };
};

export const recordReviewHistoryPending = async (fileScanEventId) => {
  if (!fileScanEventId) return null;
  const result = await query(
    `INSERT INTO file_review_history (
      file_scan_event_id, review_status, submitted_at,
      file_name, username, session_id, transfer_id, scan_result, threat_name,
      scanner_name, source, destination, direction, decision_reason, user_message
    )
    SELECT
      e.id, 'pending', COALESCE(e.scanned_at, CURRENT_TIMESTAMP),
      e.file_name, e.username, e.session_id, e.transfer_id, e.scan_result, e.threat_name,
      s.name, e.source, e.destination, e.direction, e.decision_reason, e.user_message
    FROM file_scan_events e
    LEFT JOIN scanner_configurations s ON s.id = e.scanner_id
    WHERE e.id = $1
    ON CONFLICT (file_scan_event_id) DO UPDATE SET
      review_status = CASE
        WHEN file_review_history.review_status IN ('approved', 'rejected') THEN file_review_history.review_status
        ELSE 'pending'
      END,
      updated_at = CURRENT_TIMESTAMP
    RETURNING id`,
    [fileScanEventId],
    { isWrite: true },
  );
  return result.rows[0]?.id ?? null;
};

export const updateReviewHistoryByEventId = async (
  fileScanEventId,
  reviewStatus,
  {
    reviewedBy = null,
    reviewComment = null,
    decisionReason = null,
    decidedAt = new Date(),
  } = {},
) => {
  if (!fileScanEventId || !REVIEW_HISTORY_STATUSES.has(reviewStatus)) return null;
  const result = await query(
    `UPDATE file_review_history SET
      review_status = $2,
      reviewed_by = COALESCE($3, reviewed_by),
      review_comment = COALESCE($4, review_comment),
      decision_reason = COALESCE($5, decision_reason),
      decided_at = COALESCE(decided_at, $6),
      updated_at = CURRENT_TIMESTAMP
     WHERE file_scan_event_id = $1
     RETURNING id`,
    [
      fileScanEventId,
      reviewStatus,
      reviewedBy,
      reviewComment,
      decisionReason,
      decidedAt,
    ],
    { isWrite: true },
  );
  return result.rows[0]?.id ?? null;
};
