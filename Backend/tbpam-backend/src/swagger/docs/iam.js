import {
  openApiJsonResponse,
  openApiPathParameter,
  openApiQueryParameter,
  tbpamTokenSecurity,
} from '../common.js';

const iamProxyDescription =
  'Proxy to CyberSIO `/v2/api/*`. Forwards the caller\'s Bearer JWT (or `access_token` header) plus optional service key. Gated by `tbpam.roles.*`, `tbpam.permissions.read`, or `tbpam.profiles.*` (`tbpam.administer` implies them).';

export const iamSwaggerDocs = {
  tags: [
    {
      name: 'IAM',
      description: 'tbPAM-gated proxy for identity roles, profiles, and permission assignment.',
    },
  ],
  schemas: {},
  paths: {
    '/iam/permissions': {
      get: {
        tags: ['IAM'],
        summary: 'List identity permissions for tbPAM role assignment',
        description: `${iamProxyDescription} Requires \`tbpam.permissions.read\` or \`tbpam.roles.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('page', 'Page index', { type: 'integer', example: 0 }),
          openApiQueryParameter('limit', 'Page size', { type: 'integer', example: 15 }),
          openApiQueryParameter('product', 'Product code filter', { type: 'string', example: 'tbpam' }),
          openApiQueryParameter('status', 'active | inactive | all'),
          openApiQueryParameter('search', 'Free-text search'),
        ],
        responses: {
          200: openApiJsonResponse('Identity permission list'),
          403: openApiJsonResponse('Missing tbpam.permissions.read or tbpam.roles.read'),
        },
      },
    },
    '/iam/roles': {
      get: {
        tags: ['IAM'],
        summary: 'List tbPAM roles',
        description: `${iamProxyDescription} Requires \`tbpam.roles.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('page', 'Page index', { type: 'integer', example: 0 }),
          openApiQueryParameter('limit', 'Page size', { type: 'integer', example: 15 }),
          openApiQueryParameter('product', 'Product code filter', { type: 'string', example: 'tbpam' }),
          openApiQueryParameter('status', 'active | inactive | all'),
          openApiQueryParameter('search', 'Free-text search'),
        ],
        responses: {
          200: openApiJsonResponse('Identity role list'),
          403: openApiJsonResponse('Missing tbpam.roles.read'),
        },
      },
      post: {
        tags: ['IAM'],
        summary: 'Create a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.roles.update\`.`,
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Created role'),
          403: openApiJsonResponse('Missing tbpam.roles.update'),
        },
      },
    },
    '/iam/roles/{id}': {
      get: {
        tags: ['IAM'],
        summary: 'Get a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.roles.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Role id')],
        responses: {
          200: openApiJsonResponse('Role record'),
          403: openApiJsonResponse('Missing tbpam.roles.read'),
        },
      },
      patch: {
        tags: ['IAM'],
        summary: 'Update a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.roles.update\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Role id')],
        responses: {
          200: openApiJsonResponse('Updated role'),
          403: openApiJsonResponse('Missing tbpam.roles.update'),
        },
      },
      delete: {
        tags: ['IAM'],
        summary: 'Delete a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.roles.update\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Role id')],
        responses: {
          200: openApiJsonResponse('Deleted'),
          403: openApiJsonResponse('Missing tbpam.roles.update'),
        },
      },
    },
    '/iam/profiles': {
      get: {
        tags: ['IAM'],
        summary: 'List tbPAM profiles',
        description: `${iamProxyDescription} Requires \`tbpam.profiles.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('page', 'Page index', { type: 'integer', example: 0 }),
          openApiQueryParameter('limit', 'Page size', { type: 'integer', example: 15 }),
          openApiQueryParameter('product', 'Product code filter', { type: 'string', example: 'tbpam' }),
          openApiQueryParameter('status', 'active | inactive | all'),
          openApiQueryParameter('search', 'Free-text search'),
        ],
        responses: {
          200: openApiJsonResponse('Identity profile list'),
          403: openApiJsonResponse('Missing tbpam.profiles.read'),
        },
      },
      post: {
        tags: ['IAM'],
        summary: 'Create a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profiles.update\`.`,
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Created profile'),
          403: openApiJsonResponse('Missing tbpam.profiles.update'),
        },
      },
    },
    '/iam/profiles/{id}': {
      get: {
        tags: ['IAM'],
        summary: 'Get a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profiles.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Profile id')],
        responses: {
          200: openApiJsonResponse('Profile record'),
          403: openApiJsonResponse('Missing tbpam.profiles.read'),
        },
      },
      patch: {
        tags: ['IAM'],
        summary: 'Update a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profiles.update\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Profile id')],
        responses: {
          200: openApiJsonResponse('Updated profile'),
          403: openApiJsonResponse('Missing tbpam.profiles.update'),
        },
      },
      delete: {
        tags: ['IAM'],
        summary: 'Delete a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profiles.update\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Profile id')],
        responses: {
          200: openApiJsonResponse('Deleted'),
          403: openApiJsonResponse('Missing tbpam.profiles.update'),
        },
      },
    },
    '/iam/permissions/meta/products': {
      // Served locally in iamMetaController (no IAM peer proxy).
      get: {
        tags: ['IAM'],
        summary: 'IAM form product list (tbPAM stub)',
        description:
          'Served by tbPAM so role/profile forms do not call CyberSIO `cybersio.permission.read`. `id` is the CyberSIO product UUID when resolvable — never the code `tbpam`.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Product options for IAM forms'),
        },
      },
    },
    '/iam/permissions/meta/actions': {
      get: {
        tags: ['IAM'],
        summary: 'IAM form action list (stub)',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Action options for IAM forms'),
        },
      },
    },
  },
};
