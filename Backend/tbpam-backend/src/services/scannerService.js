import { query } from '../config/db.js';
import {
  buildScannerUrls,
  checkAntimalwareHealth,
  parseServerEndpoint,
  scanBuffer,
  verifyAntimalwareScanner,
} from '../helpers/antimalwareScannerClient.js';

export const scannerService = {};

const SCANNER_TYPES = new Set(['antimalware', 'sandbox']);
const STATUSES = new Set(['active', 'inactive']);
const FAILURE_ACTIONS = new Set(['block', 'escalate', 'allow']);
const AUTH_MODES = new Set(['none', 'api_key', 'credentials']);

const formatScannerRow = (row) => ({
  id: row.id,
  name: row.name,
  scannerType: row.scanner_type,
  serverEndpoint: row.server_endpoint,
  scanPath: row.scan_path,
  healthPath: row.health_path,
  useTls: row.use_tls,
  authentication: row.authentication,
  status: row.status,
  connectionTimeoutSec: row.connection_timeout_sec,
  scanTimeoutSec: row.scan_timeout_sec,
  maxFileSizeMb: row.max_file_size_mb,
  failureAction: row.failure_action,
  healthStatus: row.health_status,
  lastHealthCheckAt: row.last_health_check_at,
  healthDetails: row.health_details,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const validateScannerPayload = (payload, { isUpdate = false } = {}) => {
  const errors = [];

  if (!isUpdate || payload.name !== undefined) {
    if (!String(payload.name || '').trim()) errors.push('name is required');
  }

  if (!isUpdate || payload.scannerType !== undefined) {
    const type = payload.scannerType || 'antimalware';
    if (!SCANNER_TYPES.has(type)) {
      errors.push(`scannerType must be one of: ${[...SCANNER_TYPES].join(', ')}`);
    }
  }

  if (!isUpdate || payload.serverEndpoint !== undefined) {
    try {
      parseServerEndpoint(payload.serverEndpoint);
    } catch (err) {
      errors.push(err.message);
    }
  }

  if (payload.status !== undefined && !STATUSES.has(payload.status)) {
    errors.push('status must be active or inactive');
  }

  if (payload.failureAction !== undefined && !FAILURE_ACTIONS.has(payload.failureAction)) {
    errors.push('failureAction must be block, escalate, or allow');
  }

  if (payload.authentication !== undefined && !AUTH_MODES.has(payload.authentication)) {
    errors.push('authentication must be none, api_key, or credentials');
  }

  for (const [field, key] of [
    ['connectionTimeoutSec', 'connection_timeout_sec'],
    ['scanTimeoutSec', 'scan_timeout_sec'],
    ['maxFileSizeMb', 'max_file_size_mb'],
  ]) {
    if (payload[field] !== undefined) {
      const num = Number(payload[field]);
      if (!Number.isFinite(num) || num <= 0) {
        errors.push(`${field} must be a positive number`);
      }
    }
  }

  return errors;
};

const normalizeCreatePayload = (payload) => {
  const parsed = parseServerEndpoint(payload.serverEndpoint);
  return {
    name: String(payload.name).trim(),
    scannerType: payload.scannerType || 'antimalware',
    serverEndpoint: parsed.serverEndpoint,
    scanPath: String(payload.scanPath || '/scan').trim() || '/scan',
    healthPath: String(payload.healthPath || '/health').trim() || '/health',
    useTls: parsed.useTls,
    authentication: payload.authentication || 'none',
    status: payload.status || 'active',
    connectionTimeoutSec: Number(payload.connectionTimeoutSec ?? 30),
    scanTimeoutSec: Number(payload.scanTimeoutSec ?? 300),
    maxFileSizeMb: Number(payload.maxFileSizeMb ?? 1024),
    failureAction: payload.failureAction || 'block',
  };
};

const findScannerByType = async (scannerType, excludeId = null) => {
  const values = [scannerType];
  let sql = 'SELECT id, name FROM scanner_configurations WHERE scanner_type = $1';
  if (excludeId) {
    sql += ' AND id != $2';
    values.push(excludeId);
  }
  sql += ' LIMIT 1';
  const result = await query(sql, values, { isWrite: false });
  return result.rows[0] || null;
};

const duplicateTypeMessage = (scannerType, existingName) =>
  `A ${scannerType} scanner already exists ("${existingName}"). Only one scanner per type is allowed.`;

const endpointConfigChanged = (existing, next) =>
  existing.server_endpoint !== next.serverEndpoint
  || existing.use_tls !== next.useTls
  || existing.scan_path !== next.scanPath
  || existing.health_path !== next.healthPath;

const runHealthCheckForConfig = async (config) => {
  if (config.scannerType === 'sandbox') {
    const result = await checkAntimalwareHealth({
      serverEndpoint: config.serverEndpoint,
      useTls: config.useTls,
      healthPath: config.healthPath,
      connectionTimeoutSec: config.connectionTimeoutSec,
    });
    return {
      healthStatus: result.healthy ? 'healthy' : 'unhealthy',
      healthDetails: {
        operational: result.healthy,
        checks: { health: { ok: result.healthy, statusCode: result.statusCode, latencyMs: result.latencyMs } },
        urls: buildScannerUrls(config),
      },
      healthy: result.healthy,
      message: result.healthy ? 'Sandbox scanner health check passed' : `Health check failed (HTTP ${result.statusCode})`,
    };
  }

  const result = await verifyAntimalwareScanner({
    serverEndpoint: config.serverEndpoint,
    useTls: config.useTls,
    scanPath: config.scanPath,
    healthPath: config.healthPath,
    connectionTimeoutSec: config.connectionTimeoutSec,
    scanTimeoutSec: config.scanTimeoutSec,
  });

  return {
    healthStatus: result.healthStatus,
    healthDetails: {
      operational: result.operational,
      checks: result.checks,
      urls: result.urls,
    },
    healthy: result.operational,
    message: result.message,
  };
};

scannerService.listScanners = async () => {
  try {
    const result = await query(
      'SELECT * FROM scanner_configurations ORDER BY created_at DESC',
      [],
      { isWrite: false },
    );
    return {
      status: 200,
      success: true,
      message: 'Scanners retrieved successfully',
      data: result.rows.map(formatScannerRow),
    };
  } catch (error) {
    console.error('[Scanner] list error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.getScannerById = async (id) => {
  try {
    const result = await query(
      'SELECT * FROM scanner_configurations WHERE id = $1',
      [id],
      { isWrite: false },
    );
    if (result.rows.length === 0) {
      return { status: 404, success: false, message: 'Scanner not found' };
    }
    return {
      status: 200,
      success: true,
      message: 'Scanner retrieved successfully',
      data: formatScannerRow(result.rows[0]),
    };
  } catch (error) {
    console.error('[Scanner] getById error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.createScanner = async (payload) => {
  try {
    const errors = validateScannerPayload(payload);
    if (errors.length) {
      return { status: 400, success: false, message: errors.join('; ') };
    }

    const config = normalizeCreatePayload(payload);

    const duplicate = await findScannerByType(config.scannerType);
    if (duplicate) {
      return {
        status: 409,
        success: false,
        message: duplicateTypeMessage(config.scannerType, duplicate.name),
      };
    }

    const health = await runHealthCheckForConfig(config);
    if (!health.healthy) {
      return {
        status: 502,
        success: false,
        message: health.message,
        data: { healthDetails: health.healthDetails },
      };
    }

    const result = await query(
      `INSERT INTO scanner_configurations (
        name, scanner_type, server_endpoint, scan_path, health_path,
        use_tls, authentication, status,
        connection_timeout_sec, scan_timeout_sec, max_file_size_mb, failure_action,
        health_status, last_health_check_at, health_details
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now(),$14)
      RETURNING *`,
      [
        config.name,
        config.scannerType,
        config.serverEndpoint,
        config.scanPath,
        config.healthPath,
        config.useTls,
        config.authentication,
        config.status,
        config.connectionTimeoutSec,
        config.scanTimeoutSec,
        config.maxFileSizeMb,
        config.failureAction,
        health.healthStatus,
        JSON.stringify(health.healthDetails),
      ],
      { isWrite: true },
    );

    return {
      status: 201,
      success: true,
      message: 'Scanner added successfully',
      data: formatScannerRow(result.rows[0]),
    };
  } catch (error) {
    console.error('[Scanner] create error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.updateScanner = async (id, payload) => {
  try {
    const existingResult = await query(
      'SELECT * FROM scanner_configurations WHERE id = $1',
      [id],
      { isWrite: false },
    );
    if (existingResult.rows.length === 0) {
      return { status: 404, success: false, message: 'Scanner not found' };
    }

    const existing = existingResult.rows[0];
    const errors = validateScannerPayload(payload, { isUpdate: true });
    if (errors.length) {
      return { status: 400, success: false, message: errors.join('; ') };
    }

    const next = {
      name: payload.name !== undefined ? String(payload.name).trim() : existing.name,
      scannerType: payload.scannerType ?? existing.scanner_type,
      serverEndpoint: payload.serverEndpoint !== undefined
        ? parseServerEndpoint(payload.serverEndpoint).serverEndpoint
        : existing.server_endpoint,
      useTls: payload.serverEndpoint !== undefined
        ? parseServerEndpoint(payload.serverEndpoint).useTls
        : (payload.useTls !== undefined ? Boolean(payload.useTls) : existing.use_tls),
      scanPath: payload.scanPath !== undefined
        ? (String(payload.scanPath).trim() || '/scan')
        : existing.scan_path,
      healthPath: payload.healthPath !== undefined
        ? (String(payload.healthPath).trim() || '/health')
        : existing.health_path,
      authentication: payload.authentication ?? existing.authentication,
      status: payload.status ?? existing.status,
      connectionTimeoutSec: payload.connectionTimeoutSec !== undefined
        ? Number(payload.connectionTimeoutSec)
        : existing.connection_timeout_sec,
      scanTimeoutSec: payload.scanTimeoutSec !== undefined
        ? Number(payload.scanTimeoutSec)
        : existing.scan_timeout_sec,
      maxFileSizeMb: payload.maxFileSizeMb !== undefined
        ? Number(payload.maxFileSizeMb)
        : existing.max_file_size_mb,
      failureAction: payload.failureAction ?? existing.failure_action,
    };

    if (next.scannerType !== existing.scanner_type) {
      const duplicate = await findScannerByType(next.scannerType, id);
      if (duplicate) {
        return {
          status: 409,
          success: false,
          message: duplicateTypeMessage(next.scannerType, duplicate.name),
        };
      }
    }

    let healthStatus = existing.health_status;
    let healthDetails = existing.health_details;
    let lastHealthCheckAt = existing.last_health_check_at;

    if (endpointConfigChanged(existing, next)) {
      const health = await runHealthCheckForConfig(next);
      if (!health.healthy) {
        return {
          status: 502,
          success: false,
          message: health.message,
          data: { healthDetails: health.healthDetails },
        };
      }
      healthStatus = health.healthStatus;
      healthDetails = health.healthDetails;
      lastHealthCheckAt = new Date();
    }

    const result = await query(
      `UPDATE scanner_configurations SET
        name = $2,
        scanner_type = $3,
        server_endpoint = $4,
        scan_path = $5,
        health_path = $6,
        use_tls = $7,
        authentication = $8,
        status = $9,
        connection_timeout_sec = $10,
        scan_timeout_sec = $11,
        max_file_size_mb = $12,
        failure_action = $13,
        health_status = $14,
        health_details = $15,
        last_health_check_at = COALESCE($16, last_health_check_at),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *`,
      [
        id,
        next.name,
        next.scannerType,
        next.serverEndpoint,
        next.scanPath,
        next.healthPath,
        next.useTls,
        next.authentication,
        next.status,
        next.connectionTimeoutSec,
        next.scanTimeoutSec,
        next.maxFileSizeMb,
        next.failureAction,
        healthStatus,
        JSON.stringify(healthDetails || {}),
        lastHealthCheckAt,
      ],
      { isWrite: true },
    );

    return {
      status: 200,
      success: true,
      message: 'Scanner updated successfully',
      data: formatScannerRow(result.rows[0]),
    };
  } catch (error) {
    console.error('[Scanner] update error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.deleteScanner = async (id) => {
  try {
    const result = await query(
      'DELETE FROM scanner_configurations WHERE id = $1 RETURNING id',
      [id],
      { isWrite: true },
    );
    if (result.rows.length === 0) {
      return { status: 404, success: false, message: 'Scanner not found' };
    }
    return { status: 200, success: true, message: 'Scanner deleted successfully' };
  } catch (error) {
    console.error('[Scanner] delete error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.checkScannerHealth = async (id) => {
  try {
    const existingResult = await query(
      'SELECT * FROM scanner_configurations WHERE id = $1',
      [id],
      { isWrite: false },
    );
    if (existingResult.rows.length === 0) {
      return { status: 404, success: false, message: 'Scanner not found' };
    }

    const row = existingResult.rows[0];
    const health = await runHealthCheckForConfig({
      serverEndpoint: row.server_endpoint,
      useTls: row.use_tls,
      healthPath: row.health_path,
      connectionTimeoutSec: row.connection_timeout_sec,
    });

    await query(
      `UPDATE scanner_configurations SET
        health_status = $2,
        health_details = $3,
        last_health_check_at = now(),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1`,
      [id, health.healthStatus, JSON.stringify(health.healthDetails)],
      { isWrite: true },
    );

    return {
      status: health.healthy ? 200 : 503,
      success: health.healthy,
      message: health.message,
      data: {
        healthStatus: health.healthStatus,
        healthDetails: health.healthDetails,
      },
    };
  } catch (error) {
    console.error('[Scanner] health-check error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.checkEndpointHealth = async (payload) => {
  try {
    const errors = validateScannerPayload({
      ...payload,
      name: payload.name || 'probe',
      scannerType: 'antimalware',
    });
    if (errors.length) {
      return { status: 400, success: false, message: errors.join('; ') };
    }

    const config = normalizeCreatePayload({ ...payload, name: 'probe' });
    const health = await runHealthCheckForConfig(config);
    return {
      status: health.healthy ? 200 : 503,
      success: health.healthy,
      message: health.message,
      data: {
        healthStatus: health.healthStatus,
        healthDetails: health.healthDetails,
        urls: buildScannerUrls(config),
      },
    };
  } catch (error) {
    console.error('[Scanner] endpoint health error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

const DEFAULT_MAX_FILE_SIZE_MB = 1024;

/** When scanner is down — admin picks policy; Guacamole only reads `allowed` + `userMessage`. */
const resolveScanErrorPolicy = (failureAction, errorMessage) => {
  switch (failureAction) {
    case 'allow':
      return {
        allowed: true,
        actionTaken: 'skipped',
        httpStatus: 200,
        message: 'Scanner unavailable — transfer allowed by policy',
        userMessage: 'Malware scan was unavailable. Transfer allowed by administrator policy.',
      };
    case 'escalate':
      return {
        allowed: false,
        actionTaken: 'pending_approval',
        httpStatus: 503,
        message: errorMessage || 'Scan failed',
        userMessage: 'Malware scan failed. Transfer held — administrator review required.',
      };
    default:
      return {
        allowed: false,
        actionTaken: 'blocked',
        httpStatus: 502,
        message: errorMessage || 'Scan failed',
        userMessage: 'Malware scan unavailable. Transfer blocked for your safety.',
      };
  }
};

const buildScanApiResponse = ({
  scanner,
  allowed,
  reason,
  scanResult,
  actionTaken,
  userMessage,
  httpStatus = 200,
  message,
  threat = null,
  infected = false,
}) => ({
  status: httpStatus,
  success: allowed,
  message: message || userMessage,
  data: {
    scannerId: scanner?.id ?? null,
    allowed,
    reason,
    scanResult,
    actionTaken,
    userMessage,
    failureAction: scanner?.failure_action ?? 'block',
    infected,
    threat,
    maxFileSizeMb: scanner?.max_file_size_mb ?? DEFAULT_MAX_FILE_SIZE_MB,
  },
});

const resolveActiveScanner = async () => {
  const result = await query(
    `SELECT * FROM scanner_configurations
     WHERE scanner_type = 'antimalware' AND status = 'active'
     LIMIT 1`,
    [],
    { isWrite: false },
  );
  return result.rows[0] || null;
};

scannerService.scanFileBuffer = async ({
  buffer,
  scannerId,
  fileName = null,
  fileSizeBytes = null,
  username = null,
  sessionId = null,
  logEvent = true,
}) => {
  try {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      return { status: 400, success: false, message: 'Request body must contain file bytes' };
    }

    const scanner = await resolveActiveScanner();
    if (!scanner) {
      return buildScanApiResponse({
        scanner: null,
        allowed: false,
        reason: 'no_scanner',
        scanResult: 'scan_error',
        actionTaken: 'blocked',
        httpStatus: 503,
        message: 'No active antimalware scanner configured',
        userMessage: 'No malware scanner is configured. Transfer blocked — contact your administrator.',
      });
    }

    const maxMb = scanner.max_file_size_mb || DEFAULT_MAX_FILE_SIZE_MB;
    const maxBytes = maxMb * 1024 * 1024;
    if (buffer.length > maxBytes) {
      return buildScanApiResponse({
        scanner,
        allowed: false,
        reason: 'too_large',
        scanResult: 'scan_error',
        actionTaken: 'blocked',
        httpStatus: 413,
        message: `File exceeds maximum scan size (${maxMb} MB)`,
        userMessage: `File is too large to scan (limit ${maxMb} MB). Transfer blocked.`,
      });
    }

    const verdict = await scanBuffer(buffer, {
      serverEndpoint: scanner.server_endpoint,
      useTls: scanner.use_tls,
      scanPath: scanner.scan_path,
      scanTimeoutSec: scanner.scan_timeout_sec,
    });

    const infected = Boolean(verdict.infected);
    const scanResult = infected ? 'malicious' : 'clean';
    const actionTaken = infected ? 'quarantined' : 'allowed';
    const userMessage = infected
      ? `Malware detected${verdict.threat ? `: ${verdict.threat}` : ''}. Transfer blocked.`
      : 'File is clean. Transfer allowed.';

    if (logEvent) {
      await query(
        `INSERT INTO file_scan_events (
          scanner_id, file_name, file_size_bytes, username, session_id,
          scan_result, threat_name, action_taken, scan_response
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          scanner.id,
          fileName,
          fileSizeBytes ?? buffer.length,
          username,
          sessionId,
          scanResult,
          verdict.threat,
          actionTaken,
          JSON.stringify(verdict.raw),
        ],
        { isWrite: true },
      );
    }

    return buildScanApiResponse({
      scanner,
      allowed: !infected,
      reason: infected ? 'malicious' : 'clean',
      scanResult,
      actionTaken,
      userMessage,
      message: infected ? 'Malware detected' : 'File is clean',
      threat: verdict.threat,
      infected,
    });
  } catch (error) {
    console.error('[Scanner] scan error:', error);

    let scanner = null;
    try {
      scanner = await resolveActiveScanner();
    } catch {
      // ignore
    }

    const policy = resolveScanErrorPolicy(scanner?.failure_action || 'block', error.message);

    if (scanner && logEvent) {
      await query(
        `INSERT INTO file_scan_events (
          scanner_id, file_name, file_size_bytes, username, session_id,
          scan_result, threat_name, action_taken, scan_response
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          scanner.id,
          fileName,
          fileSizeBytes ?? buffer?.length ?? null,
          username,
          sessionId,
          'scan_error',
          null,
          policy.actionTaken,
          JSON.stringify({ error: error.message }),
        ],
        { isWrite: true },
      ).catch((err) => console.error('[Scanner] scan error log failed:', err));
    }

    return buildScanApiResponse({
      scanner,
      allowed: policy.allowed,
      reason: 'scan_error',
      scanResult: 'scan_error',
      actionTaken: policy.actionTaken,
      userMessage: policy.userMessage,
      httpStatus: policy.httpStatus,
      message: policy.message,
    });
  }
};

const formatBytes = (bytes) => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const formatFileScanEvent = (row) => ({
  id: row.id,
  timestamp: row.scanned_at,
  fileName: row.file_name || '-',
  fileSize: formatBytes(row.file_size_bytes),
  fileSizeBytes: row.file_size_bytes,
  user: row.username || '-',
  source: row.source || '-',
  destination: row.destination || '-',
  direction: row.direction || null,
  scanner: row.scanner_name || '-',
  scannerType: row.scanner_type || null,
  scanResult: row.scan_result,
  action: row.action_taken,
  threat: row.threat_name,
  sessionId: row.session_id || '-',
  hash: row.file_hash || '-',
});

scannerService.listFileScanEvents = async (queryParams = {}) => {
  try {
    const page = Math.max(1, Number(queryParams.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(queryParams.limit) || 20));
    const offset = (page - 1) * limit;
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
        e.file_name ILIKE $${idx} OR e.username ILIKE $${idx}
        OR e.session_id ILIKE $${idx} OR e.threat_name ILIKE $${idx}
      )`);
      values.push(`%${queryParams.search}%`);
      idx += 1;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await query(
      `SELECT COUNT(*)::int AS total FROM file_scan_events e ${where}`,
      values,
      { isWrite: false },
    );

    const result = await query(
      `SELECT e.*, s.name AS scanner_name, s.scanner_type
       FROM file_scan_events e
       LEFT JOIN scanner_configurations s ON s.id = e.scanner_id
       ${where}
       ORDER BY e.scanned_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...values, limit, offset],
      { isWrite: false },
    );

    return {
      status: 200,
      success: true,
      message: 'File scan events retrieved successfully',
      data: result.rows.map(formatFileScanEvent),
      pagination: {
        page,
        limit,
        total: countResult.rows[0]?.total ?? 0,
      },
    };
  } catch (error) {
    console.error('[Scanner] listFileScanEvents error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.getFileScanEventStats = async () => {
  try {
    const result = await query(
      `SELECT
        COUNT(*) FILTER (WHERE action_taken = 'quarantined' OR scan_result = 'malicious') AS quarantined,
        COUNT(*) FILTER (WHERE action_taken = 'pending_approval') AS pending_review,
        COUNT(*) FILTER (WHERE action_taken = 'allowed' AND scan_result = 'clean') AS allowed,
        COUNT(*) FILTER (WHERE action_taken = 'blocked') AS blocked,
        COUNT(*) FILTER (WHERE action_taken = 'skipped') AS skipped,
        COUNT(*)::int AS total
      FROM file_scan_events`,
      [],
      { isWrite: false },
    );

    const row = result.rows[0] || {};
    return {
      status: 200,
      success: true,
      message: 'File scan stats retrieved successfully',
      data: {
        quarantined: row.quarantined ?? 0,
        pendingReview: row.pending_review ?? 0,
        allowed: row.allowed ?? 0,
        blocked: row.blocked ?? 0,
        skipped: row.skipped ?? 0,
        total: row.total ?? 0,
      },
    };
  } catch (error) {
    console.error('[Scanner] getFileScanEventStats error:', error);
    return { status: 500, success: false, message: error.message };
  }
};
