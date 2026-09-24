import {
  buildExportResponse,
  intervalQuery,
  limitQuery,
  openApiJsonResponse,
  openApiPathParameter,
  openApiQueryParameter,
  openApiRequestBody,
  pageQuery,
  searchQuery,
  tbpamTokenSecurity,
  xApiKeySecurity,
} from '../common.js';

const scannerIdParam = openApiPathParameter('id', 'Scanner configuration id.', {
  type: 'integer',
});

const eventIdParam = openApiPathParameter('id', 'File scan event id.', {
  type: 'integer',
});

const fileScanEventListQueries = [
  pageQuery,
  limitQuery,
  searchQuery,
  intervalQuery,
  openApiQueryParameter('scanResult', 'Filter by scan_result (clean, malicious, suspicious, scan_error, cannot_inspect, blocked_encrypted).'),
  openApiQueryParameter('direction', 'Filter by direction (inbound, outbound).'),
  openApiQueryParameter('action', 'Filter by action_taken (allowed, blocked, pending_approval, skipped).'),
  openApiQueryParameter('scanStatus', 'Filter by exact scan_status.'),
  openApiQueryParameter(
    'forReview',
    'When `true`, `1`, or `yes`, return the File Review queue (pending, approved, rejected, expired).',
  ),
];

const scanTransferHeaders = [
  {
    in: 'header',
    name: 'X-File-Name',
    required: false,
    schema: { type: 'string' },
    description: 'Original file name.',
  },
  {
    in: 'header',
    name: 'X-Username',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Session-Id',
    required: false,
    schema: { type: 'string' },
    description: 'Guacamole session id (hold directory key).',
  },
  {
    in: 'header',
    name: 'X-Transfer-Id',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Transfer-Direction',
    required: false,
    schema: { type: 'string', enum: ['upload', 'download'] },
  },
  {
    in: 'header',
    name: 'X-Source-Path',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Destination-Path',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Connection-Id',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Connection-Name',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Asset-Hostname',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-Asset-Ip',
    required: false,
    schema: { type: 'string' },
  },
  {
    in: 'header',
    name: 'X-File-Content-Type',
    required: false,
    schema: { type: 'string' },
  },
];

