import {
  docsPublicSecurity,
  limitQuery,
  openApiHtmlResponse,
  openApiJsonResponse,
  openApiQueryParameter,
  openApiRequestBody,
  pageQuery,
  searchQuery,
  tbpamTokenSecurity,
} from '../common.js';

export const systemSwaggerDocs = {
  tags: [
    {
      name: 'Docs',
      description: 'Swagger UI and raw OpenAPI specification endpoints.',
    },
    {
      name: 'Authentication',
      description: 'Public authentication endpoints exposed by the backend.',
    },
    {
      name: 'System',
      description:
        'Backend system health, streaming charts, and workbench assets. On startup: Guacamole admin bootstrap, permission catalog seed, then IAM role seed via CyberSIO `POST /v2/api/roles/by-permission-keys` on `CYBERSIO_API_URL` (same host as permission seed; `productName` `tbpam`, `permissionKeys` `tbpam.administer.administer` in `data/iam-bootstrap.json`) (`TBPAM_IAM_BOOTSTRAP=false` to disable). Permission catalog seed runs first.',
    },
    {
      name: 'Users',
      description: 'Service-to-service user management endpoints owned by the backend.',
    },
  ],
  schemas: {
    CybersioUserUpdateRequest: {
      type: 'object',
      required: ['username'],
      properties: {
        username: { type: 'string', example: 'pa3m' },
        password: { type: 'string', format: 'password', example: 'newPassword123!' },
        email: { type: 'string', format: 'email', example: 'iaoshfidsof@gmail.com' },
        disabled: { type: 'boolean', example: false },
        attributes: {
          type: 'object',
          additionalProperties: { type: 'string' },
          properties: {
            'guac-full-name': { type: 'string', example: 'pa3m' },
            'guac-email-address': { type: 'string', format: 'email', example: 'iaoshfidsof@gmail.com' },
            'guac-organization': { type: 'string', example: 'Tech Bridge' },
            timezone: { type: 'string', example: 'Indian/Antananarivo' },
          },
        },
      },
    },
    PamUserGetResponse: {
      type: 'object',
      properties: {
        status: { type: 'integer', example: 200 },
        message: { type: 'string', example: 'User details fetched successfully' },
        data: {
          type: 'object',
          properties: {
            user_detail: { type: 'object', additionalProperties: true },
            userIdentitySource: {
              type: 'string',
              enum: ['postgresql', 'ldap', 'ldap-postgresql'],
              description:
                'Whether profile fields were loaded from the JDBC store, LDAP/AD, or both (merged).',
            },
          },
        },
      },
    },
  },
  paths: {
    '/docs': {
      get: {
        tags: ['Docs'],
        summary: 'Open interactive Swagger UI',
        security: docsPublicSecurity,
        responses: {
          200: openApiHtmlResponse('Interactive Swagger UI page.'),
        },
      },
    },
    '/docs/swagger.json': {
      get: {
        tags: ['Docs'],
        summary: 'Fetch the OpenAPI specification',
        security: docsPublicSecurity,
        responses: {
          200: {
            description: 'Raw OpenAPI JSON document.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  additionalProperties: true,
                },
              },
            },
          },
        },
      },
    },
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Check backend health',
        security: docsPublicSecurity,
        responses: {
          200: {
            description: 'Plain-text health response returned by the app entrypoint.',
            content: {
              'text/plain': {
                schema: {
                  type: 'string',
                  example: 'OK',
                },
              },
            },
          },
        },
      },
    },
    '/users/{id}/permissions': {
      patch: {
        tags: ['Users'],
        summary: 'Set a user system permissions from IAM keys',
        description:
          'GET then PATCH Guacamole `/systemPermissions`. Only `tbpam.administer` and `tbpam.assets.create` are accepted.',
        security: tbpamTokenSecurity,
        parameters: [
          {
            in: 'path',
            name: 'id',
            required: true,
            description: 'Guacamole username',
            schema: { type: 'string' },
          },
        ],
        requestBody: openApiRequestBody(
          {
            type: 'object',
            required: ['keys'],
            properties: {
              keys: {
                type: 'array',
                items: { type: 'string' },
                example: ['tbpam.administer', 'tbpam.assets.create'],
              },
            },
          },
          'IAM permission codes for this user.',
          true,
          { keys: ['tbpam.assets.create'] },
        ),
        responses: {
          200: openApiJsonResponse(
            'Guacamole systemPermissions patched',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('keys is required'),
        },
      },
    },
    '/core-permissions/sync': {
      post: {
        tags: ['Users'],
        summary: 'Sync IAM grants onto tbpam-core systemPermissions',
        description:
          'Re-sync Guacamole systemPermissions for users on the profile or role (uses `TBPAM_CORE_URLS`). IAM changes are never rolled back when sync fails. Common `results[].reason` values: `user-not-on-core` (create user in PAM Users), `effective-permissions` (IAM API error — falls back to profile/role union), `admin-token` / `core` (check `TBPAM_CORE_URLS` and `TBPAM_CORE_API_ADMIN_*`).',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          {
            type: 'object',
            properties: {
              usernames: { type: 'array', items: { type: 'string' }, example: ['alice'] },
              userIds: { type: 'array', items: { type: 'string' } },
              roleId: { type: 'string' },
              keys: {
                type: 'array',
                items: { type: 'string' },
                description:
                  'Optional override — only `tbpam.administer` and `tbpam.assets.create` are applied on core.',
              },
              permissionIds: {
                type: 'array',
                items: { type: 'string' },
                description:
                  'Optional — permission UUIDs from the role save payload; used to resolve `tbpam.administer` before IAM read-after-write catches up.',
              },
              mapFromRole: {
                type: 'boolean',
                description:
                  'When true with `roleId`, apply core grants from the role\'s IAM permission list (not effective-permissions). Auto-enabled when `permissionIds` is sent.',
              },
            },
          },
          'Identify users by username, CyberSIO user id, or every profile that includes this roleId. Uses `TBPAM_CORE_URLS` for Guacamole PATCH. Forwards caller JWT for IAM reads (required when `CYBERSIO_SERVICE_KEY` is not accepted).',
          true,
          { roleId: 'role-uuid' },
        ),
        responses: {
          200: openApiJsonResponse(
            'Core permission sync attempted',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('usernames, userIds, or roleId is required'),
        },
      },
    },
    '/users/cyb-update': {
      post: {
        tags: ['Users'],
        summary: 'Update a Guacamole user from Cybersio by username',
        description:
          'Service-to-service update used by Cybersio. Accepts `{ username, password, email }`, loads the existing Guacamole user, merges the fields, writes via updateUser, and records an admin activity audit log. Does not sync back to Cybersio.',
        security: docsPublicSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/CybersioUserUpdateRequest',
          'Cybersio user update payload. Username is required; password and email are optional but at least one updatable field must be present.',
          true,
          {
            username: 'pa3m',
            password: 'newPassword123!',
            email: 'iaoshfidsof@gmail.com',
          },
        ),
        responses: {
          200: openApiJsonResponse(
            'User updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('username is required'),
        },
      },
    },
    '/getAuthToken': {
      get: {
        tags: ['Authentication'],
        summary: 'Request a TBPAM auth token',
        description:
          'Authenticates a user against TBPAM core and returns the login payload. The backend also expects the client IP in the `x-forwarded-for` header.',
        security: docsPublicSecurity,
        parameters: [
          openApiQueryParameter(
            'username',
            'TBPAM username.',
            { type: 'string', example: 'admin' },
          ),
          openApiQueryParameter(
            'password',
            'TBPAM password.',
            { type: 'string', format: 'password', example: 'secret' },
          ),
          openApiQueryParameter(
            'guac-totp',
            'Optional TOTP code for multi-factor authentication.',
            { type: 'string', example: '123456' },
          ),
          {
            in: 'header',
            name: 'x-forwarded-for',
            required: true,
            description:
              'Client IP address forwarded by the gateway or reverse proxy.',
            schema: {
              type: 'string',
              example: '192.168.0.19',
            },
          },
        ],
        responses: {
          200: openApiJsonResponse(
            'Authentication token fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          403: openApiJsonResponse(
            'Request rejected because the forwarded client IP is missing or blocked',
          ),
          500: openApiJsonResponse(
            'Authentication failed due to an unexpected backend error',
          ),
        },
      },
    },
    '/sso-session': {
      post: {
        tags: ['Authentication'],
        servers: [{ url: '/internal', description: 'Service-to-service mount' }],
        summary: 'Mint a Guacamole session after CyberSIO SSO',
        description:
          'Gateway-only. Requires INTERNAL_SERVICE_SECRET HMAC headers (X-Internal-Timestamp, X-Internal-Signature) and X-Forwarded-For. Sets X-Auth-Request-User on the Guacamole token request and does not call CyberSIO login.',
        requestBody: openApiRequestBody(
          { type: 'object', required: ['username'], properties: { username: { type: 'string', example: 'jsmith' } } },
          'Lowercased Guacamole username.',
          true,
          { username: 'jsmith' },
        ),
        responses: {
          200: openApiJsonResponse('Guacamole auth token', { $ref: '#/components/schemas/FreeFormObject' }),
          400: openApiJsonResponse('username is required'),
          401: openApiJsonResponse('Missing or bad internal signature'),
          403: openApiJsonResponse('Client IP missing or blocked'),
          503: openApiJsonResponse('INTERNAL_SERVICE_SECRET is not set'),
        },
      },
    },
    '/chart_data': {
      get: {
        tags: ['System'],
        summary: 'Stream dashboard chart metrics',
        description: 'Streams live dashboard metrics using Server-Sent Events.',
        security: docsPublicSecurity,
        parameters: [
          openApiQueryParameter(
            'after',
            'Relative start point used by the metrics backend.',
            { type: 'integer', example: -50 },
          ),
          openApiQueryParameter(
            'before',
            'Relative end point used by the metrics backend.',
            { type: 'integer', example: 0 },
          ),
          openApiQueryParameter(
            'points',
            'Maximum datapoints per chart series.',
            { type: 'integer', example: 300 },
          ),
        ],
        responses: {
          200: {
            description:
              'Server-Sent Event stream containing `disk_space`, `ram_usage`, `cpu_usage`, and `system_io_usage` events.',
            content: {
              'text/event-stream': {
                schema: { type: 'string' },
              },
            },
          },
        },
      },
    },
    '/dashboard/login-attempts-weekly': {
      get: {
        tags: ['System'],
        summary: 'Get login attempts for the last 7 days',
        description:
          'Returns daily successful and failed login counts for the grouped bar chart.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Weekly login attempts fetched successfully',
            {
              type: 'object',
              properties: {
                period: { type: 'string', example: '7d' },
                series: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      day: { type: 'string', example: 'Mon' },
                      date: { type: 'string', example: '2026-05-26' },
                      day_epoch: { type: 'integer', example: 1748217600 },
                      successful: { type: 'integer', example: 12 },
                      failed: { type: 'integer', example: 3 },
                    },
                  },
                },
              },
            },
          ),
        },
      },
    },
    '/dashboard/connection-trends-by-protocol': {
      get: {
        tags: ['System'],
        summary: 'Get connection trends by protocol for today',
        description:
          'Returns SSH, RDP, and total connection counts grouped in 6-hour buckets for the current day.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Connection trends by protocol fetched successfully',
            {
              type: 'object',
              properties: {
                period: { type: 'string', example: 'today' },
                series: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      time: { type: 'string', example: '06:00' },
                      hour: { type: 'integer', example: 6 },
                      ssh: { type: 'integer', example: 8 },
                      rdp: { type: 'integer', example: 5 },
                      total: { type: 'integer', example: 13 },
                    },
                  },
                },
              },
            },
          ),
        },
      },
    },
    '/workbench/assets': {
      get: {
        tags: ['System'],
        summary: 'List workbench assets',
        description:
          'Backend-backed asset listing used by the workbench UI. With `user_scoped=true` the listing is limited to the connections the signed-in user may read (a Guacamole READ grant on the user or on one of their groups); holders of the ADMINISTER system permission keep the full listing.',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter('protocol', 'Filter by connection protocol.'),
          openApiQueryParameter('auth_mode', 'Filter by auth mode (static, domain, vault).'),
          openApiQueryParameter('eligibility', 'Filter by eligibility such as `ssh_or_vault`.'),
          openApiQueryParameter(
            'user_scoped',
            'When `true` or `1`, return only the assets the current user is permitted to access.',
            { type: 'string', enum: ['true', '1'] },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Workbench assets fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
  },
};
