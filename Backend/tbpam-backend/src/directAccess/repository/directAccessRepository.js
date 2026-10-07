import crypto from 'crypto';
import { query } from '../../config/db.js';
import { SSH_LOGIN_SIGNAL_SQL } from '../parsers/linuxPullParser.js';
import { sqlEventTimeSortExpr } from '../time/logEventTime.js';

export const directAccessRepository = {};

directAccessRepository.tryAdvisoryLock = async (lockKey) => {
  const res = await query('SELECT pg_try_advisory_lock($1::bigint) AS locked', [lockKey], { isWrite: true });
  return Boolean(res.rows[0]?.locked);
};

directAccessRepository.releaseAdvisoryLock = async (lockKey) => {
  await query('SELECT pg_advisory_unlock($1::bigint)', [lockKey], { isWrite: true });
};

directAccessRepository.listLinuxSshTargets = async () => {
  const res = await query(`
    SELECT
      gc.connection_id,
      gc.connection_name,
      COALESCE(gc.protocol, '') AS protocol,
      NULLIF(TRIM(hp.parameter_value), '') AS hostname,
      NULLIF(TRIM(up.parameter_value), '') AS username,
      NULLIF(TRIM(pp.parameter_value), '') AS password,
      COALESCE(NULLIF(TRIM(portp.parameter_value), '')::int, 22) AS ssh_port,
      COALESCE(t.enabled, true) AS enabled,
      COALESCE(t.maintenance, false) AS maintenance,
      t.checkpoint_event_time,
      COALESCE(t.overlap_sec, 300) AS overlap_sec,
      t.last_run_at,
      t.last_status,
      t.last_error
    FROM guacamole_connection gc
    JOIN guacamole_connection_parameter hp
      ON hp.connection_id = gc.connection_id AND hp.parameter_name = 'hostname'
    LEFT JOIN guacamole_connection_parameter up
      ON up.connection_id = gc.connection_id AND up.parameter_name = 'username'
    LEFT JOIN guacamole_connection_parameter pp
      ON pp.connection_id = gc.connection_id AND pp.parameter_name = 'password'
    LEFT JOIN guacamole_connection_parameter portp
      ON portp.connection_id = gc.connection_id AND portp.parameter_name = 'port'
    LEFT JOIN direct_access_collector_targets t ON t.connection_id = gc.connection_id
    WHERE NULLIF(TRIM(hp.parameter_value), '') IS NOT NULL
      AND LOWER(COALESCE(gc.protocol, '')) IN ('ssh', 'telnet')
    ORDER BY gc.connection_id ASC
  `);
  return res.rows || [];
};

directAccessRepository.ensureTargetRow = async (connectionId) => {
  await query(
    `INSERT INTO direct_access_collector_targets (connection_id)
     VALUES ($1)
     ON CONFLICT (connection_id) DO NOTHING`,
    [connectionId],
    { isWrite: true },
  );
};

directAccessRepository.updateTargetRun = async ({
  connectionId,
  checkpointEventTime,
  lastStatus,
  lastError,
  eventsCollected,
}) => {
  await directAccessRepository.ensureTargetRow(connectionId);
  await query(
    `UPDATE direct_access_collector_targets
     SET checkpoint_event_time = COALESCE($2, checkpoint_event_time),
         last_run_at = now(),
         last_status = $3,
         last_error = $4,
         events_collected_last_run = COALESCE($5, 0),
         updated_at = now()
     WHERE connection_id = $1`,
    [connectionId, checkpointEventTime, lastStatus, lastError, eventsCollected ?? 0],
    { isWrite: true },
  );
};

