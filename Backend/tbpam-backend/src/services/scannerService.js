import { createHash } from 'node:crypto';
import { query } from '../config/db.js';
import {
  buildScannerUrls,
  checkAntimalwareHealth,
  EICAR_TEST_SIGNATURE,
  parseServerEndpoint,
  scanBuffer,
  verifyAntimalwareScanner,
} from '../helpers/antimalwareScannerClient.js';
import {
  buildFileScanEventListWhere,
  isReviewQueueRequest,
  isTransferCancelledByUser,
  isUserCancelledOutcomeMessage,
  normalizeTransferPath,
  resolveTransferDisplayLabel,
  normalizeTransferStatus,
  parseFileScanPagination,
  fileScanReviewExpiresAt,
  sanitizeFileScanMetadata,
} from '../helpers/fileScanEvent.js';
import {
  buildReviewHistoryListWhere,
  recordReviewHistoryPending,
  updateReviewHistoryByEventId,
} from '../helpers/fileReviewHistory.js';
import {
  getCapeReport,
  getCapeTask,
  getCapeTaskStatus,
  submitCapeFile,
  verdictFromCapeReport,
} from '../helpers/capeSandboxClient.js';
import { isAntimalwareCovered, selectScanRoute } from '../helpers/fileScanRouting.js';

export const scannerService = {};