export const scannersSwaggerDocs = {
  tags: [
    {
      name: 'Malware Scanners',
      description:
        'Antimalware and sandbox (CAPE) scanner configuration, health checks, and admin APIs.',
    },
    {
      name: 'File Scan Events',
      description:
        'SFTP file scan audit, File Activity Log, File Review, and tbpam-core integration (scan, status, outcome, download audit).',
    },
  ],
  schemas: {
    ScannerConfigurationRequest: {
      type: 'object',
      required: ['name', 'serverEndpoint'],
      properties: {
        name: { type: 'string', example: 'Production ClamAV' },
        scannerType: {
          type: 'string',
          enum: ['antimalware', 'sandbox'],
          default: 'antimalware',
        },
        serverEndpoint: {
          type: 'string',
          example: 'https://192.168.0.236:8088',
        },
        status: { type: 'string', enum: ['active', 'inactive'], default: 'active' },
        connectionTimeoutSec: { type: 'integer', example: 30 },
        scanTimeoutSec: { type: 'integer', example: 300 },
        maxFileSizeMb: { type: 'integer', example: 1024 },
        malwareAction: {
          type: 'string',
          enum: ['block', 'review', 'allow'],
          description: 'On malware detected.',
        },
        failureAction: {
          type: 'string',
          enum: ['block', 'escalate', 'allow'],
          description: 'On scan failure (UI may hide; server default escalate).',
        },
        scanPath: { type: 'string' },
        healthPath: { type: 'string' },
        authentication: {
          type: 'string',
          enum: ['none', 'api_key', 'credentials'],
        },
      },
    },
    ScannerEndpointProbeRequest: {
      type: 'object',
      required: ['serverEndpoint', 'scannerType'],
      properties: {
        serverEndpoint: { type: 'string' },
        scannerType: { type: 'string', enum: ['antimalware', 'sandbox'] },
        scanPath: { type: 'string' },
        healthPath: { type: 'string' },
        connectionTimeoutSec: { type: 'integer' },
        scanTimeoutSec: { type: 'integer' },
      },
    },
    FileScanReviewRequest: {
      type: 'object',
      required: ['decision'],
      properties: {
        decision: { type: 'string', enum: ['approve', 'reject'] },
        comment: { type: 'string', maxLength: 2000 },
      },
    },
    FileScanOutcomeRequest: {
      type: 'object',
      required: ['status'],
      properties: {
        status: {
          type: 'string',
          enum: ['completed', 'failed', 'expired'],
        },
        errorMessage: { type: 'string', maxLength: 2000 },
      },
    },
    FileScanAuditRequest: {
      type: 'object',
      description: 'Outbound SFTP download metadata (no file bytes).',
      properties: {
        fileName: { type: 'string' },
        username: { type: 'string' },
        sessionId: { type: 'string' },
        transferId: { type: 'string' },
        direction: { type: 'string', example: 'download' },
        sourcePath: { type: 'string' },
        destinationPath: { type: 'string' },
        fileSizeBytes: { type: 'integer' },
        connectionId: { type: 'string' },
        connectionName: { type: 'string' },
        assetHostname: { type: 'string' },
        assetIp: { type: 'string' },
        contentType: { type: 'string' },
      },
    },
    FileScanDecisionData: {
      type: 'object',
      properties: {
        eventId: { type: 'integer' },
        terminal: { type: 'boolean' },
        allowed: { type: 'boolean' },
        scanStatus: { type: 'string' },
        scanResult: { type: 'string' },
        actionTaken: { type: 'string' },
        userMessage: { type: 'string' },
        pollAfterSeconds: { type: 'integer' },
        reason: { type: 'string' },
      },
    },
  },
  paths: {
    '/scanners': {
      get: {
        tags: ['Malware Scanners'],
        summary: 'List scanner configurations',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Scanners retrieved successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/ScannerConfigurationRequest' },
            },
          ),
        },
      },
      post: {
        tags: ['Malware Scanners'],
        summary: 'Create a scanner configuration',
        description:
          'At most one active configuration per scanner type. Health check runs before save.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/ScannerConfigurationRequest',
          'New scanner configuration.',
        ),
        responses: {
          201: openApiJsonResponse('Scanner added successfully'),
          409: openApiJsonResponse('Scanner type already configured'),
          502: openApiJsonResponse('Scanner endpoint unhealthy'),
        },
      },
    },
    '/scanners/check-endpoint': {
      post: {
        tags: ['Malware Scanners'],
        summary: 'Probe a scanner endpoint without saving',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/ScannerEndpointProbeRequest',
          'Endpoint probe payload.',
        ),
        responses: {
          200: openApiJsonResponse('Endpoint is reachable'),
          503: openApiJsonResponse('Endpoint unhealthy'),
        },
      },
    },
    '/scanners/{id}': {
      get: {
        tags: ['Malware Scanners'],
        summary: 'Get scanner configuration by id',
        security: tbpamTokenSecurity,
        parameters: [scannerIdParam],
        responses: {
          200: openApiJsonResponse('Scanner retrieved successfully'),
          404: openApiJsonResponse('Scanner not found'),
        },
      },
      put: {
        tags: ['Malware Scanners'],
        summary: 'Update scanner configuration',
        security: tbpamTokenSecurity,
        parameters: [scannerIdParam],
        requestBody: openApiRequestBody(
          '#/components/schemas/ScannerConfigurationRequest',
          'Updated fields.',
        ),
        responses: {
          200: openApiJsonResponse('Scanner updated successfully'),
          404: openApiJsonResponse('Scanner not found'),
        },
      },
      delete: {
        tags: ['Malware Scanners'],
        summary: 'Delete scanner configuration',
        security: tbpamTokenSecurity,
        parameters: [scannerIdParam],
        responses: {
          200: openApiJsonResponse('Scanner deleted successfully'),
          404: openApiJsonResponse('Scanner not found'),
        },
      },
    },
    '/scanners/{id}/health-check': {
      post: {
        tags: ['Malware Scanners'],
        summary: 'Re-run health check for a saved scanner',
        security: tbpamTokenSecurity,
        parameters: [scannerIdParam],
        responses: {
          200: openApiJsonResponse('Health check completed'),
          404: openApiJsonResponse('Scanner not found'),
        },
      },
    },
    '/scanners/scan': {
      post: {
        tags: ['File Scan Events'],
        summary: 'Scan SFTP upload bytes (tbpam-core)',
        description:
          'Inspects inbound file bytes before Guacamole writes to the target. Core must use `terminal`, `allowed`, and `scanStatus` only — not `infected` or `scanResult`. Returns HTTP 202 when the file must be held (sandbox or admin review).',
        security: xApiKeySecurity,
        parameters: scanTransferHeaders,
        requestBody: {
          required: true,
          description: 'Raw file bytes.',
          content: {
            'application/octet-stream': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
        responses: {
          200: openApiJsonResponse(
            'Terminal scan decision',
            { $ref: '#/components/schemas/FileScanDecisionData' },
          ),
          202: openApiJsonResponse(
            'Non-terminal — hold and poll status',
            { $ref: '#/components/schemas/FileScanDecisionData' },
          ),
          413: openApiJsonResponse('File exceeds max size'),
        },
      },
    },
    '/file-scan-events': {
      get: {
        tags: ['File Scan Events'],
        summary: 'List file scan events (File Activity Log)',
        security: tbpamTokenSecurity,
        parameters: fileScanEventListQueries,
        responses: {
          200: openApiJsonResponse(
            'File scan events retrieved successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/file-scan-events/stats': {
      get: {
        tags: ['File Scan Events'],
        summary: 'File scan dashboard counters',
        description:
          'Uses the same query filters as the activity list (interval, search, scanResult, direction, action).',
        security: tbpamTokenSecurity,
        parameters: fileScanEventListQueries.filter(
          (p) => !['forReview', 'page', 'limit'].includes(p.name),
        ),
        responses: {
          200: openApiJsonResponse('File scan stats retrieved successfully', {
            type: 'object',
            properties: {
              malicious: { type: 'integer' },
              pendingReview: { type: 'integer' },
              allowed: { type: 'integer', description: 'Rows with scan_status = allowed.' },
              blocked: { type: 'integer', description: 'Rows with scan_status = blocked.' },
              skipped: { type: 'integer' },
              total: { type: 'integer' },
            },
          }),
        },
      },
    },
    '/file-scan-events/export': {
      get: {
        tags: ['File Scan Events'],
        summary: 'Export file scan events (CSV/PDF source data)',
        description:
          'Returns up to 5000 rows matching filters. Frontend passes the same query params as the list view.',
        security: tbpamTokenSecurity,
        parameters: fileScanEventListQueries,
        responses: {
          200: buildExportResponse('File scan events exported successfully'),
        },
      },
    },
    '/file-scan-events/review': {
      get: {
        tags: ['File Scan Events'],
        summary: 'List File Review queue',
        description: 'Same as list with `forReview=true` applied server-side.',
        security: tbpamTokenSecurity,
        parameters: fileScanEventListQueries,
        responses: {
          200: openApiJsonResponse(
            'File scan events retrieved successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/file-scan-events/{id}/review': {
      patch: {
        tags: ['File Scan Events'],
        summary: 'Approve or reject a file pending review',
        security: tbpamTokenSecurity,
        parameters: [eventIdParam],
        requestBody: openApiRequestBody(
          '#/components/schemas/FileScanReviewRequest',
          'Administrator decision.',
        ),
        responses: {
          200: openApiJsonResponse('File approved or rejected'),
          409: openApiJsonResponse('Not pending or session closed'),
          404: openApiJsonResponse('File scan event not found'),
        },
      },
    },
    '/file-scan-events/{id}/status': {
      get: {
        tags: ['File Scan Events'],
        summary: 'Poll scan status (tbpam-core)',
        description: 'Call while `terminal` is false after scan POST returned 202.',
        security: xApiKeySecurity,
        parameters: [eventIdParam],
        responses: {
          200: openApiJsonResponse(
            'Status retrieved successfully',
            { $ref: '#/components/schemas/FileScanDecisionData' },
          ),
          404: openApiJsonResponse('File scan event not found'),
        },
      },
    },
    '/file-scan-events/{id}/outcome': {
      patch: {
        tags: ['File Scan Events'],
        summary: 'Record transfer outcome (tbpam-core)',
        description:
          'Report `completed` or `failed` after transfer. Send `expired` when the session closes. For user cancel in Guacamole, send `failed` with `errorMessage`: `Cancelled by user` — PAM marks `decision_reason` cancelled_by_user, sets terminal `blocked` on held rows, and status poll returns `terminal` with that message.',
        security: xApiKeySecurity,
        parameters: [eventIdParam],
        requestBody: openApiRequestBody(
          '#/components/schemas/FileScanOutcomeRequest',
          'Transfer outcome.',
        ),
        responses: {
          200: openApiJsonResponse('Transfer outcome recorded'),
          400: openApiJsonResponse('Invalid status'),
          404: openApiJsonResponse('File scan event not found'),
        },
      },
    },
    '/file-scan-events/audit': {
      post: {
        tags: ['File Scan Events'],
        summary: 'Audit outbound SFTP download (tbpam-core)',
        description:
          'Logs download metadata without scanning bytes. Creates a Not scanned / Skipped activity row.',
        security: xApiKeySecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/FileScanAuditRequest',
          'Download metadata.',
        ),
        responses: {
          200: openApiJsonResponse('Outbound transfer logged'),
        },
      },
    },
  },
};
