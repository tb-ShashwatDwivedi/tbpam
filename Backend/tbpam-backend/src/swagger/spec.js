import swaggerJsdoc from 'swagger-jsdoc';
import { baseSchemas, baseSecuritySchemes } from './common.js';
import { monitoringSwaggerDocs } from './docs/monitoring.js';
import { notificationsSwaggerDocs } from './docs/notifications.js';
import { operationsSwaggerDocs } from './docs/operations.js';
import { securitySwaggerDocs } from './docs/security.js';
import { systemSwaggerDocs } from './docs/system.js';
import { vaultBrokerSwaggerDocs } from './docs/vaultBroker.js';
import { scannersSwaggerDocs } from './docs/scanners.js';
import { iamSwaggerDocs } from './docs/iam.js';

const swaggerSections = [
  systemSwaggerDocs,
  iamSwaggerDocs,
  monitoringSwaggerDocs,
  notificationsSwaggerDocs,
  operationsSwaggerDocs,
  securitySwaggerDocs,
  vaultBrokerSwaggerDocs,
  scannersSwaggerDocs,
];

const uniqueTagsByName = (tags) => {
  const tagMap = new Map();

  tags.forEach((tag) => {
    if (!tag?.name) {
      return;
    }

    tagMap.set(tag.name, tag);
  });

  return Array.from(tagMap.values());
};

const mergeSwaggerSections = (sections) =>
  sections.reduce(
    (accumulator, section) => ({
      tags: uniqueTagsByName([
        ...accumulator.tags,
        ...(section.tags || []),
      ]),
      schemas: {
        ...accumulator.schemas,
        ...(section.schemas || {}),
      },
      paths: {
        ...accumulator.paths,
        ...(section.paths || {}),
      },
    }),
    {
      tags: [],
      schemas: {},
      paths: {},
    },
  );

export const buildSwaggerSpec = () => {
  const mergedSections = mergeSwaggerSections(swaggerSections);

  return swaggerJsdoc({
    definition: {
      openapi: '3.0.3',
      info: {
        title: 'TBPAM Backend API',
        version: '1.0.0',
        description:
          'OpenAPI documentation for backend-owned TBPAM routes and backend-managed integrations.',
      },
      servers: [
        {
          url: '/v1/tbpam',
          description: 'Mounted TBPAM backend base path',
        },
      ],
      tags: mergedSections.tags,
      components: {
        securitySchemes: baseSecuritySchemes,
        schemas: {
          ...baseSchemas,
          ...mergedSections.schemas,
        },
      },
      paths: mergedSections.paths,
    },
    apis: [],
  });
};

export const swaggerSpec = buildSwaggerSpec();