const SCANNER_TYPES = new Set(['antimalware', 'sandbox']);
const STATUSES = new Set(['active', 'inactive']);
const FAILURE_ACTIONS = new Set(['block', 'escalate', 'allow']);
const MALWARE_ACTIONS = new Set(['block', 'review', 'allow']);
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
  malwareAction: row.malware_action,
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

  if (payload.malwareAction !== undefined || !isUpdate) {
    const malwareAction = payload.malwareAction || 'block';
    if (!MALWARE_ACTIONS.has(malwareAction)) {
      errors.push('malwareAction must be block, review, or allow');
    }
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
  const scannerType = payload.scannerType || 'antimalware';
  return {
    name: String(payload.name).trim(),
    scannerType,
    serverEndpoint: parsed.serverEndpoint,
    scanPath: String(
      payload.scanPath || (scannerType === 'sandbox' ? '/apiv2/tasks/create/file/' : '/scan'),
    ).trim() || (scannerType === 'sandbox' ? '/apiv2/tasks/create/file/' : '/scan'),
    healthPath: String(
      payload.healthPath
      || (scannerType === 'sandbox' ? '/apiv2/' : '/health'),
    ).trim() || (scannerType === 'sandbox' ? '/apiv2/' : '/health'),
    useTls: parsed.useTls,
    authentication: payload.authentication || 'none',
    status: payload.status || 'active',
    connectionTimeoutSec: Number(payload.connectionTimeoutSec ?? 30),
    scanTimeoutSec: Number(payload.scanTimeoutSec ?? 300),
    maxFileSizeMb: Number(payload.maxFileSizeMb ?? 1024),
    failureAction: 'escalate',
    malwareAction: payload.malwareAction || 'block',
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
  existing.scanner_type !== next.scannerType
  || existing.server_endpoint !== next.serverEndpoint
  || existing.use_tls !== next.useTls
  || existing.scan_path !== next.scanPath
  || existing.health_path !== next.healthPath;

const sandboxHealthPath = (path) => {
  const normalized = String(path || '').trim();
  if (!normalized || normalized === '/health') return '/apiv2/';
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
};

const runHealthCheckForConfig = async (config) => {
  if (config.scannerType === 'sandbox') {
    const healthPath = sandboxHealthPath(config.healthPath);
    const urls = buildScannerUrls({ ...config, healthPath });
    const started = Date.now();
    try {
      const result = await checkAntimalwareHealth({
        serverEndpoint: config.serverEndpoint,
        useTls: config.useTls,
        healthPath,
        connectionTimeoutSec: config.connectionTimeoutSec,
      });
      const healthy = Number(result.statusCode) > 0 && Number(result.statusCode) < 500;
      return {
        healthStatus: healthy ? 'healthy' : 'unhealthy',
        healthDetails: {
          operational: healthy,
          checks: { health: { ok: healthy, statusCode: result.statusCode, latencyMs: result.latencyMs, path: healthPath } },
          urls,
        },
        healthy,
        message: healthy
          ? 'Sandbox scanner health check passed'
          : `Health check failed (HTTP ${result.statusCode})`,
      };
    } catch (err) {
      return {
        healthStatus: 'unhealthy',
        healthDetails: {
          operational: false,
          checks: { health: { ok: false, error: err.message, latencyMs: Date.now() - started, path: healthPath } },
          urls,
        },
        healthy: false,
        message: err.message || 'Sandbox health check failed',
      };
    }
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
        connection_timeout_sec, scan_timeout_sec, max_file_size_mb, failure_action, malware_action,
        health_status, last_health_check_at, health_details
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now(),$15)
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
        config.malwareAction,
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
    const errors = validateScannerPayload({
      ...payload,
      scannerType: payload.scannerType ?? existing.scanner_type,
    }, { isUpdate: true });
    if (errors.length) {
      return { status: 400, success: false, message: errors.join('; ') };
    }

    const nextScannerType = payload.scannerType ?? existing.scanner_type;
    const defaultScanPath = nextScannerType === 'sandbox' ? '/apiv2/tasks/create/file/' : '/scan';
    const next = {
      name: payload.name !== undefined ? String(payload.name).trim() : existing.name,
      scannerType: nextScannerType,
      serverEndpoint: payload.serverEndpoint !== undefined
        ? parseServerEndpoint(payload.serverEndpoint).serverEndpoint
        : existing.server_endpoint,
      useTls: payload.serverEndpoint !== undefined
        ? parseServerEndpoint(payload.serverEndpoint).useTls
        : (payload.useTls !== undefined ? Boolean(payload.useTls) : existing.use_tls),
      scanPath: payload.scanPath !== undefined
        ? (String(payload.scanPath).trim() || defaultScanPath)
        : (nextScannerType === existing.scanner_type ? existing.scan_path : defaultScanPath),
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
      failureAction: 'escalate',
      malwareAction: payload.malwareAction ?? existing.malware_action ?? 'block',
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
        malware_action = $14,
        health_status = $15,
        health_details = $16,
        last_health_check_at = COALESCE($17, last_health_check_at),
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
        next.malwareAction,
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

const persistScannerHealth = async (id, healthStatus, healthDetails) => {
  await query(
    `UPDATE scanner_configurations SET
      health_status = $2,
      health_details = $3,
      last_health_check_at = now(),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $1`,
    [id, healthStatus, JSON.stringify(healthDetails || {})],
    { isWrite: true },
  );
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
    let health;
    try {
      health = await runHealthCheckForConfig({
        scannerType: row.scanner_type,
        serverEndpoint: row.server_endpoint,
        useTls: row.use_tls,
        scanPath: row.scan_path,
        healthPath: row.health_path,
        connectionTimeoutSec: row.connection_timeout_sec,
        scanTimeoutSec: row.scan_timeout_sec,
      });
    } catch (error) {
      health = {
        healthStatus: 'unhealthy',
        healthDetails: { operational: false, error: error.message },
        healthy: false,
        message: error.message || 'Health check failed',
      };
    }

    await persistScannerHealth(id, health.healthStatus, health.healthDetails);

    // HTTP 200 so the UI always gets JSON; operational failure is in success + healthStatus.
    return {
      status: 200,
      success: health.healthy,
      message: health.message,
      data: {
        healthStatus: health.healthStatus,
        healthDetails: health.healthDetails,
      },
    };
  } catch (error) {
    console.error('[Scanner] health-check error:', error);
    try {
      await persistScannerHealth(id, 'unhealthy', { operational: false, error: error.message });
    } catch (persistErr) {
      console.error('[Scanner] persist health after error failed:', persistErr.message);
    }
    return {
      status: 200,
      success: false,
      message: error.message,
      data: { healthStatus: 'unhealthy', healthDetails: { operational: false, error: error.message } },
    };
  }
};

scannerService.checkEndpointHealth = async (payload) => {
  try {
    const errors = validateScannerPayload({
      ...payload,
      name: payload.name || 'probe',
    });
    if (errors.length) {
      return { status: 400, success: false, message: errors.join('; ') };
    }

    const config = normalizeCreatePayload({ ...payload, name: 'probe' });
    const health = await runHealthCheckForConfig(config);
    return {
      status: 200,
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
        httpStatus: 202,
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
  eventId = null,
  allowed,
  reason,
  scanResult,
  actionTaken,
  userMessage,
  httpStatus = 200,
  message,
  threat = null,
  infected = false,
  terminal = true,
  scanStatus = allowed ? 'allowed' : 'blocked',
  pollAfterSeconds,
  success = allowed,
}) => ({
  status: httpStatus,
  success,
  message: message || userMessage,
  data: {
    eventId,
    scannerId: scanner?.id ?? null,
    allowed,
    reason,
    scanResult,
    actionTaken,
    userMessage,
    failureAction: scanner?.failure_action ?? 'block',
    malwareAction: scanner?.malware_action ?? 'block',
    infected,
    threat,
    maxFileSizeMb: scanner?.max_file_size_mb ?? DEFAULT_MAX_FILE_SIZE_MB,
    terminal,
    scanStatus,
    ...(pollAfterSeconds ? { pollAfterSeconds } : {}),
  },
});

const resolveMalwareActionPolicy = (malwareAction, { threat = null } = {}) => {
  const threatBit = threat ? `: ${threat}` : '';
  switch (malwareAction) {
    case 'allow':
      return {
        allowed: true,
        actionTaken: 'allowed',
        httpStatus: 200,
        terminal: true,
        scanStatus: 'allowed',
        userMessage: `Malware detected${threatBit}. Transfer allowed by administrator policy.`,
        message: 'Malware detected — transfer allowed by policy',
      };
    case 'review':
      return {
        allowed: false,
        actionTaken: 'pending_approval',
        httpStatus: 202,
        terminal: false,
        scanStatus: 'pending_review',
        pollAfterSeconds: 5,
        userMessage: `Malware detected${threatBit}. Waiting for administrator approval before transfer.`,
        message: 'Malware detected — held for administrator review',
      };
    default:
      return {
        allowed: false,
        actionTaken: 'blocked',
        httpStatus: 200,
        terminal: true,
        scanStatus: 'blocked',
        userMessage: `Malware detected${threatBit}. Transfer blocked.`,
        message: 'Malware detected',
      };
  }
};

const scannerSnapshot = (scanner) => scanner ? {
  id: scanner.id,
  name: scanner.name,
  type: scanner.scanner_type,
  endpoint: scanner.server_endpoint,
  maxFileSizeMb: scanner.max_file_size_mb,
  failureAction: scanner.failure_action,
  malwareAction: scanner.malware_action ?? 'block',
} : {};

const persistFileScanEvent = async ({
  scanner,
  metadata,
  fileSizeBytes,
  fileHash,
  scanResult,
  threat = null,
  actionTaken,
  reason,
  userMessage,
  scanResponse = {},
  scanDurationMs = null,
  scannerHttpStatus = null,
  errorMessage = null,
  transferStatus = 'not_started',
  scanStatus = actionTaken === 'blocked' ? 'blocked' : 'allowed',
  sandboxTaskId = null,
  sandboxStatus = null,
  expiresAt = null,
}) => {
  const result = await query(
    `INSERT INTO file_scan_events (
      scanner_id, file_name, file_size_bytes, file_hash, content_type,
      username, session_id, transfer_id, connection_id, connection_name,
      asset_hostname, asset_ip, source, destination, direction,
      scan_result, threat_name, action_taken, decision_reason, user_message,
      policy_snapshot, scanner_snapshot, scan_response, scan_duration_ms,
      scanner_http_status, error_message, transfer_status, scan_status,
      sandbox_task_id, sandbox_status, expires_at
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,
      $16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,
      $29,$30,$31
    )
    RETURNING id`,
    [
      scanner?.id ?? null,
      metadata.fileName,
      fileSizeBytes,
      fileHash,
      metadata.contentType,
      metadata.username,
      metadata.sessionId,
      metadata.transferId,
      metadata.connectionId,
      metadata.connectionName,
      metadata.assetHostname,
      metadata.assetIp,
      metadata.source,
      metadata.destination,
      metadata.direction,
      scanResult,
      threat,
      actionTaken,
      reason,
      userMessage,
      JSON.stringify({
        failureAction: scanner?.failure_action ?? 'block',
        malwareAction: scanner?.malware_action ?? 'block',
        maxFileSizeMb: scanner?.max_file_size_mb ?? DEFAULT_MAX_FILE_SIZE_MB,
      }),
      JSON.stringify(scannerSnapshot(scanner)),
      JSON.stringify(scanResponse || {}),
      scanDurationMs,
      scannerHttpStatus,
      errorMessage,
      transferStatus,
      scanStatus,
      sandboxTaskId,
      sandboxStatus,
      expiresAt,
    ],
    { isWrite: true },
  );
  const eventId = result.rows[0]?.id ?? null;
  if (eventId && scanStatus === 'pending_review') {
    recordReviewHistoryPending(eventId).catch((err) => {
      console.error('[Scanner] recordReviewHistoryPending failed:', err.message);
    });
  }
  return eventId;
};

const resolveActiveScanner = async (scannerType = 'antimalware') => {
  const result = await query(
    `SELECT * FROM scanner_configurations
     WHERE scanner_type = $1 AND status = 'active'
     LIMIT 1`,
    [scannerType],
    { isWrite: false },
  );
  return result.rows[0] || null;
};

const validateMaxFileSize = (buffer, scanner) => {
  const maxMb = scanner.max_file_size_mb || DEFAULT_MAX_FILE_SIZE_MB;
  return {
    maxMb,
    tooLarge: buffer.length > maxMb * 1024 * 1024,
  };
};

const capeConfigFromScanner = (scanner) => ({
  serverEndpoint: scanner.server_endpoint,
  useTls: scanner.use_tls,
  scanPath: scanner.scan_path,
  connectionTimeoutSec: scanner.connection_timeout_sec,
  scanTimeoutSec: scanner.scan_timeout_sec,
});

const fileTooLargeResponse = async ({
  buffer,
  scanner,
  metadata,
  fileSizeBytes,
  fileHash,
  logEvent,
}) => {
  const { maxMb, tooLarge } = validateMaxFileSize(buffer, scanner);
  if (!tooLarge) return null;

  const reason = 'too_large';
  const message = `File exceeds maximum scan size (${maxMb} MB)`;
  const userMessage = `File is too large to scan (limit ${maxMb} MB). Transfer blocked.`;
  const eventId = logEvent ? await persistFileScanEvent({
    scanner,
    metadata,
    fileSizeBytes,
    fileHash,
    scanResult: 'scan_error',
    actionTaken: 'blocked',
    reason,
    userMessage,
    errorMessage: message,
    scanStatus: 'blocked',
  }) : null;

  return buildScanApiResponse({
    scanner,
    eventId,
    allowed: false,
    reason,
    scanResult: 'scan_error',
    actionTaken: 'blocked',
    httpStatus: 413,
    message,
    userMessage,
    scanStatus: 'blocked',
  });
};

const submitToSandbox = async ({
  buffer,
  scanner,
  metadata,
  fileSizeBytes,
  fileHash,
  logEvent,
}) => {
  const tooLarge = await fileTooLargeResponse({
    buffer,
    scanner,
    metadata,
    fileSizeBytes,
    fileHash,
    logEvent,
  });
  if (tooLarge) return tooLarge;

  try {
    const submission = await submitCapeFile(
      buffer,
      metadata.fileName || 'upload.bin',
      capeConfigFromScanner(scanner),
    );
    const sandboxStatus = submission.status || 'pending';
    const userMessage = 'File held while sandbox analysis is in progress.';
    const eventId = logEvent ? await persistFileScanEvent({
      scanner,
      metadata,
      fileSizeBytes,
      fileHash,
      scanResult: 'pending',
      actionTaken: null,
      reason: 'sandbox_queued',
      userMessage,
      scanResponse: {
        taskId: submission.taskId,
        status: sandboxStatus,
        statusCode: submission.statusCode,
      },
      scannerHttpStatus: submission.statusCode,
      scanStatus: 'sandbox_queued',
      sandboxTaskId: submission.taskId,
      sandboxStatus,
      expiresAt: new Date(Date.now() + scanner.scan_timeout_sec * 1000),
    }) : null;

    return buildScanApiResponse({
      scanner,
      eventId,
      allowed: false,
      reason: 'sandbox_queued',
      scanResult: 'pending',
      actionTaken: null,
      userMessage,
      httpStatus: 202,
      message: 'Sandbox analysis queued',
      terminal: false,
      scanStatus: 'sandbox_queued',
      pollAfterSeconds: 5,
      success: true,
    });
  } catch (error) {
    const policy = resolveScanErrorPolicy('escalate', error.message);
    const scanStatus = policy.actionTaken === 'pending_approval'
      ? 'pending_review'
      : (policy.allowed ? 'allowed' : 'blocked');
    const eventId = logEvent ? await persistFileScanEvent({
      scanner,
      metadata,
      fileSizeBytes,
      fileHash,
      scanResult: 'scan_error',
      actionTaken: policy.actionTaken,
      reason: 'sandbox_submission_error',
      userMessage: policy.userMessage,
      scanResponse: { error: error.message, statusCode: error.statusCode ?? null },
      scannerHttpStatus: error.statusCode ?? null,
      errorMessage: error.message,
      transferStatus: policy.allowed ? 'in_progress' : 'not_started',
      scanStatus,
    }) : null;

    return buildScanApiResponse({
      scanner,
      eventId,
      allowed: policy.allowed,
      reason: 'sandbox_submission_error',
      scanResult: 'scan_error',
      actionTaken: policy.actionTaken,
      userMessage: policy.userMessage,
      httpStatus: policy.httpStatus,
      message: policy.message,
      terminal: policy.actionTaken !== 'pending_approval',
      scanStatus,
      pollAfterSeconds: policy.actionTaken === 'pending_approval' ? 5 : undefined,
    });
  }
};


scannerService.auditTransfer = async (payload = {}) => {
  try {
    const metadata = sanitizeFileScanMetadata({
      fileName: payload.fileName,
      username: payload.username,
      sessionId: payload.sessionId,
      transferId: payload.transferId,
      direction: payload.direction || 'download',
      source: payload.sourcePath || payload.source,
      destination: payload.destinationPath || payload.destination,
      contentType: payload.contentType,
      connectionId: payload.connectionId,
      connectionName: payload.connectionName,
      assetHostname: payload.assetHostname,
      assetIp: payload.assetIp,
    });
    if (!metadata.direction) {
      metadata.direction = 'outbound';
    }
    const fileSizeBytes = Number.isFinite(Number(payload.fileSizeBytes))
      ? Number(payload.fileSizeBytes)
      : null;
    const eventId = await persistFileScanEvent({
      scanner: null,
      metadata,
      fileSizeBytes,
      fileHash: null,
      scanResult: 'cannot_inspect',
      actionTaken: 'skipped',
      reason: 'download_not_scanned',
      userMessage: 'Download logged without malware scan (outbound).',
      scanResponse: { auditOnly: true },
      transferStatus: 'completed',
      scanStatus: 'allowed',
    });
    return {
      status: 200,
      success: true,
      message: 'Outbound transfer logged',
      data: {
        eventId,
        terminal: true,
        allowed: true,
        scanStatus: 'allowed',
        actionTaken: 'skipped',
        reason: 'download_not_scanned',
        direction: metadata.direction,
      },
    };
  } catch (error) {
    console.error('[Scanner] auditTransfer error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.scanFileBuffer = async ({
  buffer,
  fileSizeBytes = null,
  metadata: rawMetadata = {},
  logEvent = true,
}) => {
  const metadata = sanitizeFileScanMetadata(rawMetadata);
  const actualSize = fileSizeBytes ?? buffer?.length ?? null;
  const fileHash = Buffer.isBuffer(buffer)
    ? createHash('sha256').update(buffer).digest('hex')
    : null;
  let scanner = null;
  let scanStartedAt = null;

  try {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      return { status: 400, success: false, message: 'Request body must contain file bytes' };
    }

    const [antimalwareScanner, sandboxScanner] = await Promise.all([
      resolveActiveScanner('antimalware'),
      resolveActiveScanner('sandbox'),
    ]);
    const route = selectScanRoute({
      fileName: metadata.fileName,
      hasAntimalware: Boolean(antimalwareScanner),
      hasSandbox: Boolean(sandboxScanner),
    });

    if (route === 'bypass') {
      const reason = antimalwareScanner || sandboxScanner
        ? 'antimalware_not_configured'
        : 'no_scanner_configured';
      const userMessage = reason === 'no_scanner_configured'
        ? 'No malware scanner is configured. Transfer allowed without scanning.'
        : 'Antimalware is not configured for this file type. Transfer allowed without scanning.';
      const eventId = logEvent ? await persistFileScanEvent({
        scanner: sandboxScanner,
        metadata,
        fileSizeBytes: actualSize,
        fileHash,
        scanResult: 'cannot_inspect',
        actionTaken: 'skipped',
        reason,
        userMessage,
        scanStatus: 'allowed',
        transferStatus: 'in_progress',
      }) : null;

      return buildScanApiResponse({
        scanner: sandboxScanner,
        eventId,
        allowed: true,
        reason,
        scanResult: 'cannot_inspect',
        actionTaken: 'skipped',
        message: 'Scan skipped',
        userMessage,
        scanStatus: 'allowed',
      });
    }

    if (route === 'sandbox') {
      return submitToSandbox({
        buffer,
        scanner: sandboxScanner,
        metadata,
        fileSizeBytes: actualSize,
        fileHash,
        logEvent,
      });
    }

    scanner = antimalwareScanner;
    const tooLarge = await fileTooLargeResponse({
      buffer,
      scanner,
      metadata,
      fileSizeBytes: actualSize,
      fileHash,
      logEvent,
    });
    if (tooLarge) return tooLarge;

    scanStartedAt = Date.now();
    const verdict = await scanBuffer(buffer, {
      serverEndpoint: scanner.server_endpoint,
      useTls: scanner.use_tls,
      scanPath: scanner.scan_path,
      scanTimeoutSec: scanner.scan_timeout_sec,
    });
    const scanDurationMs = Date.now() - scanStartedAt;

    const embeddedEicar = buffer.includes(EICAR_TEST_SIGNATURE);
    const infected = Boolean(verdict.infected) || embeddedEicar;
    const threat = verdict.threat || (embeddedEicar ? 'EICAR-Test-File' : null);
    if (!infected && !isAntimalwareCovered(metadata.fileName)) {
      if (sandboxScanner) {
        return submitToSandbox({
          buffer,
          scanner: sandboxScanner,
          metadata,
          fileSizeBytes: actualSize,
          fileHash,
          logEvent,
        });
      }

      const userMessage = 'Antimalware found no threat; sandbox is not configured. Transfer allowed.';
      const eventId = logEvent ? await persistFileScanEvent({
        scanner,
        metadata,
        fileSizeBytes: actualSize,
        fileHash,
        scanResult: 'clean',
        actionTaken: 'skipped',
        reason: 'sandbox_not_configured',
        userMessage,
        scanResponse: verdict.raw,
        scanDurationMs,
        scannerHttpStatus: verdict.statusCode,
        transferStatus: 'in_progress',
        scanStatus: 'allowed',
      }) : null;

      return buildScanApiResponse({
        scanner,
        eventId,
        allowed: true,
        reason: 'sandbox_not_configured',
        scanResult: 'clean',
        actionTaken: 'skipped',
        userMessage,
        message: 'Antimalware scan clean; sandbox unavailable',
        scanStatus: 'allowed',
      });
    }

    const scanResult = infected ? 'malicious' : 'clean';
    const malwarePolicy = infected
      ? resolveMalwareActionPolicy(scanner.malware_action || 'block', { threat })
      : {
        allowed: true,
        actionTaken: 'allowed',
        httpStatus: 200,
        terminal: true,
        scanStatus: 'allowed',
        userMessage: 'File is clean. Transfer allowed.',
        message: 'File is clean',
      };
    const reason = infected ? 'malicious' : 'clean';

    const eventId = logEvent ? await persistFileScanEvent({
      scanner,
      metadata,
      fileSizeBytes: actualSize,
      fileHash,
      scanResult,
      threat,
      actionTaken: malwarePolicy.actionTaken,
      reason,
      userMessage: malwarePolicy.userMessage,
      scanResponse: embeddedEicar
        ? { ...verdict.raw, pamSignatureDetection: 'EICAR-Test-File' }
        : verdict.raw,
      scanDurationMs,
      scannerHttpStatus: verdict.statusCode,
      transferStatus: malwarePolicy.allowed ? 'in_progress' : 'not_started',
      scanStatus: malwarePolicy.scanStatus,
      expiresAt: malwarePolicy.scanStatus === 'pending_review'
        ? fileScanReviewExpiresAt()
        : null,
    }) : null;

    return buildScanApiResponse({
      scanner,
      eventId,
      allowed: malwarePolicy.allowed,
      reason,
      scanResult,
      actionTaken: malwarePolicy.actionTaken,
      userMessage: malwarePolicy.userMessage,
      message: malwarePolicy.message,
      threat,
      infected,
      httpStatus: malwarePolicy.httpStatus,
      terminal: malwarePolicy.terminal,
      scanStatus: malwarePolicy.scanStatus,
      pollAfterSeconds: malwarePolicy.pollAfterSeconds,
      success: true,
    });
  } catch (error) {
    console.error('[Scanner] scan error:', error);

    if (!scanner) {
      try {
        scanner = await resolveActiveScanner();
      } catch {
        // The policy defaults to fail-closed when scanner resolution also fails.
      }
    }

    const policy = resolveScanErrorPolicy('escalate', error.message);
    const eventId = logEvent ? await persistFileScanEvent({
      scanner,
      metadata,
      fileSizeBytes: actualSize,
      fileHash,
      scanResult: 'scan_error',
      actionTaken: policy.actionTaken,
      reason: 'scan_error',
      userMessage: policy.userMessage,
      scanResponse: { error: error.message },
      scanDurationMs: scanStartedAt ? Date.now() - scanStartedAt : null,
      scannerHttpStatus: error.statusCode ?? null,
      errorMessage: error.message,
      transferStatus: policy.allowed ? 'in_progress' : 'not_started',
      scanStatus: policy.actionTaken === 'pending_approval'
        ? 'pending_review'
        : (policy.allowed ? 'allowed' : 'blocked'),
    }).catch((logError) => {
      console.error('[Scanner] scan error log failed:', logError);
      return null;
    }) : null;

    return buildScanApiResponse({
      scanner,
      eventId,
      allowed: policy.allowed,
      reason: 'scan_error',
      scanResult: 'scan_error',
      actionTaken: policy.actionTaken,
      userMessage: policy.userMessage,
      httpStatus: policy.httpStatus,
      message: policy.message,
      terminal: policy.actionTaken !== 'pending_approval',
      scanStatus: policy.actionTaken === 'pending_approval'
        ? 'pending_review'
        : (policy.allowed ? 'allowed' : 'blocked'),
    });
  }
};

const TERMINAL_SCAN_STATUSES = new Set([
  'allowed', 'blocked', 'approved', 'rejected', 'expired', 'bypassed', 'scan_error',
]);

const compactSandboxSummary = (verdict, taskId) => ({
  taskId,
  score: verdict.score,
  threat: verdict.threat,
  reason: verdict.reason,
  signals: verdict.signals,
  file: verdict.file,
  duration: verdict.duration,
  platform: verdict.platform,
});

const sandboxDecisionFromVerdict = (verdict, malwareAction) => {
  if (verdict.scanResult === 'clean'
    || verdict.scanResult === 'suspicious') {
    return {
      scanStatus: 'allowed',
      actionTaken: 'allowed',
      reason: verdict.scanResult === 'suspicious' ? 'cape_suspicious_allowed' : 'cape_clean',
      userMessage: verdict.scanResult === 'suspicious'
        ? `Sandbox classified the file as suspicious (score ${verdict.score}) but below the malicious block threshold. Transfer allowed.`
        : 'Sandbox analysis complete. File is clean. Transfer allowed.',
      transferStatus: 'in_progress',
    };
  }

  const threatBit = verdict.threat ? `: ${verdict.threat}` : '';
  const reason = verdict.scanResult === 'scan_error'
    ? 'cape_incomplete'
    : verdict.scanResult === 'suspicious'
      ? 'cape_suspicious'
      : 'cape_malicious';
  if (malwareAction === 'allow') {
    return {
      scanStatus: 'allowed',
      actionTaken: 'allowed',
      reason,
      userMessage: `Sandbox detected a threat${threatBit}. Transfer allowed by administrator policy.`,
      transferStatus: 'in_progress',
    };
  }
  if (malwareAction === 'review' || verdict.scanResult === 'suspicious' || verdict.action === 'review') {
    return {
      scanStatus: 'pending_review',
      actionTaken: 'pending_approval',
      reason,
      userMessage: verdict.scanResult === 'suspicious'
        ? 'Sandbox analysis requires administrator approval before transfer.'
        : `Sandbox detected a threat${threatBit}. Waiting for administrator approval before transfer.`,
      transferStatus: 'not_started',
    };
  }
  return {
    scanStatus: 'blocked',
    actionTaken: 'blocked',
    reason,
    userMessage: `Sandbox detected malware${threatBit}. Transfer blocked.`,
    transferStatus: 'not_started',
  };
};

const persistSandboxEventUpdate = async (id, fields) => {
  const values = [
    id,
    fields.scanStatus,
    fields.scanResult ?? null,
    fields.actionTaken ?? null,
    fields.reason ?? null,
    fields.userMessage ?? null,
    fields.threat ?? null,
    fields.sandboxStatus ?? null,
    fields.sandboxScore ?? null,
    fields.sandboxSummary ? JSON.stringify(fields.sandboxSummary) : null,
    fields.errorMessage ?? null,
    fields.transferStatus ?? null,
  ];
  const expiresClause = fields.expiresAt !== undefined
    ? `, expires_at = $${values.length + 1}`
    : '';
  if (fields.expiresAt !== undefined) {
    values.push(fields.expiresAt);
  }

  const result = await query(
    `UPDATE file_scan_events SET
      scan_status = $2,
      scan_result = COALESCE($3, scan_result),
      action_taken = COALESCE($4, action_taken),
      decision_reason = COALESCE($5, decision_reason),
      user_message = COALESCE($6, user_message),
      threat_name = COALESCE($7, threat_name),
      sandbox_status = COALESCE($8, sandbox_status),
      sandbox_score = COALESCE($9, sandbox_score),
      sandbox_summary = COALESCE($10::jsonb, sandbox_summary),
      error_message = COALESCE($11, error_message),
      transfer_status = COALESCE($12::varchar, transfer_status)${expiresClause},
      updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id`,
    values,
    { isWrite: true },
  );
  return result.rows[0]?.id ?? null;
};

const applySandboxFailure = async (event, errorMessage) => {
  const failureAction = event.failure_action
    || event.policy_snapshot?.failureAction
    || 'block';
  const policy = resolveScanErrorPolicy('escalate', errorMessage);
  const scanStatus = policy.actionTaken === 'pending_approval'
    ? 'pending_review'
    : (policy.allowed ? 'allowed' : 'blocked');
  await persistSandboxEventUpdate(event.id, {
    scanStatus,
    scanResult: 'scan_error',
    actionTaken: policy.actionTaken,
    reason: 'cape_failed',
    userMessage: policy.userMessage,
    sandboxStatus: event.sandbox_status || 'failed',
    errorMessage,
    transferStatus: policy.allowed ? 'in_progress' : 'not_started',
    ...(scanStatus === 'pending_review'
      ? { expiresAt: fileScanReviewExpiresAt() }
      : { expiresAt: null }),
  });
  if (scanStatus === 'pending_review') {
    recordReviewHistoryPending(event.id).catch((err) => {
      console.error('[Scanner] recordReviewHistoryPending failed:', err.message);
    });
  }
};

const processQueuedSandboxEvent = async (event) => {
  if (event.expires_at && new Date(event.expires_at).getTime() <= Date.now()) {
    await applySandboxFailure(event, 'Sandbox analysis timed out');
    return;
  }

  if (!event.sandbox_task_id || !event.server_endpoint) {
    await applySandboxFailure(event, 'Sandbox scanner is no longer configured');
    return;
  }

  const config = capeConfigFromScanner({
    server_endpoint: event.server_endpoint,
    use_tls: event.use_tls,
    scan_path: event.scan_path,
    connection_timeout_sec: event.connection_timeout_sec,
    scan_timeout_sec: event.scan_timeout_sec,
  });

  const task = await getCapeTask(event.sandbox_task_id, config);
  const capeStatus = getCapeTaskStatus(task.body);

  if (!capeStatus) {
    return;
  }

  if (capeStatus === 'reported') {
    const report = await getCapeReport(event.sandbox_task_id, config);
    const verdict = verdictFromCapeReport(report.body);
    const malwareAction = event.malware_action
      || event.policy_snapshot?.malwareAction
      || 'block';
    const decision = sandboxDecisionFromVerdict(verdict, malwareAction);
    const expiresAt = decision.scanStatus === 'pending_review'
      ? fileScanReviewExpiresAt()
      : null;
    await persistSandboxEventUpdate(event.id, {
      ...decision,
      scanResult: verdict.scanResult,
      threat: verdict.threat,
      sandboxStatus: 'reported',
      sandboxScore: verdict.score,
      sandboxSummary: compactSandboxSummary(verdict, event.sandbox_task_id),
      expiresAt,
    });
    if (decision.scanStatus === 'pending_review') {
      recordReviewHistoryPending(event.id).catch((err) => {
        console.error('[Scanner] recordReviewHistoryPending failed:', err.message);
      });
    }
    return;
  }

  if (capeStatus.startsWith('failed') || capeStatus === 'failed') {
    await applySandboxFailure(event, `CAPE task ${capeStatus}`);
    return;
  }

  await persistSandboxEventUpdate(event.id, {
    scanStatus: 'sandbox_running',
    sandboxStatus: capeStatus,
    userMessage: 'Sandbox analysis is running. Please wait.',
  });
};

scannerService.processSandboxScanBatch = async () => {
  const expired = await query(
    `UPDATE file_scan_events SET
      scan_status = 'expired',
      transfer_status = 'expired',
      action_taken = COALESCE(action_taken, 'blocked'),
      decision_reason = 'expired',
      user_message = 'Session closed. Review window ended or connection ended.',
      cancelled_at = CURRENT_TIMESTAMP,
      transfer_completed_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
     WHERE scan_status = 'pending_review'
       AND expires_at IS NOT NULL
       AND expires_at < CURRENT_TIMESTAMP
     RETURNING id`,
    [],
    { isWrite: true },
  );
  if (expired.rows.length > 0) {
    const ids = expired.rows.map((r) => r.id);
    await query(
      `UPDATE file_review_history SET
        review_status = 'expired',
        decided_at = COALESCE(decided_at, CURRENT_TIMESTAMP),
        updated_at = CURRENT_TIMESTAMP
       WHERE file_scan_event_id = ANY($1::bigint[])`,
      [ids],
      { isWrite: true },
    );
  }

  const due = await query(
    `SELECT e.id, e.sandbox_task_id, e.scan_status, e.sandbox_status, e.expires_at,
            e.scanner_id, e.policy_snapshot, e.user_message,
            s.server_endpoint, s.use_tls, s.scan_path,
            s.connection_timeout_sec, s.scan_timeout_sec,
            COALESCE(s.failure_action, e.policy_snapshot->>'failureAction', 'block') AS failure_action,
            COALESCE(s.malware_action, e.policy_snapshot->>'malwareAction', 'block') AS malware_action
     FROM file_scan_events e
     LEFT JOIN scanner_configurations s ON s.id = e.scanner_id
     WHERE e.scan_status IN ('sandbox_queued', 'sandbox_running')
     ORDER BY e.updated_at ASC
     LIMIT 20`,
    [],
    { isWrite: false },
  );

  for (const event of due.rows) {
    try {
      await processQueuedSandboxEvent(event);
    } catch (error) {
      console.error(`[Scanner] sandbox poll failed for event ${event.id}:`, error.message);
    }
  }
};

scannerService.getFileScanEventStatus = async (id) => {
  try {
    const result = await query(
      `SELECT id, scan_status, action_taken, scan_result, user_message, error_message,
              expires_at, transfer_status, decision_reason
       FROM file_scan_events WHERE id = $1`,
      [id],
      { isWrite: false },
    );
    if (result.rows.length === 0) {
      return { status: 404, success: false, message: 'File scan event not found' };
    }

    const row = result.rows[0];
    const scanStatus = row.scan_status;
    const transferStatus = row.transfer_status;
    const terminal = TERMINAL_SCAN_STATUSES.has(scanStatus)
      || transferStatus === 'completed'
      || transferStatus === 'failed'
      || transferStatus === 'expired';
    const allowed = (scanStatus === 'allowed' || scanStatus === 'approved')
      && transferStatus !== 'failed'
      && transferStatus !== 'expired'
      && !['blocked', 'rejected', 'expired'].includes(scanStatus);
    const statusMessage = transferStatus === 'failed'
      ? (row.error_message || row.user_message)
      : row.user_message;

    return {
      status: 200,
      success: true,
      message: 'File scan status retrieved',
      data: {
        eventId: row.id,
        terminal,
        scanStatus,
        allowed,
        actionTaken: row.action_taken,
        scanResult: row.scan_result,
        userMessage: statusMessage,
        expiresAt: row.expires_at,
        transferStatus,
        ...(terminal ? {} : { pollAfterSeconds: 5 }),
      },
    };
  } catch (error) {
    console.error('[Scanner] getFileScanEventStatus error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.reviewFileScanEvent = async (id, payload = {}, actor = {}) => {
  try {
    const decision = String(payload.decision || '').trim().toLowerCase();
    if (!['approve', 'reject'].includes(decision)) {
      return { status: 400, success: false, message: 'decision must be approve or reject' };
    }

    const existing = await query(
      `SELECT id, scan_status, transfer_status, decision_reason, error_message
       FROM file_scan_events WHERE id = $1`,
      [id],
      { isWrite: false },
    );
    if (existing.rows.length === 0) {
      return { status: 404, success: false, message: 'File scan event not found' };
    }
    const row = existing.rows[0];
    if (row.decision_reason === 'cancelled_by_user'
      || isUserCancelledOutcomeMessage(row.error_message)) {
      return {
        status: 409,
        success: false,
        message: 'The user cancelled this transfer. It is no longer available for review.',
      };
    }
    if (row.transfer_status === 'failed') {
      return {
        status: 409,
        success: false,
        message: 'This transfer failed or was cancelled. It is no longer available for review.',
      };
    }
    if (row.scan_status === 'expired' || row.transfer_status === 'expired') {
      return {
        status: 409,
        success: false,
        message: 'This session is closed. The file is no longer available for review.',
      };
    }
    if (row.scan_status !== 'pending_review') {
      return { status: 409, success: false, message: 'File is not waiting for administrator review' };
    }

    const approved = decision === 'approve';
    const comment = payload.comment ? String(payload.comment).slice(0, 2000) : null;
    const reviewedBy = actor.username || 'unknown';
    const result = await query(
      `UPDATE file_scan_events SET
        scan_status = $2,
        action_taken = $3,
        decision_reason = $2,
        user_message = $4,
        reviewed_by = $5,
        review_comment = $6,
        review_decided_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND scan_status = 'pending_review'
       RETURNING id, scan_status, action_taken, reviewed_by, review_decided_at`,
      [
        id,
        approved ? 'approved' : 'rejected',
        approved ? 'allowed' : 'blocked',
        approved
          ? 'Administrator approved the file. Transfer will continue.'
          : 'Administrator rejected the file. Transfer blocked.',
        reviewedBy,
        comment,
      ],
      { isWrite: true },
    );

    if (result.rows.length === 0) {
      return { status: 409, success: false, message: 'File is not waiting for administrator review' };
    }

    await updateReviewHistoryByEventId(id, approved ? 'approved' : 'rejected', {
      reviewedBy,
      reviewComment: comment,
      decisionReason: approved ? 'approved' : 'rejected',
    });

    return {
      status: 200,
      success: true,
      message: approved ? 'File approved' : 'File rejected',
      data: {
        eventId: result.rows[0].id,
        scanStatus: result.rows[0].scan_status,
        actionTaken: result.rows[0].action_taken,
        reviewedBy: result.rows[0].reviewed_by,
        reviewDecidedAt: result.rows[0].review_decided_at,
      },
    };
  } catch (error) {
    console.error('[Scanner] reviewFileScanEvent error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

scannerService.updateFileScanEventOutcome = async (id, payload = {}) => {
  try {
    const status = normalizeTransferStatus(payload.status);
    if (!status || status === 'in_progress') {
      return {
        status: 400,
        success: false,
        message: 'status must be completed, failed, or expired',
      };
    }

    const errorMessage = payload.errorMessage ? String(payload.errorMessage).slice(0, 2000) : null;
    const userCancel = isUserCancelledOutcomeMessage(errorMessage);
    const failedSql = userCancel
      ? `UPDATE file_scan_events SET
            transfer_status = 'failed',
            transfer_completed_at = CURRENT_TIMESTAMP,
            error_message = COALESCE($2, error_message),
            cancelled_at = COALESCE(cancelled_at, CURRENT_TIMESTAMP),
            scan_status = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running')
              THEN 'blocked'
              ELSE scan_status
            END,
            action_taken = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running')
                OR action_taken = 'pending_approval'
              THEN 'blocked'
              ELSE action_taken
            END,
            decision_reason = 'cancelled_by_user',
            user_message = COALESCE($2, 'Transfer cancelled by user.'),
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, transfer_status, transfer_completed_at, scan_status, decision_reason`
      : `UPDATE file_scan_events SET
            transfer_status = 'failed',
            transfer_completed_at = CURRENT_TIMESTAMP,
            error_message = COALESCE($2, error_message),
            cancelled_at = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running')
                OR action_taken = 'pending_approval'
              THEN COALESCE(cancelled_at, CURRENT_TIMESTAMP)
              ELSE cancelled_at
            END,
            scan_status = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running') THEN 'blocked'
              WHEN action_taken = 'pending_approval'
                AND scan_status NOT IN ('approved', 'allowed', 'blocked', 'rejected', 'expired')
              THEN 'blocked'
              ELSE scan_status
            END,
            action_taken = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running') THEN 'blocked'
              WHEN action_taken = 'pending_approval'
                AND scan_status NOT IN ('approved', 'allowed', 'blocked', 'rejected', 'expired')
              THEN 'blocked'
              ELSE action_taken
            END,
            decision_reason = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running')
                OR action_taken = 'pending_approval'
              THEN COALESCE(decision_reason, 'transfer_failed')
              ELSE decision_reason
            END,
            user_message = CASE
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running')
                OR action_taken = 'pending_approval'
              THEN COALESCE($2, user_message)
              ELSE user_message
            END,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, transfer_status, transfer_completed_at, scan_status, decision_reason`;
    // failed/expired SQL must use $1/$2 only — never skip $2 (pg: could not determine data type of parameter $2)
    const result = await query(
      status === 'expired'
        ? `UPDATE file_scan_events SET
            scan_status = CASE
              WHEN transfer_status IN ('completed', 'failed') THEN scan_status
              ELSE 'expired'
            END,
            transfer_status = CASE
              WHEN transfer_status IN ('completed', 'failed') THEN transfer_status
              ELSE 'expired'
            END,
            cancelled_at = COALESCE(cancelled_at, CURRENT_TIMESTAMP),
            transfer_completed_at = COALESCE(transfer_completed_at, CURRENT_TIMESTAMP),
            decision_reason = CASE
              WHEN transfer_status IN ('completed', 'failed') THEN decision_reason
              ELSE 'expired'
            END,
            action_taken = CASE
              WHEN transfer_status IN ('completed', 'failed') THEN action_taken
              WHEN scan_status IN ('pending_review', 'sandbox_queued', 'sandbox_running')
                OR action_taken = 'pending_approval' THEN 'blocked'
              ELSE action_taken
            END,
            user_message = CASE
              WHEN transfer_status IN ('completed', 'failed') THEN user_message
              ELSE COALESCE($2, 'Session closed. This file is no longer available for review.')
            END,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, transfer_status, transfer_completed_at, scan_status, cancelled_at`
        : status === 'failed'
          ? failedSql
          : `UPDATE file_scan_events SET
            transfer_status = $2::varchar,
            transfer_completed_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, transfer_status, transfer_completed_at`,
      status === 'expired'
        ? [id, errorMessage]
        : status === 'failed'
          ? [id, errorMessage]
          : [id, status, errorMessage],
      { isWrite: true },
    );

    if (result.rows.length === 0) {
      return { status: 404, success: false, message: 'File scan event not found' };
    }

    if (userCancel) {
      await updateReviewHistoryByEventId(id, 'cancelled', {
        decisionReason: 'cancelled_by_user',
      });
    } else if (status === 'expired') {
      await updateReviewHistoryByEventId(id, 'expired', { decisionReason: 'expired' });
    }

    return {
      status: 200,
      success: true,
      message: 'Transfer outcome recorded',
      data: {
        id: result.rows[0].id,
        transferStatus: result.rows[0].transfer_status,
        transferCompletedAt: result.rows[0].transfer_completed_at,
      },
    };
  } catch (error) {
    console.error('[Scanner] updateFileScanEventOutcome error:', error);
    return { status: 500, success: false, message: error.message };
  }
};

const formatBytes = (bytes) => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const policySnapshotFields = (snapshot) => {
  const policy = snapshot && typeof snapshot === 'object' ? snapshot : {};
  return {
    malwarePolicy: policy.malwareAction ?? policy.malware_action ?? null,
    failurePolicy: policy.failureAction ?? policy.failure_action ?? null,
  };
};

const formatFileScanEvent = (row) => {
  const cancelledByUser = isTransferCancelledByUser({
    decision_reason: row.decision_reason,
    error_message: row.error_message,
    user_message: row.user_message,
  });
  const transferStatus = cancelledByUser
    && (!row.transfer_status || row.transfer_status === 'not_started')
    ? 'failed'
    : row.transfer_status;

  return {
    id: row.id,
    timestamp: row.scanned_at,
    updatedAt: row.updated_at,
    fileName: row.file_name || '-',
    fileExtension: row.file_name?.includes('.')
      ? row.file_name.split('.').pop().toLowerCase()
      : null,
    fileSize: formatBytes(row.file_size_bytes),
    fileSizeBytes: row.file_size_bytes,
    user: row.username || '-',
    source: normalizeTransferPath(row.source) || '-',
    destination: normalizeTransferPath(row.destination) || '-',
    direction: row.direction || null,
    scanner: row.scanner_name || '-',
    scannerType: row.scanner_type || null,
    scanResult: row.scan_result,
    action: row.action_taken,
    reason: row.decision_reason,
    userMessage: row.user_message,
    threat: row.threat_name,
    sessionId: row.session_id || '-',
    transferId: row.transfer_id,
    connectionId: row.connection_id,
    connectionName: row.connection_name,
    assetHostname: row.asset_hostname,
    assetIp: row.asset_ip,
    contentType: row.content_type,
    hash: row.file_hash || '-',
    scanDurationMs: row.scan_duration_ms,
    scannerHttpStatus: row.scanner_http_status,
    errorMessage: row.error_message,
    transferStatus,
    transferLabel: resolveTransferDisplayLabel({
      ...row,
      transfer_status: transferStatus,
    }),
    transferCompletedAt: row.transfer_completed_at,
    scanStatus: row.scan_status,
    sandboxTaskId: row.sandbox_task_id,
    sandboxStatus: row.sandbox_status,
    sandboxScore: row.sandbox_score,
    sandboxSummary: row.sandbox_summary,
    reviewedBy: row.reviewed_by,
    reviewComment: row.review_comment,
    reviewDecidedAt: row.review_decided_at,
    expiresAt: row.expires_at,
    ...policySnapshotFields(row.policy_snapshot),
  };
};

const REVIEW_STATUS_TO_SCAN = {
  pending: 'pending_review',
  approved: 'approved',
  rejected: 'rejected',
  expired: 'expired',
  cancelled: 'expired',
};

const formatFileScanEventFromReviewHistory = (row) => {
  const base = formatFileScanEvent(row);
  const reviewStatus = row.review_status;
  if (reviewStatus) {
    base.scanStatus = REVIEW_STATUS_TO_SCAN[reviewStatus] || base.scanStatus;
    if (reviewStatus === 'cancelled') {
      base.reason = 'cancelled_by_user';
    }
  }
  if (row.review_submitted_at) {
    base.timestamp = row.review_submitted_at;
  }
  if (row.history_reviewed_by) {
    base.reviewedBy = row.history_reviewed_by;
  }
  if (row.history_review_comment) {
    base.reviewComment = row.history_review_comment;
  }
  if (row.history_decided_at) {
    base.reviewDecidedAt = row.history_decided_at;
  }
  base.reviewHistoryId = row.review_history_id;
  base.reviewHistoryStatus = reviewStatus;
  return base;
};

const listFileReviewHistoryEvents = async (queryParams = {}) => {
  const { page, limit, offset } = parseFileScanPagination(queryParams);
  const { where, values } = buildReviewHistoryListWhere(queryParams);
  const idx = values.length + 1;

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM file_review_history h
     INNER JOIN file_scan_events e ON e.id = h.file_scan_event_id
     ${where}`,
    values,
    { isWrite: false },
  );

  const result = await query(
    `SELECT e.*, s.name AS scanner_name, s.scanner_type,
            h.id AS review_history_id,
            h.review_status,
            h.submitted_at AS review_submitted_at,
            h.decided_at AS history_decided_at,
            h.reviewed_by AS history_reviewed_by,
            h.review_comment AS history_review_comment
     FROM file_review_history h
     INNER JOIN file_scan_events e ON e.id = h.file_scan_event_id
     LEFT JOIN scanner_configurations s ON s.id = e.scanner_id
     ${where}
     ORDER BY h.submitted_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    [...values, limit, offset],
    { isWrite: false },
  );

  const total = countResult.rows[0]?.total ?? 0;
  return {
    status: 200,
    success: true,
    message: 'File review history retrieved successfully',
    data: result.rows.map(formatFileScanEventFromReviewHistory),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

scannerService.listFileScanEvents = async (queryParams = {}) => {
  try {
    if (isReviewQueueRequest(queryParams)) {
      return listFileReviewHistoryEvents(queryParams);
    }

    const {
      page,
      limit,
      offset,
    } = parseFileScanPagination(queryParams);

    const {
      where,
      values,
    } = buildFileScanEventListWhere(queryParams);

    const idx = values.length + 1;

    const countResult = await query(
      `SELECT
        COUNT(*)::int AS total
       FROM file_scan_events e
       ${where}`,
      values,
      { isWrite: false },
    );

    const result = await query(
      `SELECT
        e.*,
        s.name AS scanner_name,
        s.scanner_type
       FROM file_scan_events e
       LEFT JOIN scanner_configurations s
         ON s.id = e.scanner_id
       ${where}
       ORDER BY e.scanned_at DESC
       LIMIT $${idx}
       OFFSET $${idx + 1}`,
      [
        ...values,
        limit,
        offset,
      ],
      { isWrite: false },
    );

    const total = countResult.rows[0]?.total ?? 0;

    return {
      status: 200,
      success: true,
      message: 'File scan events retrieved successfully',
      data: result.rows.map(formatFileScanEvent),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error(
      '[Scanner] listFileScanEvents error:',
      error,
    );

    return {
      status: 500,
      success: false,
      message: error.message,
    };
  }
};


scannerService.getFileScanEventStats = async (queryParams = {}) => {
  try {
    const fixedWindowDays = 30;

    const result = await query(
      `SELECT
        COUNT(*) FILTER (
          WHERE e.action_taken = 'blocked'
            AND e.decision_reason IS DISTINCT FROM 'cancelled_by_user'
        )::int AS blocked,

        COUNT(*) FILTER (
          WHERE e.scan_result = 'malicious'
        )::int AS malicious,

        COUNT(*) FILTER (
          WHERE e.scan_status = 'pending_review'
        )::int AS pending_review,

        COUNT(*) FILTER (
          WHERE e.action_taken = 'allowed'
        )::int AS allowed,

        COUNT(*) FILTER (
          WHERE e.action_taken = 'skipped'
        )::int AS skipped,

        COUNT(*)::int AS total

      FROM file_scan_events e
      WHERE e.scanned_at >= NOW() - INTERVAL '${fixedWindowDays} days'`,
      [],
      { isWrite: false },
    );

    const row = result.rows[0] || {};

    return {
      status: 200,
      success: true,
      message: 'File scan stats retrieved successfully',
      data: {
        malicious: row.malicious ?? 0,
        pendingReview: row.pending_review ?? 0,
        allowed: row.allowed ?? 0,
        blocked: row.blocked ?? 0,
        skipped: row.skipped ?? 0,
        total: row.total ?? 0,
      },
    };
  } catch (error) {
    console.error(
      '[Scanner] getFileScanEventStats error:',
      error,
    );

    return {
      status: 500,
      success: false,
      message: error.message,
    };
  }
};

