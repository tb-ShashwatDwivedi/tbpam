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

const freeFormObject = { $ref: '#/components/schemas/FreeFormObject' };
const freeFormArray = {
  type: 'array',
  items: { type: 'object', additionalProperties: true },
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
        clearance_level: { type: 'string', example: 'L3' },
        role: { type: 'string', example: 'admin' },
        status: {
          type: 'string',
          enum: ['active', 'suspended', 'locked'],
          example: 'active',
        },
      },
    },
    SecurityUserStatusUpdate: {
      type: 'object',
      required: ['status'],
      properties: {
        status: {
          type: 'string',
          enum: ['active', 'suspended', 'locked'],
          example: 'suspended',
        },
      },
    },
    SecurityServerProfileUpdate: {
      type: 'object',
      properties: {
        environment: { type: 'string', example: 'production' },
        criticality: { type: 'string', example: 'high' },
        os: { type: 'string', example: 'Linux' },
        owner_team: { type: 'string', example: 'Platform Engineering' },
      },
    },
    SecurityAnomalyStatusUpdate: {
      type: 'object',
      required: ['status'],
      properties: {
        status: {
          type: 'string',
          enum: ['open', 'acknowledged', 'resolved', 'action_taken'],
          example: 'acknowledged',
        },
      },
    },
    AnomalyConfigUpdate: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean', example: true },
        severity: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'critical'],
          example: 'high',
        },
        threshold_value: { type: 'number', example: 5 },
        time_window_minutes: { type: 'integer', example: 60 },
        auto_action: {
          type: 'string',
          enum: [
            'alert_only',
            'require_mfa',
            'block_connection',
            'terminate_session',
            'suspend_account',
          ],
          example: 'alert_only',
        },
        label: { type: 'string', example: 'Off-hours access' },
        description: { type: 'string', example: 'Detects privileged sessions outside business hours.' },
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
            freeFormObject,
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
            { type: 'string', enum: ['active', 'suspended', 'locked'] },
          ),
          openApiQueryParameter('role', 'Role filter (case-insensitive).'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Privileged users fetched successfully',
            freeFormArray,
            { paginated: true },
          ),
          500: openApiJsonResponse('Failed to fetch privileged users'),
        },
      },
    },
    '/security/users/{id}': {
      get: {
        tags: ['Security Users'],
        summary: 'Get privileged user details',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole user identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('User fetched successfully', freeFormObject),
          404: openApiJsonResponse('User not found'),
          500: openApiJsonResponse('Failed to fetch user'),
        },
      },
      patch: {
        tags: ['Security Users'],
        summary: 'Update privileged user profile',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole user identifier.'),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityUserProfileUpdate',
          'User profile fields to upsert in user_profiles.',
        ),
        responses: {
          200: openApiJsonResponse('User profile updated successfully', freeFormObject),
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
          openApiPathParameter('id', 'Guacamole user identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('Access grants fetched successfully', freeFormArray),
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
          openApiPathParameter('id', 'Guacamole user identifier.'),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityUserStatusUpdate',
          'New user status.',
        ),
        responses: {
          200: openApiJsonResponse('User status updated successfully', freeFormObject),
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
            freeFormArray,
            { paginated: true },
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
          openApiPathParameter('id', 'Guacamole connection identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('Server fetched successfully', freeFormObject),
          404: openApiJsonResponse('Server not found'),
          500: openApiJsonResponse('Failed to fetch server'),
        },
      },
      patch: {
        tags: ['Security Servers'],
        summary: 'Update target server profile',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection identifier.'),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityServerProfileUpdate',
          'Server profile fields to upsert in server_profiles.',
        ),
        responses: {
          200: openApiJsonResponse('Server profile updated successfully', freeFormObject),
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
            freeFormArray,
            { paginated: true },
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
          openApiQueryParameter(
            'status',
            'Session status filter.',
            { type: 'string', enum: ['active', 'completed', 'terminated'] },
          ),
          openApiQueryParameter('user_id', 'Filter by Guacamole user identifier.', {
            type: 'integer',
          }),
          openApiQueryParameter('server_id', 'Filter by Guacamole connection identifier.', {
            type: 'integer',
          }),
          openApiQueryParameter('protocol', 'Filter by connection protocol.'),
          openApiQueryParameter('from', 'Inclusive start of session start_date range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
          }),
          openApiQueryParameter('to', 'Inclusive end of session start_date range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Sessions fetched successfully',
            freeFormArray,
            { paginated: true },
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
          200: openApiJsonResponse('Active sessions fetched successfully', freeFormArray),
          500: openApiJsonResponse('Failed to fetch active sessions'),
        },
      },
    },
    '/security/sessions/{id}': {
      get: {
        tags: ['Security Sessions'],
        summary: 'Get privileged session details',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection history identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('Session fetched successfully', freeFormObject),
          404: openApiJsonResponse('Session not found'),
          500: openApiJsonResponse('Failed to fetch session'),
        },
      },
    },
    '/security/sessions/{id}/reconnect': {
      post: {
        tags: ['Security Sessions'],
        summary: 'Record a session reconnect event',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Guacamole connection history identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('Reconnect recorded', freeFormObject),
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
            {
              type: 'string',
              enum: ['open', 'acknowledged', 'resolved', 'action_taken'],
            },
          ),
          openApiQueryParameter(
            'severity',
            'Severity filter.',
            {
              type: 'string',
              enum: ['low', 'medium', 'high', 'critical'],
            },
          ),
          openApiQueryParameter('type', 'Anomaly type filter.'),
          openApiQueryParameter('user_id', 'Filter by Guacamole user identifier.', {
            type: 'integer',
          }),
          openApiQueryParameter('from', 'Inclusive start of detected_at range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
          }),
          openApiQueryParameter('to', 'Inclusive end of detected_at range (ISO 8601).', {
            type: 'string',
            format: 'date-time',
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
            freeFormArray,
            { paginated: true },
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
          200: openApiJsonResponse('Anomaly stats fetched successfully', freeFormObject),
          500: openApiJsonResponse('Failed to fetch anomaly stats'),
        },
      },
    },
    '/security/anomalies/evaluate': {
      post: {
        tags: ['Security Anomalies'],
        summary: 'Run anomaly detection evaluation',
        description:
          'Triggers an on-demand pass of the privileged session anomaly detection engine.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Anomaly evaluation completed', freeFormObject),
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
          openApiPathParameter('id', 'Anomaly identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('Anomaly fetched successfully', freeFormObject),
          404: openApiJsonResponse('Anomaly not found'),
          500: openApiJsonResponse('Failed to fetch anomaly'),
        },
      },
      patch: {
        tags: ['Security Anomalies'],
        summary: 'Update anomaly triage status',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Anomaly identifier.'),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/SecurityAnomalyStatusUpdate',
          'New anomaly triage status.',
        ),
        responses: {
          200: openApiJsonResponse('Anomaly updated successfully', freeFormObject),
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
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Anomaly identifier.'),
        ],
        responses: {
          200: openApiJsonResponse('Enforcement action executed', freeFormObject),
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
            freeFormArray,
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
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration fetched successfully',
            freeFormObject,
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
          ),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/AnomalyConfigUpdate',
          'Configuration fields to update.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration updated successfully',
            freeFormObject,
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
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'type',
            'Anomaly config primary key (rule type identifier).',
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Anomaly configuration reset successfully',
            freeFormObject,
          ),
          404: openApiJsonResponse('Anomaly config not found'),
          500: openApiJsonResponse('Failed to reset anomaly configuration'),
        },
      },
    },
  },
};
