import {
  openApiJsonResponse,
  openApiPathParameter,
  openApiQueryParameter,
  tbpamTokenSecurity,
} from '../common.js';

const iamProxyDescription =
  'Proxy to CyberSIO `/v2/api/*`. Forwards the caller\'s Bearer JWT (or `access_token` header) plus optional service key. Gated by `tbpam.role.*`, `tbpam.permission.*`, `tbpam.profile.*`, or `tbpam.users.*` CRUD keys (`tbpam.administer` implies them). Successful POST/PATCH/PUT/DELETE on roles, profiles, or users triggers background Guacamole sync from each user\'s IAM effective permissions (`tbpam.administer` → ADMINISTER, `tbpam.assets.create` → CREATE_CONNECTION).';

export const iamSwaggerDocs = {
  tags: [
    {
      name: 'IAM',
      description: 'tbPAM-gated proxy for identity roles, profiles, and permission assignment.',
    },
  ],
  schemas: {},
  paths: {
    '/identity-permissions': {
      get: {
        tags: ['IAM'],
        summary: 'List identity permissions for tbPAM role assignment',
        description: `${iamProxyDescription} Requires \`tbpam.permission.read\` or \`tbpam.role.read\`.`,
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
          403: openApiJsonResponse('Missing tbpam.permission.read or tbpam.role.read'),
        },
      },
    },
    '/roles': {
      get: {
        tags: ['IAM'],
        summary: 'List tbPAM roles',
        description: `${iamProxyDescription} Requires \`tbpam.role.read\`.`,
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
          403: openApiJsonResponse('Missing tbpam.role.read'),
        },
      },
      post: {
        tags: ['IAM'],
        summary: 'Create a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.role.create\`.`,
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Created role'),
          403: openApiJsonResponse('Missing tbpam.role.create'),
        },
      },
    },
    '/roles/{id}': {
      get: {
        tags: ['IAM'],
        summary: 'Get a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.role.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Role id')],
        responses: {
          200: openApiJsonResponse('Role record'),
          403: openApiJsonResponse('Missing tbpam.role.read'),
        },
      },
      patch: {
        tags: ['IAM'],
        summary: 'Update a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.role.update\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Role id')],
        responses: {
          200: openApiJsonResponse('Updated role'),
          403: openApiJsonResponse('Missing tbpam.role.update'),
        },
      },
      delete: {
        tags: ['IAM'],
        summary: 'Delete a tbPAM role',
        description: `${iamProxyDescription} Requires \`tbpam.role.delete\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Role id')],
        responses: {
          200: openApiJsonResponse('Deleted'),
          403: openApiJsonResponse('Missing tbpam.role.delete'),
        },
      },
    },
    '/profiles': {
      get: {
        tags: ['IAM'],
        summary: 'List tbPAM profiles',
        description: `${iamProxyDescription} Requires \`tbpam.profile.read\`.`,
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
          403: openApiJsonResponse('Missing tbpam.profile.read'),
        },
      },
      post: {
        tags: ['IAM'],
        summary: 'Create a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profile.create\`.`,
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('Created profile'),
          403: openApiJsonResponse('Missing tbpam.profile.create'),
        },
      },
    },
    '/profiles/{id}': {
      get: {
        tags: ['IAM'],
        summary: 'Get a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profile.read\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Profile id')],
        responses: {
          200: openApiJsonResponse('Profile record'),
          403: openApiJsonResponse('Missing tbpam.profile.read'),
        },
      },
      patch: {
        tags: ['IAM'],
        summary: 'Update a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profile.update\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Profile id')],
        responses: {
          200: openApiJsonResponse('Updated profile'),
          403: openApiJsonResponse('Missing tbpam.profile.update'),
        },
      },
      delete: {
        tags: ['IAM'],
        summary: 'Delete a tbPAM profile',
        description: `${iamProxyDescription} Requires \`tbpam.profile.delete\`.`,
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'Profile id')],
        responses: {
          200: openApiJsonResponse('Deleted'),
          403: openApiJsonResponse('Missing tbpam.profile.delete'),
        },
      },
    },
    '/session/me': {
      get: {
        tags: ['IAM'],
        summary: 'Current IAM session (roles + effective permissions)',
        description:
          'Proxies CyberSIO `GET /v2/api/auth/me` using the caller JWT. Used by the PAM UI on load.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse('User profile with effectivePermissions and roles'),
          401: openApiJsonResponse('Missing access token'),
          503: openApiJsonResponse('IAM peer not configured'),
        },
      },
    },
    '/permissions/meta/products': {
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
    '/permissions/meta/actions': {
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