directAccessRepository.patchTarget = async (connectionId, { enabled, maintenance, resetCheckpoint }) => {
  await directAccessRepository.ensureTargetRow(connectionId);
  const res = await query(
    `UPDATE direct_access_collector_targets
     SET enabled = COALESCE($2, enabled),
         maintenance = COALESCE($3, maintenance),
         checkpoint_event_time = CASE WHEN $4::boolean IS TRUE THEN NULL ELSE checkpoint_event_time END,
         updated_at = now()
     WHERE connection_id = $1
     RETURNING *`,
    [connectionId, enabled, maintenance, Boolean(resetCheckpoint)],
    { isWrite: true },
  );
  return res.rows[0] || null;
};

directAccessRepository.buildEventFingerprint = ({
  connectionId,
  eventTime,
  username,
  sourceClientIp,
  authResult,
  message,
}) => {
  const t = new Date(eventTime);
  const second = Number.isNaN(t.getTime())
    ? String(eventTime)
    : new Date(Math.floor(t.getTime() / 1000) * 1000).toISOString();
  const payload = [
    connectionId,
    second,
    username || '',
    sourceClientIp || '',
    authResult,
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
};

directAccessRepository.insertLoginEvent = async (event) => {
  const res = await query(
    `INSERT INTO direct_access_login_events
      (connection_id, source_os, event_time, hostname, username, source_client_ip,
       auth_result, auth_method, message, raw_line, correlation_outcome, event_fingerprint)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending', $11)
     ON CONFLICT (event_fingerprint) DO NOTHING
     RETURNING *`,
    [
      event.connectionId,
      event.sourceOs || 'linux',
      event.eventTime,
      event.hostname,
      event.username,
      event.sourceClientIp,
      event.authResult,
      event.authMethod,
      event.message,
      event.rawLine,
      event.eventFingerprint,
    ],
    { isWrite: true },
  );
  return res.rows[0] || null;
};

directAccessRepository.updateLoginEventCorrelation = async (eventId, {
  correlationOutcome,
  matchedHistoryId,
  correlationDetail,
}) => {
  await query(
    `UPDATE direct_access_login_events
     SET correlation_outcome = $2,
         matched_history_id = $3,
         correlation_detail = COALESCE($4::jsonb, correlation_detail)
     WHERE id = $1`,
    [
      eventId,
      correlationOutcome,
      matchedHistoryId ?? null,
      correlationDetail ? JSON.stringify(correlationDetail) : null,
    ],
    { isWrite: true },
  );
};

directAccessRepository.findMatchingPamSession = async ({
  connectionId,
  eventTime,
  windowSec,
}) => {
  const res = await query(
    `SELECT h.history_id, h.connection_id, h.username, h.remote_host,
            h.start_date, h.end_date
     FROM guacamole_connection_history h
     WHERE h.connection_id = $1
       AND h.start_date <= ($2::timestamptz + ($3::text || ' seconds')::interval)
       AND COALESCE(h.end_date, now()) >= ($2::timestamptz - ($3::text || ' seconds')::interval)
     ORDER BY ABS(EXTRACT(EPOCH FROM (h.start_date - $2::timestamptz))) ASC
     LIMIT 1`,
    [connectionId, eventTime, String(windowSec)],
  );
  return res.rows[0] || null;
};

directAccessRepository.getLoginEventById = async (id) => {
  const res = await query(`SELECT * FROM direct_access_login_events WHERE id = $1`, [id]);
  return res.rows[0] || null;
};

directAccessRepository.getLoginEventDetail = async (id) => {
  const res = await query(
    `SELECT e.*, gc.connection_name
     FROM direct_access_login_events e
     LEFT JOIN guacamole_connection gc ON gc.connection_id = e.connection_id
     WHERE e.id = $1`,
    [id],
  );
  return res.rows[0] || null;
};

directAccessRepository.listLoginEvents = async ({
  page = 1,
  limit = 20,
  outcome,
  connectionId,
  search,
  intervalDays = 30,
}) => {
  const offset = (Math.max(1, page) - 1) * limit;
  const conditions = [
    "e.event_time >= now() - ($1::text || ' days')::interval",
    SSH_LOGIN_SIGNAL_SQL,
  ];
  const params = [String(intervalDays)];
  let idx = 2;

  if (outcome && outcome !== 'all') {
    if (outcome === 'suspicious') {
      conditions.push(`(
        e.correlation_outcome IN ('direct_access', 'suspicious')
        OR (e.auth_result = 'failed' AND COALESCE(e.correlation_outcome, 'pending') NOT IN ('pam_brokered', 'pam_brokered_noise', 'collector_self'))
      )`);
    } else if (outcome === 'pam_brokered') {
      conditions.push(`e.correlation_outcome IN ('pam_brokered', 'pam_brokered_noise')`);
    } else {
      conditions.push(`e.correlation_outcome = $${idx}`);
      params.push(outcome);
      idx += 1;
    }
  }
  if (connectionId) {
    conditions.push(`e.connection_id = $${idx}`);
    params.push(connectionId);
    idx += 1;
  }
  const searchTerm = String(search || '').trim();
  if (searchTerm.length >= 2 && searchTerm !== 'undefined' && searchTerm !== 'null') {
    conditions.push(`(
      e.hostname ILIKE $${idx}
      OR e.username ILIKE $${idx}
      OR e.message ILIKE $${idx}
      OR CAST(e.connection_id AS text) ILIKE $${idx}
    )`);
    params.push(`%${searchTerm}%`);
    idx += 1;
  }

  const where = conditions.join(' AND ');
  const deduped = `
    SELECT DISTINCT ON (
      e.connection_id,
      date_trunc('second', e.event_time),
      lower(coalesce(e.username, '')),
      coalesce(e.source_client_ip::text, ''),
      e.auth_result
    )
      e.id, e.connection_id, e.event_time, e.hostname, e.username, e.source_client_ip,
      e.auth_result, e.auth_method, e.message, e.correlation_outcome, e.matched_history_id,
      LEFT(e.raw_line, 128) AS raw_line,
      gc.connection_name
    FROM direct_access_login_events e
    LEFT JOIN guacamole_connection gc ON gc.connection_id = e.connection_id
    WHERE ${where}
    ORDER BY e.connection_id,
             date_trunc('second', e.event_time),
             lower(coalesce(e.username, '')),
             coalesce(e.source_client_ip::text, ''),
             e.auth_result,
             e.id DESC
  `;
  const sortExpr = sqlEventTimeSortExpr('d');
  const listParams = [...params, limit, offset];
  const [countRes, dataRes] = await Promise.all([
    query(`SELECT COUNT(*)::int AS total FROM (${deduped}) d`, params),
    query(
      `SELECT * FROM (${deduped}) d ORDER BY ${sortExpr} DESC LIMIT $${idx} OFFSET $${idx + 1}`,
      listParams,
    ),
  ]);
  const total = countRes.rows[0]?.total ?? 0;
  return {
    data: dataRes.rows,
    pagination: {
      page: Math.max(1, page),
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 0,
    },
  };
};

directAccessRepository.listLoginEventsForReprocess = async ({ intervalDays = 7, limit = 500 }) => {
  const res = await query(
    `SELECT e.*, gc.connection_name
     FROM direct_access_login_events e
     LEFT JOIN guacamole_connection gc ON gc.connection_id = e.connection_id
     WHERE e.event_time >= now() - ($1::text || ' days')::interval
     ORDER BY e.event_time DESC
     LIMIT $2`,
    [String(intervalDays), limit],
  );
  return res.rows || [];
};

directAccessRepository.listEntitledPamUsernames = async (connectionId) => {
  const res = await query(
    `SELECT DISTINCT lower(trim(ge.name)) AS username
     FROM guacamole_connection_permission gcp
     JOIN guacamole_entity ge ON ge.entity_id = gcp.entity_id AND ge.type = 'USER'
     WHERE gcp.connection_id = $1 AND gcp.permission = 'READ'`,
    [connectionId],
  );
  return (res.rows || []).map((r) => r.username).filter(Boolean);
};

directAccessRepository.getConnectionOsUsername = async (connectionId) => {
  const res = await query(
    `SELECT NULLIF(TRIM(parameter_value), '') AS username
     FROM guacamole_connection_parameter
     WHERE connection_id = $1 AND parameter_name = 'username'
     LIMIT 1`,
    [connectionId],
  );
  const u = res.rows[0]?.username;
  return u ? String(u).toLowerCase() : null;
};

directAccessRepository.insertFinding = async (finding) => {
  const res = await query(
    `INSERT INTO direct_access_findings
      (login_event_id, finding_type, severity, status, connection_id, hostname, username,
       source_client_ip, reason_code, reason_detail, fingerprint, alert_metadata)
     VALUES ($1, $2, $3, 'open', $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
     ON CONFLICT (fingerprint) DO NOTHING
     RETURNING *`,
    [
      finding.loginEventId,
      finding.findingType,
      finding.severity,
      finding.connectionId,
      finding.hostname,
      finding.username,
      finding.sourceClientIp,
      finding.reasonCode,
      finding.reasonDetail,
      finding.fingerprint,
      JSON.stringify(finding.alertMetadata || {}),
    ],
    { isWrite: true },
  );
  return res.rows[0] || null;
};

directAccessRepository.insertCollectorRun = async (row) => {
  const res = await query(
    `INSERT INTO direct_access_collector_runs
      (started_at, finished_at, targets_total, targets_ok, targets_failed, summary)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING *`,
    [
      row.startedAt,
      row.finishedAt,
      row.targetsTotal,
      row.targetsOk,
      row.targetsFailed,
      JSON.stringify(row.summary || {}),
    ],
    { isWrite: true },
  );
  return res.rows[0];
};

directAccessRepository.listFindings = async ({
  page = 1,
  limit = 20,
  status,
  search,
  intervalDays = 30,
}) => {
  const offset = (Math.max(1, page) - 1) * limit;
  const conditions = ["f.detected_at >= now() - ($1::text || ' days')::interval"];
  const params = [String(intervalDays)];
  let idx = 2;
  if (status && status !== 'all') {
    conditions.push(`f.status = $${idx}`);
    params.push(status);
    idx += 1;
  }
  const searchTerm = String(search || '').trim();
  if (searchTerm && searchTerm !== 'undefined' && searchTerm !== 'null') {
    conditions.push(`(
      f.hostname ILIKE $${idx}
      OR f.username ILIKE $${idx}
      OR f.reason_code ILIKE $${idx}
      OR CAST(f.connection_id AS text) ILIKE $${idx}
    )`);
    params.push(`%${searchTerm}%`);
    idx += 1;
  }
  const where = conditions.join(' AND ');
  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM direct_access_findings f WHERE ${where}`,
    params,
  );
  const total = countRes.rows[0]?.total ?? 0;
  const listParams = [...params, limit, offset];
  const dataRes = await query(
    `SELECT f.*, gc.connection_name
     FROM direct_access_findings f
     LEFT JOIN guacamole_connection gc ON gc.connection_id = f.connection_id
     WHERE ${where}
     ORDER BY f.detected_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    listParams,
  );
  return {
    data: dataRes.rows,
    pagination: {
      page: Math.max(1, page),
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 0,
    },
  };
};

