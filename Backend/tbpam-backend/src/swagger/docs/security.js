import {
  limitQuery,
  openApiJsonResponse,
  openApiPathParameter,
  openApiQueryParameter,
  openApiRequestBody,
  pageQuery,
  searchQuery,
  tbpamTokenSecurity,
} from '../common.js';

const userStatusEnum = ['active', 'suspended', 'locked'];
const anomalyStatusEnum = ['open', 'acknowledged', 'resolved', 'action_taken'];
const severityEnum = ['low', 'medium', 'high', 'critical'];
const autoActionEnum = [
  'alert_only',
  'require_mfa',
  'block_connection',
  'terminate_session',
  'suspend_account',
];

const paginationExample = {
  totalRecords: 42,
  totalPages: 5,
  currentPage: 0,
  limit: 10,
  hasNextPage: true,
  hasPreviousPage: false,
};

const privilegedUserExample = {
  id: 12,
  username: 'alice',
  display_name: 'Alice Admin',
  email: 'alice@example.com',
  role: 'ADMINISTER',
  clearance_level: 3,
  status: 'active',
  mfa_enabled: true,
  last_login_at: '2026-07-08T05:30:00.000Z',
  open_anomalies: 2,
  live_sessions: 1,
};

const serverExample = {
  id: 101,
  hostname: 'Finance-Server-01',
  ip_address: '192.168.0.19',
  protocol: 'ssh',
  environment: 'production',
  criticality: 'high',
  os: 'Linux',
  owner_team: 'Platform Engineering',
};

const accessGrantExample = {
  id: '45:101',
  user_id: 12,
  username: 'alice',
  server_id: 101,
  hostname: 'Finance-Server-01',
};

const sessionExample = {
  id: '7fbfb048-13e8-3c37-9a71-57912b2c7507',
  identifier: '7fbfb048-13e8-3c37-9a71-57912b2c7507',
  history_id: 5149,
  user_id: 12,
  username: 'alice',
  server_id: 101,
  server_name: 'Finance-Server-01',
  protocol: 'ssh',
  source_ip: '10.0.0.15',
  started_at: '2026-07-08T04:00:00.000Z',
  ended_at: null,
  status: 'active',
  duration_seconds: 5400,
  risk_score: 72,
  reconnect_count: 1,
  source_device: 'corp-laptop-01',
};

const anomalyExample = {
  id: 501,
  type: 'session_duration_exceeded',
  severity: 'high',
  status: 'open',
  description: 'Session exceeded configured duration threshold',
  recommended_action: 'terminate_session',
  user_id: 12,
  username: 'alice',
  session_id: '8821',
  connection_id: 101,
  action_taken: null,
  detected_at: '2026-07-08T05:15:00.000Z',
  resolved_at: null,
  metadata: { observed_minutes: 135, threshold_minutes: 120 },
  fingerprint: 'session_duration_exceeded:12:101:20260708',
};

const anomalyConfigExample = {
  type: 'session_duration_exceeded',
  label: 'Session duration exceeded',
  description: 'Detects privileged sessions that run longer than the configured threshold.',
  detection_note: 'Evaluated against active sessions every scheduler tick.',
  enabled: true,
  threshold_value: 120,
  threshold_unit: 'minutes',
  time_window_minutes: null,
  uses_time_window: false,
  severity: 'high',
  auto_action: 'terminate_session',
  default_threshold: 120,
  default_time_window: null,
  default_severity: 'high',
  default_action: 'terminate_session',
  updated_at: '2026-07-08T04:00:00.000Z',
};

const dashboardOverviewExample = {
  status: 200,
  success: true,
  message: 'Dashboard overview fetched successfully',
  data: {
    kpis: {
      active_sessions: 8,
      open_anomalies: 14,
      critical_anomalies: 2,
      active_users: 36,
      total_servers: 120,
      total_users: 48,
      avg_session_risk: 41,
      mfa_coverage_pct: 75,
    },
    charts: {
      anomalies_by_type: {
        session_duration_exceeded: 5,
        multiple_concurrent_sessions: 3,
      },
      anomalies_by_severity: {
        low: 4,
        medium: 6,
        high: 3,
        critical: 2,
      },
      sessions_over_time: [
        { hour: '2026-07-07T06:00:00.000Z', count: 2 },
        { hour: '2026-07-07T07:00:00.000Z', count: 5 },
      ],
    },
    recent_anomalies: [anomalyExample],
  },
};

const requestExamples = {
  userProfileUpdate: {
    clearance_level: 3,
    role: 'admin',
    status: 'active',
  },
  userStatusUpdate: {
    status: 'suspended',
  },
  serverProfileUpdate: {
    environment: 'production',
    criticality: 'high',
    os: 'Linux',
    owner_team: 'Platform Engineering',
  },
  anomalyStatusUpdate: {
    status: 'acknowledged',
  },
  anomalyConfigUpdate: {
    enabled: true,
    severity: 'high',
    threshold_value: 120,
    time_window_minutes: 60,
    auto_action: 'alert_only',
    label: 'Session duration exceeded',
    description: 'Detects privileged sessions that run longer than the configured threshold.',
  },
};

