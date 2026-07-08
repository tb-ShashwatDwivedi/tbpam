export const openApiQueryParameter = (
  name,
  description,
  schema = { type: 'string' },
) => ({
  in: 'query',
  name,
  required: false,
  description,
  schema,
});

export const openApiPathParameter = (
  name,
  description,
  schema = { type: 'string' },
) => ({
  in: 'path',
  name,
  required: true,
  description,
  schema,
});

export const openApiRequestBody = (
  schemaRefOrSchema,
  description,
  required = true,
  example = undefined,
) => ({
  required,
  description,
  content: {
    'application/json': {
      schema: typeof schemaRefOrSchema === 'string'
        ? { $ref: schemaRefOrSchema }
        : schemaRefOrSchema,
      ...(example !== undefined ? { example } : {}),
    },
  },
});

export const openApiJsonResponse = (
  description,
  dataSchema = null,
  { paginated = false, contentType = 'application/json', example = undefined } = {},
) => ({
  description,
  content: {
    [contentType]: {
      schema: {
        allOf: [
          { $ref: '#/components/schemas/StandardResponse' },
          {
            type: 'object',
            properties: {
              ...(dataSchema ? { data: dataSchema } : {}),
              ...(paginated
                ? { pagination: { $ref: '#/components/schemas/Pagination' } }
                : {}),
            },
          },
        ],
      },
      ...(example !== undefined ? { example } : {}),
    },
  },
});

export const openApiHtmlResponse = (description) => ({
  description,
  content: {
    'text/html': {
      schema: {
        type: 'string',
      },
    },
  },
});

export const buildExportResponse = (description) =>
  openApiJsonResponse(description, {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: true,
    },
  });

export const docsPublicSecurity = [];
export const tbpamTokenSecurity = [{ tbpamToken: [] }];
export const xApiKeySecurity = [{ xApiKey: [] }];

export const pageQuery = openApiQueryParameter(
  'page',
  'Zero-based page number.',
  {
    type: 'integer',
    minimum: 0,
    example: 0,
  },
);

export const limitQuery = openApiQueryParameter(
  'limit',
  'Maximum rows to return per page.',
  {
    type: 'integer',
    minimum: 1,
    example: 10,
  },
);

export const searchQuery = openApiQueryParameter(
  'search',
  'Free-text search across supported columns.',
);

export const intervalQuery = openApiQueryParameter(
  'interval',
  'Relative time window such as `1d`, `7d`, or `30d`.',
  {
    type: 'string',
    example: '7d',
  },
);

export const baseSecuritySchemes = {
  tbpamToken: {
    type: 'apiKey',
    in: 'header',
    name: 'tbpam_token',
    description:
      'Authenticated TBPAM session token injected into protected backend requests.',
  },
  xApiKey: {
    type: 'apiKey',
    in: 'header',
    name: 'x-api-key',
    description: 'API key required by the tbPAM Vault endpoints.',
  },
};

export const baseSchemas = {
  StandardResponse: {
    type: 'object',
    properties: {
      status: { type: 'integer', example: 200 },
      success: { type: 'boolean', example: true },
      message: {
        type: 'string',
        example: 'Operation completed successfully',
      },
    },
  },
  Pagination: {
    type: 'object',
    properties: {
      totalRecords: { type: 'integer', example: 42 },
      totalPages: { type: 'integer', example: 5 },
      currentPage: { type: 'integer', example: 0 },
      limit: { type: 'integer', example: 10 },
      hasNextPage: { type: 'boolean', example: true },
      hasPreviousPage: { type: 'boolean', example: false },
    },
  },
  FreeFormObject: {
    type: 'object',
    additionalProperties: true,
  },
};