directAccessRepository.patchFinding = async (id, { status }) => {
  const resolvedAt = ['resolved', 'false_positive'].includes(status) ? new Date() : null;
  const res = await query(
    `UPDATE direct_access_findings
     SET status = COALESCE($2, status),
         resolved_at = CASE WHEN $2 IN ('resolved', 'false_positive') THEN now() ELSE resolved_at END
     WHERE id = $1
     RETURNING *`,
    [id, status],
    { isWrite: true },
  );
  return res.rows[0] || null;
};

/** Lightweight SSH asset list for Linux activity filters (no collector target join). */
directAccessRepository.listSshAssets = async ({ search, limit = 80 } = {}) => {
  const cap = Math.min(500, Math.max(1, Number(limit) || 80));
  const params = [];
  let searchClause = '';
  const term = String(search || '').trim();
  if (term && term !== 'undefined' && term !== 'null') {
    params.push(`%${term}%`);
    searchClause = ` AND (gc.connection_name ILIKE $1 OR hp.parameter_value ILIKE $1)`;
  }
  params.push(cap);
  const limIdx = params.length;
  const res = await query(
    `SELECT gc.connection_id, gc.connection_name,
            NULLIF(TRIM(hp.parameter_value), '') AS hostname
     FROM guacamole_connection gc
     INNER JOIN guacamole_connection_parameter hp
       ON hp.connection_id = gc.connection_id AND hp.parameter_name = 'hostname'
     WHERE LOWER(COALESCE(gc.protocol, '')) IN ('ssh', 'telnet')
       AND NULLIF(TRIM(hp.parameter_value), '') IS NOT NULL
       ${searchClause}
     ORDER BY gc.connection_name ASC NULLS LAST, gc.connection_id
     LIMIT $${limIdx}`,
    params,
  );
  return res.rows || [];
};