export const securitySwaggerDocs = {
  tags: [
    {
      name: 'Security Dashboard',
      description:
        'Privileged session anomaly detection dashboard KPIs and charts (FR-DASH-01/02).',
    },
    {
      name: 'Security Users',
      description:
        'Privileged users projected over Guacamole and user_profiles (FR-USER-01/02/03).',
    },
    {
      name: 'Security Servers',
      description:
        'Target servers projected over guacamole_connection and server_profiles (FR-SRV-01/02).',
    },
    {
      name: 'Security Access',
      description:
        'User–server access matrix projected over guacamole_connection_permission (FR-ACC-01).',
    },
    {
      name: 'Security Sessions',
      description:
        'Privileged sessions projected over guacamole_connection_history and session_metrics (FR-SES-04/05/06).',
    },
    {
      name: 'Security Anomalies',
      description:
        'Anomaly triage, stats, evaluation, and enforcement actions (FR-TRI-01..04, FR-ANOM-01).',
    },
    {
      name: 'Anomaly Configuration',
      description:
        'Detection rule configuration and reset flows (FR-CFG-01/02/03).',
    },
  ],
  schemas: {
    SecurityUserProfileUpdate: {
      type: 'object',
      properties: {
        clearance_level: { type: 'integer', minimum: 1, example: 3 },
        role: { type: 'string', example: 'admin' },
        status: {
          type: 'string',
          enum: userStatusEnum,
          example: 'active',
        },
      },
      example: requestExamples.userProfileUpdate,
    },
    SecurityUserStatusUpdate: {
      type: 'object',
      required: ['status'],
      properties: {
        status: {
          type: 'string',
          enum: userStatusEnum,
          example: 'suspended',
        },
      },
      example: requestExamples.userStatusUpdate,
    },
    SecurityServerProfileUpdate: {
      type: 'object',
      properties: {
        environment: { type: 'string', example: 'production' },
        criticality: { type: 'string', example: 'high' },
        os: { type: 'string', example: 'Linux' },
        owner_team: { type: 'string', example: 'Platform Engineering' },
      },
      example: requestExamples.serverProfileUpdate,
    },
    SecurityAnomalyStatusUpdate: {
      type: 'object',
      required: ['status'],
      properties: {
        status: {
          type: 'string',
          enum: anomalyStatusEnum,
          example: 'acknowledged',
        },
      },
      example: requestExamples.anomalyStatusUpdate,
    },
    AnomalyConfigUpdate: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean', example: true },
        severity: {
          type: 'string',
          enum: severityEnum,
          example: 'high',
        },
        threshold_value: { type: 'number', example: 120 },
        time_window_minutes: { type: 'integer', example: 60 },
        auto_action: {
          type: 'string',
          enum: autoActionEnum,
          example: 'alert_only',
        },
        label: { type: 'string', example: 'Session duration exceeded' },
        description: {
          type: 'string',
          example: 'Detects privileged sessions that run longer than the configured threshold.',
        },
      },
      example: requestExamples.anomalyConfigUpdate,
    },
    PrivilegedUser: {
      type: 'object',
      properties: {
        id: { type: 'integer', example: privilegedUserExample.id },
        username: { type: 'string', example: privilegedUserExample.username },
        display_name: { type: 'string', example: privilegedUserExample.display_name },
        email: { type: 'string', format: 'email', example: privilegedUserExample.email },
        role: {
          type: 'string',
          description:
            'Effective PAM role derived from Guacamole system permissions (ADMINISTER / AUDIT / USER), unless overridden in user_profiles.role.',
          example: privilegedUserExample.role,
        },
        clearance_level: { type: 'integer', example: privilegedUserExample.clearance_level },
        status: { type: 'string', enum: userStatusEnum, example: privilegedUserExample.status },
        mfa_enabled: { type: 'boolean', example: privilegedUserExample.mfa_enabled },
        last_login_at: {
          type: 'string',
          format: 'date-time',
          nullable: true,
          example: privilegedUserExample.last_login_at,
        },
        open_anomalies: {
          type: 'integer',
          example: privilegedUserExample.open_anomalies,
          description: 'Count of open anomalies for this user.',
        },
        live_sessions: {
          type: 'integer',
          example: privilegedUserExample.live_sessions,
          description: 'Count of currently active sessions for this user.',
        },
      },
      example: privilegedUserExample,
    },
    PrivilegedUserDetail: {
      allOf: [
        { $ref: '#/components/schemas/PrivilegedUser' },
        {
          type: 'object',
          properties: {
            assigned_servers: {
              type: 'array',
              items: { $ref: '#/components/schemas/AccessGrant' },
            },
            sessions: {
              type: 'array',
              items: { $ref: '#/components/schemas/SecuritySession' },
            },
            anomalies: {
              type: 'array',
              items: { $ref: '#/components/schemas/SecurityAnomaly' },
            },
          },
        },
      ],
      example: {
        ...privilegedUserExample,
        assigned_servers: [accessGrantExample],
        sessions: [sessionExample],
        anomalies: [anomalyExample],
      },
    },
    UserProfileRecord: {
      type: 'object',
      properties: {
        guac_user_id: { type: 'integer', example: 12 },
        clearance_level: { type: 'integer', example: 3 },
        role: { type: 'string', example: 'admin' },
        status: { type: 'string', enum: userStatusEnum, example: 'active' },
        updated_at: { type: 'string', format: 'date-time', example: '2026-07-08T05:30:00.000Z' },
      },
      example: {
        guac_user_id: 12,
        clearance_level: 3,
        role: 'admin',
        status: 'active',
        updated_at: '2026-07-08T05:30:00.000Z',
      },
    },
    TargetServer: {
      type: 'object',
      properties: {
        id: { type: 'integer', example: serverExample.id },
        hostname: { type: 'string', example: serverExample.hostname },
        ip_address: { type: 'string', example: serverExample.ip_address },
        protocol: { type: 'string', example: serverExample.protocol },
        environment: { type: 'string', example: serverExample.environment },
        criticality: { type: 'string', example: serverExample.criticality },
        os: { type: 'string', nullable: true, example: serverExample.os },
        owner_team: { type: 'string', nullable: true, example: serverExample.owner_team },
      },
      example: serverExample,
    },
    ServerProfileRecord: {
      type: 'object',
      properties: {
        connection_id: { type: 'integer', example: 101 },
        environment: { type: 'string', example: 'production' },
        criticality: { type: 'string', example: 'high' },
        os: { type: 'string', example: 'Linux' },
        owner_team: { type: 'string', example: 'Platform Engineering' },
        updated_at: { type: 'string', format: 'date-time', example: '2026-07-08T05:30:00.000Z' },
      },
      example: {
        connection_id: 101,
        environment: 'production',
        criticality: 'high',
        os: 'Linux',
        owner_team: 'Platform Engineering',
        updated_at: '2026-07-08T05:30:00.000Z',
      },
    },
    AccessGrant: {
      type: 'object',
      properties: {
        id: { type: 'string', example: accessGrantExample.id },
        user_id: { type: 'integer', example: accessGrantExample.user_id },
        username: { type: 'string', example: accessGrantExample.username },
        server_id: { type: 'integer', example: accessGrantExample.server_id },
        hostname: { type: 'string', example: accessGrantExample.hostname },
      },
      example: accessGrantExample,
    },
    SecuritySession: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description:
            'Guacamole live-tunnel UUID for active sessions (same as /activeConnections identifier). Completed sessions keep guacamole_connection_history.history_id.',
          example: sessionExample.id,
        },
        identifier: {
          type: 'string',
          nullable: true,
          description: 'Guacamole active-connection UUID used by PATCH /kill-connection. Null when the session is not live.',
          example: sessionExample.identifier,
        },
        history_id: {
          type: 'integer',
          description: 'guacamole_connection_history.history_id (stable analytics key).',
          example: sessionExample.history_id,
        },
        user_id: { type: 'integer', example: sessionExample.user_id },
        username: { type: 'string', example: sessionExample.username },
        server_id: { type: 'integer', example: sessionExample.server_id },
        server_name: { type: 'string', example: sessionExample.server_name },
        protocol: { type: 'string', example: sessionExample.protocol },
        source_ip: { type: 'string', example: sessionExample.source_ip },
        started_at: { type: 'string', format: 'date-time', example: sessionExample.started_at },
        ended_at: { type: 'string', format: 'date-time', nullable: true, example: null },
        status: { type: 'string', enum: ['active', 'completed'], example: sessionExample.status },
        duration_seconds: { type: 'integer', example: sessionExample.duration_seconds },
        risk_score: { type: 'integer', example: sessionExample.risk_score },
        reconnect_count: { type: 'integer', example: sessionExample.reconnect_count },
        source_device: { type: 'string', nullable: true, example: sessionExample.source_device },
      },
      example: sessionExample,
    },
    SecurityAnomaly: {
      type: 'object',
      properties: {
        id: { type: 'integer', example: anomalyExample.id },
        type: { type: 'string', example: anomalyExample.type },
        severity: { type: 'string', enum: severityEnum, example: anomalyExample.severity },
        status: { type: 'string', enum: anomalyStatusEnum, example: anomalyExample.status },
        description: { type: 'string', example: anomalyExample.description },
        recommended_action: { type: 'string', nullable: true, example: anomalyExample.recommended_action },
        user_id: { type: 'integer', nullable: true, example: anomalyExample.user_id },
        username: { type: 'string', nullable: true, example: anomalyExample.username },
        session_id: { type: 'string', nullable: true, example: anomalyExample.session_id },
        connection_id: { type: 'integer', nullable: true, example: anomalyExample.connection_id },
        action_taken: { type: 'string', nullable: true, enum: autoActionEnum, example: null },
        detected_at: { type: 'string', format: 'date-time', example: anomalyExample.detected_at },
        resolved_at: { type: 'string', format: 'date-time', nullable: true, example: null },
        metadata: { type: 'object', additionalProperties: true, example: anomalyExample.metadata },
        fingerprint: { type: 'string', example: anomalyExample.fingerprint },
      },
      example: anomalyExample,
    },
    AnomalyConfig: {
      type: 'object',
      properties: {
        type: { type: 'string', example: anomalyConfigExample.type },
        label: { type: 'string', example: anomalyConfigExample.label },
        description: { type: 'string', example: anomalyConfigExample.description },
        detection_note: { type: 'string', example: anomalyConfigExample.detection_note },
        enabled: { type: 'boolean', example: anomalyConfigExample.enabled },
        threshold_value: { type: 'number', example: anomalyConfigExample.threshold_value },
        threshold_unit: { type: 'string', example: anomalyConfigExample.threshold_unit },
        time_window_minutes: { type: 'integer', nullable: true, example: null },
        uses_time_window: { type: 'boolean', example: anomalyConfigExample.uses_time_window },
        severity: { type: 'string', enum: severityEnum, example: anomalyConfigExample.severity },
        auto_action: { type: 'string', enum: autoActionEnum, example: anomalyConfigExample.auto_action },
        default_threshold: { type: 'number', example: anomalyConfigExample.default_threshold },
        default_time_window: { type: 'integer', nullable: true, example: null },
        default_severity: { type: 'string', enum: severityEnum, example: anomalyConfigExample.default_severity },
        default_action: { type: 'string', enum: autoActionEnum, example: anomalyConfigExample.default_action },
        updated_at: { type: 'string', format: 'date-time', example: anomalyConfigExample.updated_at },
      },
      example: anomalyConfigExample,
    },
    SecurityDashboardOverview: {
      type: 'object',
      properties: {
        kpis: {
          type: 'object',
          properties: {
            active_sessions: { type: 'integer', example: 8 },
            open_anomalies: { type: 'integer', example: 14 },
            critical_anomalies: { type: 'integer', example: 2 },
            active_users: { type: 'integer', example: 36 },
            total_servers: { type: 'integer', example: 120 },
            total_users: { type: 'integer', example: 48 },
            avg_session_risk: { type: 'integer', example: 41 },
            mfa_coverage_pct: { type: 'integer', example: 75 },
          },
        },
        charts: {
          type: 'object',
          properties: {
            anomalies_by_type: { type: 'object', additionalProperties: { type: 'integer' } },
            anomalies_by_severity: { type: 'object', additionalProperties: { type: 'integer' } },
            sessions_over_time: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  hour: { type: 'string', format: 'date-time' },
                  count: { type: 'integer' },
                },
              },
            },
          },
        },
        recent_anomalies: {
          type: 'array',
          items: { $ref: '#/components/schemas/SecurityAnomaly' },
        },
      },
      example: dashboardOverviewExample.data,
    },
    AnomalyStats: {
      type: 'object',
      properties: {
        by_type: { type: 'object', additionalProperties: { type: 'integer' } },
        by_status: { type: 'object', additionalProperties: { type: 'integer' } },
        by_severity: { type: 'object', additionalProperties: { type: 'integer' } },
      },
      example: {
        by_type: { session_duration_exceeded: 5, multiple_concurrent_sessions: 3 },
        by_status: { open: 10, acknowledged: 4 },
        by_severity: { low: 4, medium: 6, high: 3, critical: 2 },
      },
    },
    SessionStats: {
      type: 'object',
      properties: {
        active_sessions: { type: 'integer', example: 6, description: 'Count of currently active privileged sessions.' },
        high_risk_sessions: {
          type: 'integer',
          example: 3,
          description: 'Active sessions whose risk_score is at or above high_risk_threshold.',
        },
        avg_risk_score: { type: 'integer', example: 51, description: 'Average risk score across active sessions (0–100).' },
        protocols: {
          type: 'integer',
          example: 2,
          description: 'Distinct connection protocols in use by active sessions.',
        },
        high_risk_threshold: {
          type: 'integer',
          example: 50,
          description: 'Risk score threshold used to classify high-risk sessions.',
        },
      },
      example: {
        active_sessions: 6,
        high_risk_sessions: 3,
        avg_risk_score: 51,
        protocols: 2,
        high_risk_threshold: 50,
      },
    },
    UserStats: {
      type: 'object',
      properties: {
        total_accounts: { type: 'integer', example: 8, description: 'Total privileged user accounts.' },
        active_accounts: { type: 'integer', example: 7, description: 'Accounts with status active.' },
        mfa_enabled: {
          type: 'integer',
          example: 6,
          description:
            'Privileged accounts with totp_enabled=true in Cybersio Gateway users table. UI may render as mfa_enabled/total_accounts.',
        },
        l4_plus_clearance: {
          type: 'integer',
          example: 6,
          description: 'Accounts whose clearance_level is at or above clearance_threshold.',
        },
        clearance_threshold: {
          type: 'integer',
          example: 4,
          description: 'Clearance level threshold used for L4+ clearance count.',
        },
      },
      example: {
        total_accounts: 8,
        active_accounts: 7,
        mfa_enabled: 6,
        l4_plus_clearance: 6,
        clearance_threshold: 4,
      },
    },
    SessionReconnectRecord: {
      type: 'object',
      properties: {
        session_id: { type: 'string', example: '8821' },
        reconnect_count: { type: 'integer', example: 2 },
        updated_at: { type: 'string', format: 'date-time', example: '2026-07-08T05:30:00.000Z' },
      },
      example: {
        session_id: '8821',
        reconnect_count: 2,
        updated_at: '2026-07-08T05:30:00.000Z',
      },
    },
    AnomalyEvaluationResult: {
      type: 'object',
      additionalProperties: {
        oneOf: [
          { type: 'integer', example: 2 },
          { type: 'object', properties: { error: { type: 'string' } } },
        ],
      },
      example: {
        session_duration_exceeded: 2,
        multiple_concurrent_sessions: 0,
        frequent_session_reconnects: 1,
      },
    },
  },
  paths: {
    '/security/dashboard/overview': {
      get: {
        tags: ['Security Dashboard'],
        summary: 'Get security dashboard overview',
        description:
          'Returns KPIs, anomaly charts, session trends, and recent anomalies for the privileged session security dashboard.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Dashboard overview fetched successfully',
            { $ref: '#/components/schemas/SecurityDashboardOverview' },
            { example: dashboardOverviewExample },
          ),
          500: openApiJsonResponse('Failed to fetch dashboard overview'),
        },
      },
    },
    '/security/users': {
      get: {
        tags: ['Security Users'],
        summary: 'List privileged users',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter(
            'status',
            'User status filter.',
            { type: 'string', enum: userStatusEnum },
          ),
          openApiQueryParameter('role', 'Role filter (case-insensitive).'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Privileged users fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/PrivilegedUser' },
            },
            {
              paginated: true,
              example: {
                status: 200,
                success: true,
                message: 'Privileged users fetched successfully',
                data: [privilegedUserExample],
                pagination: paginationExample,
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch privileged users'),
        },
      },
    },
    '/security/users/stats': {
      get: {
        tags: ['Security Users'],
        summary: 'Get privileged users dashboard card statistics',
        description:
          'Returns aggregate KPIs for the users dashboard cards: total accounts, active accounts, MFA-enabled count, and L4+ clearance count.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'User stats fetched successfully',
            { $ref: '#/components/schemas/UserStats' },
            {
              example: {
                status: 200,
                success: true,
                message: 'User stats fetched successfully',
                data: {
                  total_accounts: 8,
                  active_accounts: 7,
                  mfa_enabled: 6,
                  l4_plus_clearance: 6,
                  clearance_threshold: 4,
                },
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch user stats'),
        },
      },
    },
    '/security/users/{id}': {
      get: {
        tags: ['Security Users'],
        summary: 'Get privileged user details',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole user identifier.', { type: 'integer', example: 12 }),
        ],
        responses: {
          200: openApiJsonResponse(
            'User fetched successfully',
            { $ref: '#/components/schemas/PrivilegedUserDetail' },
            {
              example: {
                status: 200,
                success: true,
                message: 'User fetched successfully',
                data: {
                  ...privilegedUserExample,
                  assigned_servers: [accessGrantExample],
                  sessions: [sessionExample],
                  anomalies: [anomalyExample],
                },
              },
            },
          ),
          404: openApiJsonResponse('User not found'),
          500: openApiJsonResponse('Failed to fetch user'),
        },
      },
      patch: {
        tags: ['Security Users'],
        summary: 'Update privileged user profile',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole user identifier.', { type: 'integer', example: 12 }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityUserProfileUpdate',
          'User profile fields to upsert in user_profiles.',
          true,
          requestExamples.userProfileUpdate,
        ),
        responses: {
          200: openApiJsonResponse(
            'User profile updated successfully',
            { $ref: '#/components/schemas/UserProfileRecord' },
            {
              example: {
                status: 200,
                success: true,
                message: 'User profile updated successfully',
                data: {
                  guac_user_id: 12,
                  clearance_level: 3,
                  role: 'admin',
                  status: 'active',
                  updated_at: '2026-07-08T05:30:00.000Z',
                },
              },
            },
          ),
          400: openApiJsonResponse('Invalid status or request payload'),
          500: openApiJsonResponse('Failed to update user profile'),
        },
      },
    },
    '/security/users/{id}/access': {
      get: {
        tags: ['Security Users'],
        summary: 'List server access grants for a user',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole user identifier.', { type: 'integer', example: 12 }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Access grants fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/AccessGrant' },
            },
            {
              example: {
                status: 200,
                success: true,
                message: 'Access grants fetched successfully',
                data: [accessGrantExample],
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch user access grants'),
        },
      },
    },
    '/security/users/{id}/status': {
      patch: {
        tags: ['Security Users'],
        summary: 'Set privileged user status',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole user identifier.', { type: 'integer', example: 12 }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityUserStatusUpdate',
          'New user status.',
          true,
          requestExamples.userStatusUpdate,
        ),
        responses: {
          200: openApiJsonResponse(
            'User status updated successfully',
            { $ref: '#/components/schemas/UserProfileRecord' },
            {
              example: {
                status: 200,
                success: true,
                message: 'User suspended',
                data: {
                  guac_user_id: 12,
                  clearance_level: 3,
                  role: 'admin',
                  status: 'suspended',
                  updated_at: '2026-07-08T05:30:00.000Z',
                },
              },
            },
          ),
          400: openApiJsonResponse('Invalid status'),
          500: openApiJsonResponse('Failed to set user status'),
        },
      },
    },
    '/security/servers': {
      get: {
        tags: ['Security Servers'],
        summary: 'List target servers',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('environment', 'Environment filter.'),
          openApiQueryParameter('criticality', 'Criticality filter.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Target servers fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/TargetServer' },
            },
            {
              paginated: true,
              example: {
                status: 200,
                success: true,
                message: 'Target servers fetched successfully',
                data: [serverExample],
                pagination: paginationExample,
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch target servers'),
        },
      },
    },
    '/security/servers/{id}': {
      get: {
        tags: ['Security Servers'],
        summary: 'Get target server details',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection identifier.', { type: 'integer', example: 101 }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Server fetched successfully',
            { $ref: '#/components/schemas/TargetServer' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Server fetched successfully',
                data: serverExample,
              },
            },
          ),
          404: openApiJsonResponse('Server not found'),
          500: openApiJsonResponse('Failed to fetch server'),
        },
      },
      patch: {
        tags: ['Security Servers'],
        summary: 'Update target server profile',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection identifier.', { type: 'integer', example: 101 }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityServerProfileUpdate',
          'Server profile fields to upsert in server_profiles.',
          true,
          requestExamples.serverProfileUpdate,
        ),
        responses: {
          200: openApiJsonResponse(
            'Server profile updated successfully',
            { $ref: '#/components/schemas/ServerProfileRecord' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Server profile updated successfully',
                data: {
                  connection_id: 101,
                  environment: 'production',
                  criticality: 'high',
                  os: 'Linux',
                  owner_team: 'Platform Engineering',
                  updated_at: '2026-07-08T05:30:00.000Z',
                },
              },
            },
          ),
          500: openApiJsonResponse('Failed to update server profile'),
        },
      },
    },
    '/security/access': {
      get: {
        tags: ['Security Access'],
        summary: 'List user–server access matrix',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'Access grants fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/AccessGrant' },
            },
            {
              paginated: true,
              example: {
                status: 200,
                success: true,
                message: 'Access grants fetched successfully',
                data: [accessGrantExample],
                pagination: paginationExample,
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch access grants'),
        },
      },
    },
    '/security/sessions': {
      get: {
        tags: ['Security Sessions'],
        summary: 'List privileged sessions',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter(
            'status',
            'Session status filter.',
            { type: 'string', enum: ['active', 'completed', 'terminated', 'ended'] },
          ),
          openApiQueryParameter('user_id', 'Filter by Guacamole user identifier.', {
            type: 'integer',
            example: 12,
          }),
          openApiQueryParameter('server_id', 'Filter by Guacamole connection identifier.', {
            type: 'integer',
            example: 101,
          }),
          openApiQueryParameter('protocol', 'Filter by connection protocol.', { type: 'string', example: 'ssh' }),
          openApiQueryParameter('from', 'Inclusive start of session start_date range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
            example: '2026-07-07T00:00:00.000Z',
          }),
          openApiQueryParameter('to', 'Inclusive end of session start_date range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
            example: '2026-07-08T23:59:59.000Z',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Sessions fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/SecuritySession' },
            },
            {
              paginated: true,
              example: {
                status: 200,
                success: true,
                message: 'Sessions fetched successfully',
                data: [sessionExample],
                pagination: paginationExample,
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch sessions'),
        },
      },
    },
    '/security/sessions/active': {
      get: {
        tags: ['Security Sessions'],
        summary: 'List active privileged sessions',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Active sessions fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/SecuritySession' },
            },
            {
              example: {
                status: 200,
                success: true,
                message: 'Active sessions fetched successfully',
                data: [sessionExample],
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch active sessions'),
        },
      },
    },
    '/security/sessions/stats': {
      get: {
        tags: ['Security Sessions'],
        summary: 'Get session dashboard card statistics',
        description:
          'Returns aggregate KPIs for the sessions dashboard cards: active session count, high-risk session count, average risk score, and distinct protocol count.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Session stats fetched successfully',
            { $ref: '#/components/schemas/SessionStats' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Session stats fetched successfully',
                data: {
                  active_sessions: 6,
                  high_risk_sessions: 3,
                  avg_risk_score: 51,
                  protocols: 2,
                  high_risk_threshold: 50,
                },
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch session stats'),
        },
      },
    },
    '/security/sessions/{id}': {
      get: {
        tags: ['Security Sessions'],
        summary: 'Get privileged session details',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection history identifier.', { type: 'string', example: '8821' }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Session fetched successfully',
            { $ref: '#/components/schemas/SecuritySession' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Session fetched successfully',
                data: sessionExample,
              },
            },
          ),
          404: openApiJsonResponse('Session not found'),
          500: openApiJsonResponse('Failed to fetch session'),
        },
      },
    },
    '/security/sessions/{id}/reconnect': {
      post: {
        tags: ['Security Sessions'],
        summary: 'Record a session reconnect event',
        description: 'No request body is required.',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection history identifier.', { type: 'string', example: '8821' }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Reconnect recorded',
            { $ref: '#/components/schemas/SessionReconnectRecord' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Reconnect recorded',
                data: {
                  session_id: '8821',
                  reconnect_count: 2,
                  updated_at: '2026-07-08T05:30:00.000Z',
                },
              },
            },
          ),
          500: openApiJsonResponse('Failed to record reconnect'),
        },
      },
    },
    '/security/anomalies': {
      get: {
        tags: ['Security Anomalies'],
        summary: 'List detected anomalies',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter(
            'status',
            'Anomaly status filter.',
            { type: 'string', enum: anomalyStatusEnum },
          ),
          openApiQueryParameter(
            'severity',
            'Severity filter.',
            { type: 'string', enum: severityEnum },
          ),
          openApiQueryParameter('type', 'Anomaly type filter.', { type: 'string', example: 'session_duration_exceeded' }),
          openApiQueryParameter('user_id', 'Filter by Guacamole user identifier.', {
            type: 'integer',
            example: 12,
          }),
          openApiQueryParameter('from', 'Inclusive start of detected_at range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
            example: '2026-07-07T00:00:00.000Z',
          }),
          openApiQueryParameter('to', 'Inclusive end of detected_at range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
            example: '2026-07-08T23:59:59.000Z',
          }),
          openApiQueryParameter(
            'sort',
            'Sort column.',
            {
              type: 'string',
              enum: ['detected_at', 'severity', 'status', 'type'],
              default: 'detected_at',
            },
          ),
          openApiQueryParameter(
            'order',
            'Sort direction.',
            { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Anomalies fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/SecurityAnomaly' },
            },
            {
              paginated: true,
              example: {
                status: 200,
                success: true,
                message: 'Anomalies fetched successfully',
                data: [anomalyExample],
                pagination: paginationExample,
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch anomalies'),
        },
      },
    },
    '/security/anomalies/stats': {
      get: {
        tags: ['Security Anomalies'],
        summary: 'Get anomaly aggregate statistics',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Anomaly stats fetched successfully',
            { $ref: '#/components/schemas/AnomalyStats' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly stats fetched successfully',
                data: {
                  by_type: { session_duration_exceeded: 5, multiple_concurrent_sessions: 3 },
                  by_status: { open: 10, acknowledged: 4 },
                  by_severity: { low: 4, medium: 6, high: 3, critical: 2 },
                },
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch anomaly stats'),
        },
      },
    },
    '/security/anomalies/evaluate': {
      post: {
        tags: ['Security Anomalies'],
        summary: 'Run anomaly detection evaluation',
        description:
          'Triggers an on-demand pass of the privileged session anomaly detection engine. No request body is required.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Detection run complete',
            { $ref: '#/components/schemas/AnomalyEvaluationResult' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Detection run complete',
                data: {
                  session_duration_exceeded: 2,
                  multiple_concurrent_sessions: 0,
                  frequent_session_reconnects: 1,
                },
              },
            },
          ),
          500: openApiJsonResponse('Anomaly evaluation failed'),
        },
      },
    },
    '/security/anomalies/{id}': {
      get: {
        tags: ['Security Anomalies'],
        summary: 'Get anomaly details',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Anomaly identifier.', { type: 'integer', example: 501 }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Anomaly fetched successfully',
            { $ref: '#/components/schemas/SecurityAnomaly' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly fetched successfully',
                data: anomalyExample,
              },
            },
          ),
          404: openApiJsonResponse('Anomaly not found'),
          500: openApiJsonResponse('Failed to fetch anomaly'),
        },
      },
      patch: {
        tags: ['Security Anomalies'],
        summary: 'Update anomaly triage status',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Anomaly identifier.', { type: 'integer', example: 501 }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityAnomalyStatusUpdate',
          'New anomaly triage status.',
          true,
          requestExamples.anomalyStatusUpdate,
        ),
        responses: {
          200: openApiJsonResponse(
            'Anomaly updated successfully',
            { $ref: '#/components/schemas/SecurityAnomaly' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly updated successfully',
                data: { ...anomalyExample, status: 'acknowledged' },
              },
            },
          ),
          400: openApiJsonResponse('Invalid status'),
          404: openApiJsonResponse('Anomaly not found'),
          500: openApiJsonResponse('Failed to update anomaly'),
        },
      },
    },
    '/security/anomalies/{id}/actions': {
      post: {
        tags: ['Security Anomalies'],
        summary: 'Execute configured enforcement action for an anomaly',
        description: 'No request body is required.',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Anomaly identifier.', { type: 'integer', example: 501 }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Enforcement action executed',
            { $ref: '#/components/schemas/SecurityAnomaly' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Action executed: Session terminated',
                data: {
                  ...anomalyExample,
                  status: 'action_taken',
                  action_taken: 'terminate_session',
                  resolved_at: '2026-07-08T05:45:00.000Z',
                },
              },
            },
          ),
          404: openApiJsonResponse('Anomaly not found'),
          500: openApiJsonResponse('Failed to execute anomaly action'),
        },
      },
    },
    '/security/anomaly-config': {
      get: {
        tags: ['Anomaly Configuration'],
        summary: 'List anomaly detection configuration rules',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/AnomalyConfig' },
            },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly configuration fetched successfully',
                data: [anomalyConfigExample],
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch anomaly configuration'),
        },
      },
    },
    '/security/anomaly-config/{type}': {
      get: {
        tags: ['Anomaly Configuration'],
        summary: 'Get anomaly detection configuration by type',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'type',
            'Anomaly config primary key (rule type identifier).',
            { type: 'string', example: 'session_duration_exceeded' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration fetched successfully',
            { $ref: '#/components/schemas/AnomalyConfig' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly configuration fetched successfully',
                data: anomalyConfigExample,
              },
            },
          ),
          404: openApiJsonResponse('Anomaly config not found'),
          500: openApiJsonResponse('Failed to fetch anomaly configuration'),
        },
      },
      patch: {
        tags: ['Anomaly Configuration'],
        summary: 'Update anomaly detection configuration',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'type',
            'Anomaly config primary key (rule type identifier).',
            { type: 'string', example: 'session_duration_exceeded' },
          ),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/AnomalyConfigUpdate',
          'Configuration fields to update.',
          true,
          requestExamples.anomalyConfigUpdate,
        ),
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration updated successfully',
            { $ref: '#/components/schemas/AnomalyConfig' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly configuration updated successfully',
                data: anomalyConfigExample,
              },
            },
          ),
          400: openApiJsonResponse('Invalid configuration payload'),
          404: openApiJsonResponse('Anomaly config not found'),
          500: openApiJsonResponse('Failed to update anomaly configuration'),
        },
      },
    },
    '/security/anomaly-config/{type}/reset': {
      post: {
        tags: ['Anomaly Configuration'],
        summary: 'Reset anomaly detection configuration to defaults',
        description: 'No request body is required.',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'type',
            'Anomaly config primary key (rule type identifier).',
            { type: 'string', example: 'session_duration_exceeded' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration reset successfully',
            { $ref: '#/components/schemas/AnomalyConfig' },
            {
              example: {
                status: 200,
                success: true,
                message: 'Anomaly configuration reset successfully',
                data: anomalyConfigExample,
              },
            },
          ),
          404: openApiJsonResponse('Anomaly config not found'),
          500: openApiJsonResponse('Failed to reset anomaly configuration'),
        },
      },
    },
  },
};
