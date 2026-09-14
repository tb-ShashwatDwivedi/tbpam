const path = require('path');
const fs = require('fs');
const swaggerJsdoc = require('swagger-jsdoc');

const serviceName = process.env.SERVICE_NAME || 'ai-soc-service';
const serviceVersion = process.env.SERVICE_VERSION || '1.0.0';
const defaultPort = process.env.PORT || 9010;

const swaggerDefinition = {
  openapi: '3.0.3',
  info: {
    title: `${serviceName} API`,
    version: serviceVersion,
    description:
      'AI-SOC OpenSearch analytics microservice. ' +
      'Provides rarity, anomaly, risk, detector, baseline, and login analytics over date ranges.',
  },
  servers: [
    {
      url: process.env.SWAGGER_SERVER_URL || `http://localhost:${defaultPort}`,
      description: 'AI-SOC service',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health checks' },
    { name: 'Rarity', description: 'Rarity score and rare-entity analytics' },
    { name: 'Baselines', description: 'Host, IP, and process baseline analytics' },
    { name: 'Anomalies', description: 'Anomaly detection metrics and top entities' },
    { name: 'Risk', description: 'Risk distribution and top-risk entities' },
    { name: 'Detectors', description: 'Detector performance, coverage, and efficiency' },
    { name: 'Auth Analytics', description: 'Login attempt analytics' },
  ],
  components: {
    parameters: {
      DateFrom: {
        name: 'date_from',
        in: 'query',
        required: false,
        schema: { type: 'string', format: 'date-time' },
        description: 'Inclusive start of the `@timestamp` range filter (ISO 8601)',
        example: '2026-07-01T00:00:00.000Z',
      },
      DateTo: {
        name: 'date_to',
        in: 'query',
        required: false,
        schema: { type: 'string', format: 'date-time' },
        description: 'Inclusive end of the `@timestamp` range filter (ISO 8601)',
        example: '2026-07-15T23:59:59.999Z',
      },
      Page: {
        name: 'page',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, default: 1 },
        description: '1-based page number for list endpoints',
        example: 1,
      },
      Limit: {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: 100, default: 15 },
        description: 'Page size for list endpoints (max 100)',
        example: 15,
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string' },
          error: {},
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 15 },
          total: { type: 'integer', example: 120 },
          totalPages: { type: 'integer', example: 8 },
        },
      },
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            description: 'OpenSearch search response body (hits, aggregations, etc.)',
            type: 'object',
            additionalProperties: true,
          },
        },
      },
      PaginatedSuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            description: 'OpenSearch search response body for the current page',
            type: 'object',
            additionalProperties: true,
          },
          pagination: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'healthy' },
          message: { type: 'string', example: 'AI-SOC is running' },
        },
      },
    },
    responses: {
      Success: {
        description: 'Successful analytics response',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/SuccessResponse' },
          },
        },
      },
      PaginatedSuccess: {
        description: 'Successful paginated analytics response',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/PaginatedSuccessResponse' },
          },
        },
      },
      ServerError: {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
          },
        },
      },
    },
  },
};

const resolveSwaggerApiPaths = () => {
  const candidateDirs = [
    path.join(__dirname, '../docs/swagger'),
    path.join(__dirname, 'docs/swagger'),
    path.join(process.cwd(), 'docs/swagger'),
  ];

  const docsDir = candidateDirs.find((dir) => fs.existsSync(dir));
  if (!docsDir) {
    return [path.join(__dirname, '../docs/swagger/**/*.js')];
  }

  return [path.join(docsDir, '**/*.js')];
};

const swaggerOptions = {
  definition: swaggerDefinition,
  apis: resolveSwaggerApiPaths(),
};

let cachedSpec = null;

const buildSwaggerSpec = (req) => {
  const spec = swaggerJsdoc(swaggerOptions);

  if (req) {
    const protocol = req.protocol || 'http';
    const host = req.get('host');
    if (host) {
      spec.servers = [
        {
          url: process.env.SWAGGER_SERVER_URL || `${protocol}://${host}`,
          description: 'Current host',
        },
      ];
    }
  }

  return spec;
};

const getSwaggerSpec = (req) => {
  if (!req && cachedSpec) {
    return cachedSpec;
  }

  const spec = buildSwaggerSpec(req);

  if (!req) {
    cachedSpec = spec;
  }

  return spec;
};

module.exports = {
  swaggerDefinition,
  swaggerOptions,
  getSwaggerSpec,
};
