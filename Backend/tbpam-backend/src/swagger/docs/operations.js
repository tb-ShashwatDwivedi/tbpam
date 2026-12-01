import {
  intervalQuery,
  limitQuery,
  openApiJsonResponse,
  openApiPathParameter,
  openApiQueryParameter,
  openApiRequestBody,
  pageQuery,
  searchQuery,
  tbpamTokenSecurity,
  docsPublicSecurity,
} from '../common.js';

export const operationsSwaggerDocs = {
  tags: [
    {
      name: 'Account Discovery',
      description: 'Backend-driven account discovery orchestration and execution history.',
    },
    {
      name: 'Reports',
      description: 'On-demand report generation and recurring report schedule management.',
    },
    {
      name: 'Integrations',
      description: 'External integrations owned by the backend, such as Jira verification.',
    },
    {
      name: 'Asset Requests',
      description: 'Asset and command access request workflows stored and enforced by the backend.',
    },
    {
      name: 'ITSM',
      description: 'ITSM permission request scheduling and lifecycle endpoints.',
    },
    {
      name: 'Script Manager',
      description: 'Script library, execution history, and dashboard endpoints.',
    },
    {
      name: 'Vault HSM',
      description: 'HashiCorp Vault credential metrics for the HSM dashboard.',
    },
  ],
  schemas: {
    AccountDiscoveryRequest: {
      type: 'object',
      properties: {
        request_type: {
          type: 'string',
          enum: ['account_discovery', 'all'],
          example: 'all',
        },
        type: {
          type: 'string',
          enum: ['account_discovery', 'all'],
        },
        asset_name: { type: 'string', example: 'Finance-Server-01' },
      },
    },
    ReportGenerateRequest: {
      type: 'object',
      required: ['type', 'format', 'dateRange'],
      properties: {
        type: { type: 'string', example: 'security_summary' },
        format: { type: 'string', enum: ['PDF', 'CSV', 'XLSX'], example: 'PDF' },
        dateRange: { type: 'string', example: 'last_30_days' },
        table: { type: 'string', example: 'login_logs' },
        emailDistribution: {
          type: 'array',
          items: { type: 'string', format: 'email' },
          description: 'Recipients — email is sent only when `sendEmail` or `emailOnly` is true.',
        },
        sendEmail: {
          type: 'boolean',
          description: 'When true, emails the report to `emailDistribution`. Download-only runs omit this.',
        },
        emailOnly: {
          type: 'boolean',
          description: 'Alias for `sendEmail` (UI Send Email action).',
        },
        generated_by: { type: 'string', example: 'admin' },
      },
    },
    ReportScheduleRequest: {
      type: 'object',
      required: ['name', 'type', 'frequency'],
      properties: {
        name: { type: 'string', example: 'Weekly Login Summary' },
        type: { type: 'string', example: 'security_summary' },
        format: { type: 'string', enum: ['PDF', 'XLSX'], example: 'PDF' },
        frequency: { type: 'string', example: 'Weekly' },
        run_time: { type: 'string', example: '08:00' },
        day_of_week: { type: 'string', example: 'Monday' },
        day_of_month: { type: 'integer', minimum: 1, maximum: 31, example: 15 },
        recipients: {
          type: 'array',
          items: { type: 'string', format: 'email' },
        },
        created_by: { type: 'string', example: 'system' },
        table: { type: 'string', example: 'login_logs' },
        dateRange: { type: 'string', example: 'last_30_days' },
      },
    },
    ScriptCreateRequest: {
      type: 'object',
      required: ['script_name', 'script_content'],
      properties: {
        script_name: { type: 'string', example: 'Disk Usage Check' },
        type: { type: 'string', example: 'bash' },
        tags: {
          oneOf: [
            { type: 'string', example: 'ops,linux' },
            { type: 'array', items: { type: 'string' } },
          ],
        },
        description: { type: 'string' },
        script_content: { type: 'string', example: 'df -h' },
        asset_ids: {
          type: 'array',
          items: { type: 'integer' },
        },
      },
    },
    ScriptRunRequest: {
      type: 'object',
      required: ['asset_ids'],
      properties: {
        asset_ids: {
          type: 'array',
          items: { type: 'integer' },
          example: [101, 205],
        },
      },
    },
    AssetRequestPayload: {
      type: 'object',
      properties: {
        asset_id: { type: 'integer', example: 101 },
        asset_name: { type: 'string', example: 'Finance-Server-01' },
        description: { type: 'string', example: 'Need temporary access for patching.' },
        start_date: { type: 'string', format: 'date-time' },
        end_date: { type: 'string', format: 'date-time' },
        priority: { type: 'string', example: 'high' },
        username: { type: 'string', example: 'alice' },
        role: { type: 'string', example: 'administrator' },
        type: { type: 'string', enum: ['Asset', 'Command'], example: 'Asset' },
        command: { type: 'string', example: 'systemctl restart nginx' },
        status: { type: 'string', example: 'pending' },
        comment: { type: 'string' },
      },
    },
    AssetRequestStatusPayload: {
      type: 'object',
      required: ['status'],
      properties: {
        status: { type: 'string', example: 'approved' },
        comment: { type: 'string', example: 'Approved for the requested maintenance window.' },
        comments: { type: 'string', example: 'Approved for the requested maintenance window.' },
      },
    },
    ItsmTicketRequest: {
      type: 'object',
      required: ['username', 'asset_name', 'asset_ip', 'start_time', 'end_time'],
      properties: {
        username: { type: 'string', example: 'alice' },
        asset_name: { type: 'string', example: 'Finance-Server-01' },
        asset_ip: { type: 'string', example: '192.168.0.19' },
        start_time: { type: 'string', format: 'date-time' },
        end_time: { type: 'string', format: 'date-time' },
      },
    },
  },
  paths: {
    '/account-discovery/stream': {
      get: {
        tags: ['Account Discovery'],
        summary: 'Stream account discovery progress',
        description:
          'Runs account discovery and streams logs and completion events via Server-Sent Events.',
        security: docsPublicSecurity,
        parameters: [
          openApiQueryParameter(
            'request_type',
            'Discovery mode.',
            { type: 'string', enum: ['account_discovery', 'all'] },
          ),
          openApiQueryParameter(
            'type',
            'Alternate field for discovery mode.',
            { type: 'string', enum: ['account_discovery', 'all'] },
          ),
          openApiQueryParameter('asset_name', 'Single asset name to discover.'),
        ],
        responses: {
          200: {
            description:
              'Server-Sent Event stream containing `log`, `done`, and `error` events.',
            content: {
              'text/event-stream': {
                schema: { type: 'string' },
              },
            },
          },
        },
      },
    },
    '/account-discovery/run': {
      post: {
        tags: ['Account Discovery'],
        summary: 'Run account discovery',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/AccountDiscoveryRequest',
          'Account discovery request payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Account discovery completed successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          500: openApiJsonResponse('Account discovery failed'),
        },
      },
    },
    '/account-discovery/accounts': {
      get: {
        tags: ['Account Discovery'],
        summary: 'List discovered accounts',
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('asset_name', 'Asset name filter.'),
          openApiQueryParameter('asset_hostname', 'Asset hostname filter.'),
          openApiQueryParameter('discovery_run_id', 'Discovery run identifier.'),
          pageQuery,
          limitQuery,
          searchQuery,
        ],
        responses: {
          200: openApiJsonResponse(
            'Discovered accounts fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/account-discovery/execution-history': {
      get: {
        tags: ['Account Discovery'],
        summary: 'List account discovery execution history',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('status', 'Execution status filter.'),
          openApiQueryParameter('discovery_run_id', 'Discovery run identifier.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Execution history fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Account Discovery'],
        summary: 'Persist account discovery execution history',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          { type: 'object', additionalProperties: true },
          'Execution history payload to persist.',
        ),
        responses: {
          201: openApiJsonResponse(
            'Execution history created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/account-discovery/execution-history/{id}': {
      get: {
        tags: ['Account Discovery'],
        summary: 'Get account discovery execution history entry',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Execution history identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Execution history entry fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Execution history entry not found'),
        },
      },
    },
    '/reports/generate': {
      post: {
        tags: ['Reports'],
        summary: 'Generate a report on demand',
        description:
          'Builds PDF/CSV for browser download. Calls the notification engine only when `sendEmail`/`emailOnly` is true; scheduled runs always email recipients.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/ReportGenerateRequest',
          'On-demand report request.',
        ),
        responses: {
          201: openApiJsonResponse(
            'Report generated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Report request is invalid'),
        },
      },
    },
    '/reports/history': {
      get: {
        tags: ['Reports'],
        summary: 'List report generation history',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter(
            'trigger',
            'Trigger filter such as `On-demand` or `Scheduled`.',
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Report history fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/reports/stats': {
      get: {
        tags: ['Reports'],
        summary: 'Get report dashboard statistics',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Report stats fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/reports/schedules': {
      get: {
        tags: ['Reports'],
        summary: 'List report schedules',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery],
        responses: {
          200: openApiJsonResponse(
            'Report schedules fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Reports'],
        summary: 'Create a report schedule',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/ReportScheduleRequest',
          'Report schedule payload.',
        ),
        responses: {
          201: openApiJsonResponse(
            'Report schedule created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Report schedule request is invalid'),
        },
      },
    },
    '/reports/schedules/{id}': {
      put: {
        tags: ['Reports'],
        summary: 'Update a report schedule',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Report schedule identifier.', {
            type: 'integer',
          }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/ReportScheduleRequest',
          'Updated schedule payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Report schedule updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Report schedule not found'),
        },
      },
      delete: {
        tags: ['Reports'],
        summary: 'Delete a report schedule',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Report schedule identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse('Report schedule deleted successfully'),
          404: openApiJsonResponse('Report schedule not found'),
        },
      },
    },
    '/reports/schedules/{id}/toggle': {
      patch: {
        tags: ['Reports'],
        summary: 'Toggle a report schedule between active and paused',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Report schedule identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Report schedule status toggled successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Report schedule not found'),
        },
      },
    },
    '/jira/verify/{issueKey}': {
      get: {
        tags: ['Integrations'],
        summary: 'Verify a Jira issue',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('issueKey', 'Jira issue key.', {
            type: 'string',
            example: 'SEC-1024',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Jira issue verified successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Issue key is required'),
        },
      },
    },
    '/asset-requests': {
      get: {
        tags: ['Asset Requests'],
        summary: 'List all asset access requests',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('status', 'Request status filter.'),
          openApiQueryParameter('priority', 'Priority filter.'),
          openApiQueryParameter('type', 'Request type filter.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Asset requests fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Asset Requests'],
        summary: 'Create an asset access request',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/AssetRequestPayload',
          'Asset request payload.',
        ),
        responses: {
          201: openApiJsonResponse(
            'Asset request created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Asset request payload is invalid'),
          409: openApiJsonResponse(
            'User already has access or a pending request for this asset',
          ),
        },
      },
    },
    '/asset-requests/mine': {
      get: {
        tags: ['Asset Requests'],
        summary: 'List requests created by the current user',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('status', 'Request status filter.'),
          openApiQueryParameter('priority', 'Priority filter.'),
          openApiQueryParameter('type', 'Request type filter.'),
          openApiQueryParameter('username', 'Explicit username override.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Current user asset requests fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/asset-requests/logs': {
      get: {
        tags: ['Asset Requests'],
        summary: 'List asset request workflow logs',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('request_id', 'Filter by request identifier.'),
          openApiQueryParameter('asset_id', 'Filter by asset identifier.'),
          openApiQueryParameter('status', 'Filter by workflow status.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Asset request logs fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/asset-requests/stats': {
      get: {
        tags: ['Asset Requests'],
        summary: 'Get asset request dashboard statistics',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Asset request stats fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/asset-requests/access/check': {
      get: {
        tags: ['Asset Requests'],
        summary: 'Check whether a user currently has asset access',
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('username', 'Username to validate.'),
          openApiQueryParameter('asset_id', 'Asset identifier.'),
          openApiQueryParameter('assetId', 'Alternate asset identifier field.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Asset access check completed successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/asset-requests/assets': {
      get: {
        tags: ['Asset Requests'],
        summary: 'List requestable assets',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'Available assets fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/asset-requests/{id}': {
      get: {
        tags: ['Asset Requests'],
        summary: 'Get an asset request',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Asset request identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'Asset request fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Asset request not found'),
        },
      },
      put: {
        tags: ['Asset Requests'],
        summary: 'Update an asset request',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Asset request identifier.', {
            type: 'integer',
          }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/AssetRequestPayload',
          'Updated asset request payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Asset request updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Asset request not found'),
        },
      },
      delete: {
        tags: ['Asset Requests'],
        summary: 'Delete an asset request',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Asset request identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse('Asset request deleted successfully'),
          404: openApiJsonResponse('Asset request not found'),
        },
      },
    },
    '/asset-requests/{id}/status': {
      patch: {
        tags: ['Asset Requests'],
        summary: 'Change the workflow status of an asset request',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Asset request identifier.', {
            type: 'integer',
          }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/AssetRequestStatusPayload',
          'Asset request status payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Asset request status updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Asset request not found'),
        },
      },
    },
    '/command/all-requests': {
      get: {
        tags: ['Asset Requests'],
        summary: 'List all command access requests',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('status', 'Request status filter.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Command requests fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/command-requests/restriction/check': {
      get: {
        tags: ['Asset Requests'],
        summary: 'Check whether a command is restricted for the current user on an asset',
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('username', 'Username to validate.'),
          openApiQueryParameter('asset_id', 'Asset identifier.'),
          openApiQueryParameter('assetId', 'Alternate asset identifier field.'),
          openApiQueryParameter('command', 'Exact command string to validate against ACL policy.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Command restriction check completed successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Missing username, asset_id, or command'),
          409: openApiJsonResponse('Command is not restricted for this user on the asset'),
        },
      },
    },
    '/itsm/tickets': {
      get: {
        tags: ['ITSM'],
        summary: 'List ITSM permission tickets',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery],
        responses: {
          200: openApiJsonResponse(
            'ITSM tickets fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['ITSM'],
        summary: 'Create an ITSM permission ticket',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/ItsmTicketRequest',
          'ITSM ticket payload.',
        ),
        responses: {
          201: openApiJsonResponse(
            'ITSM ticket created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('ITSM ticket payload is invalid'),
        },
      },
    },
    '/itsm/tickets/{id}': {
      get: {
        tags: ['ITSM'],
        summary: 'Get an ITSM permission ticket',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'ITSM ticket identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse(
            'ITSM ticket fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('ITSM ticket not found'),
        },
      },
      delete: {
        tags: ['ITSM'],
        summary: 'Cancel an ITSM permission ticket',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'ITSM ticket identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse('ITSM ticket cancelled successfully'),
          404: openApiJsonResponse('ITSM ticket not found'),
        },
      },
    },
    '/script/create': {
      post: {
        tags: ['Script Manager'],
        summary: 'Create a script',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/ScriptCreateRequest',
          'Script creation payload.',
        ),
        responses: {
          201: openApiJsonResponse('Script created successfully'),
          400: openApiJsonResponse('Script creation payload is invalid'),
        },
      },
    },
    '/script/update/{id}': {
      put: {
        tags: ['Script Manager'],
        summary: 'Update a script',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Script identifier.', {
            type: 'integer',
          }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/ScriptCreateRequest',
          'Updated script payload.',
        ),
        responses: {
          200: openApiJsonResponse('Script updated successfully'),
          400: openApiJsonResponse('Script update payload is invalid'),
        },
      },
    },
    '/script/run/{id}': {
      post: {
        tags: ['Script Manager'],
        summary: 'Execute a script on selected assets',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Script identifier.', {
            type: 'integer',
          }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/ScriptRunRequest',
          'Script execution payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Script execution started successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          403: openApiJsonResponse('No valid assets were selected'),
          404: openApiJsonResponse('Script not found'),
        },
      },
    },
    '/script/delete/{id}': {
      delete: {
        tags: ['Script Manager'],
        summary: 'Delete a script',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Script identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse('Script deleted successfully'),
          404: openApiJsonResponse('Script not found'),
        },
      },
    },
    '/script/history': {
      get: {
        tags: ['Script Manager'],
        summary: 'List script execution history',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'Script execution history fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/script': {
      get: {
        tags: ['Script Manager'],
        summary: 'List saved scripts',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'Scripts fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/script/dashboard': {
      get: {
        tags: ['Script Manager'],
        summary: 'Get script dashboard metrics',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Script dashboard metrics fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/vault/hsm-dashboard-metrics': {
      get: {
        tags: ['Vault HSM'],
        summary: 'Get all HSM dashboard KPI metrics',
        description:
          'Returns total managed credentials, rotation today, escrow entries, and break-glass readiness in one response. When Vault is down, still returns HTTP 200 with `vault_unavailable: true` and zeroed KV counts; rotation and SoftHSM metrics continue from Postgres/HSM host.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'HSM dashboard metrics fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/vault/total-managed-credentials': {
      get: {
        tags: ['Vault HSM'],
        summary: 'Count managed credentials across KV secret engines',
        description:
          'Lists KV mounts from Vault, recursively lists metadata keys per mount, and returns the total leaf secret count.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Total managed credentials counted successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/vault/rotation-today': {
      get: {
        tags: ['Vault HSM'],
        summary: 'Get password rotation events for today',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Rotation events for today fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/vault/escrow-entries': {
      get: {
        tags: ['Vault HSM'],
        summary: 'Count escrow entries on the vault VM',
        description:
          'SSHs to the Vault/HSM Docker host and lists ESCROW_DIR inside HSM_CONTAINER_NAME (docker exec). A missing directory counts as zero entries.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Escrow entries counted successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/vault/break-glass-readiness': {
      get: {
        tags: ['Vault HSM'],
        summary: 'Get break-glass SoftHSM readiness',
        description:
          'SSHs to the Vault/HSM Docker host and runs softhsm2-util --show-slots inside HSM_CONTAINER_NAME. Readiness is true when any slot has Token present: yes. Also returns glass-break HSM events for today.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Break-glass readiness fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
  },
};