directAccessRepository.listTargetsForUi = async () => {
  const res = await query(`
    SELECT
      gc.connection_id,
      gc.connection_name,
      COALESCE(gc.protocol, '') AS protocol,
      NULLIF(TRIM(hp.parameter_value), '') AS hostname,
      COALESCE(t.enabled, true) AS enabled,
      COALESCE(t.maintenance, false) AS maintenance,
      t.checkpoint_event_time,
      t.last_run_at,
      t.last_status,
      t.last_error,
      t.events_collected_last_run
    FROM guacamole_connection gc
    JOIN guacamole_connection_parameter hp
      ON hp.connection_id = gc.connection_id AND hp.parameter_name = 'hostname'
    LEFT JOIN direct_access_collector_targets t ON t.connection_id = gc.connection_id
    WHERE LOWER(COALESCE(gc.protocol, '')) IN ('ssh', 'telnet')
      AND NULLIF(TRIM(hp.parameter_value), '') IS NOT NULL
    ORDER BY gc.connection_name ASC
  `);
  return res.rows || [];
};

directAccessRepository.getSummary = async () => {
  const eventsRes = await query(`
    SELECT COUNT(*)::int AS total_events,
           COUNT(*) FILTER (WHERE correlation_outcome IN ('direct_access', 'suspicious'))::int AS suspicious_events,
           COUNT(*) FILTER (WHERE correlation_outcome = 'pam_brokered')::int AS pam_brokered_events
    FROM direct_access_login_events
  `);
  const findingsRes = await query(`
    SELECT COUNT(*)::int AS open_findings FROM direct_access_findings WHERE status = 'open'
  `);
  const perAssetRes = await query(`
    SELECT e.connection_id,
           gc.connection_name,
           COUNT(*)::int AS event_count,
           COUNT(*) FILTER (WHERE e.correlation_outcome IN ('direct_access', 'suspicious'))::int AS suspicious_count
    FROM direct_access_login_events e
    LEFT JOIN guacamole_connection gc ON gc.connection_id = e.connection_id
    GROUP BY e.connection_id, gc.connection_name
    ORDER BY suspicious_count DESC, event_count DESC
  `);
  return {
    ...eventsRes.rows[0],
    open_findings: findingsRes.rows[0]?.open_findings ?? 0,
    per_asset: perAssetRes.rows,
  };
};

directAccessRepository.listRecentRuns = async (limit = 20) => {
  const res = await query(
    `SELECT * FROM direct_access_collector_runs ORDER BY started_at DESC LIMIT $1`,
    [limit],
  );
  return res.rows || [];
};

export default directAccessRepository;
