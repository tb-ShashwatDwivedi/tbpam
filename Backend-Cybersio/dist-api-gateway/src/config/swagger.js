const path = require('path');
const fs = require('fs');
const swaggerJsdoc = require('swagger-jsdoc');

const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
const defaultPort = process.env.PORT || 8080;

const swaggerDefinition = {
  openapi: '3.0.3',
  info: {
    title: `${gatewayName} API`,
    version: gatewayVersion,
    description:
      'API Gateway for Cybersio Microservices Architecture. ' +
      'Native gateway routes are documented below; proxied microservice traffic is forwarded to upstream services.',
  },
  servers: [
    {
      url: process.env.SWAGGER_SERVER_URL || `http://localhost:${defaultPort}`,
      description: 'API Gateway',
    },
  ],
  tags: [
    { name: 'Gateway', description: 'Health, diagnostics, and gateway metadata' },
    { name: 'Authentication', description: 'User auth, SSO, and session management' },
    { name: 'License', description: 'Platform and product license management' },
    { name: 'LDAP', description: 'LDAP / Active Directory sync' },
    { name: 'Assets', description: 'Asset inventory' },
    { name: 'Audit Logs', description: 'Cybersio audit log queries' },
    { name: 'Third Party', description: 'Third-party URL registry' },
    { name: 'Proxies', description: 'Reverse-proxy routes to downstream microservices' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT access token from POST /api/auth/login or SSO flow',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' },
          message: { type: 'string' },
        },
      },
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
        },
      },
    },
  },
};

const resolveSwaggerApiPaths = () => {
  const candidateDirs = [
    path.join(__dirname, '../docs/swagger'),
    path.join(__dirname, 'docs/swagger'),
    path.join(process.cwd(), 'src/docs/swagger'),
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
