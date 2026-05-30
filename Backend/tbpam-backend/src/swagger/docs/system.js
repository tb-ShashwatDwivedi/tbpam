import {
  docsPublicSecurity,
  limitQuery,
  openApiHtmlResponse,
  openApiJsonResponse,
  openApiQueryParameter,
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
      description: 'Backend system health, streaming charts, and workbench assets.',
    },
  ],
  schemas: {},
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
        description: 'Backend-backed asset listing used by the workbench UI.',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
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
