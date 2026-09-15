import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './spec.js';

/** TYPE=production disables /docs; TYPE=development (default) keeps them public. */
export const isSwaggerEnabled = () =>
  String(process.env.TYPE || 'development').trim().toLowerCase() !== 'production';

const SWAGGER_JSON_URL = '/v1/tbpam/docs/swagger.json';

const swaggerUiOptions = {
  customSiteTitle: 'TBPAM Backend Swagger',
  explorer: true,
  swaggerUrl: SWAGGER_JSON_URL,
  swaggerOptions: {
    url: SWAGGER_JSON_URL,
    docExpansion: 'list',
    persistAuthorization: true,
    displayRequestDuration: true,
  },
};

const swaggerUiHandler = swaggerUi.setup(swaggerSpec, swaggerUiOptions);

export const registerSwaggerRoutes = (router) => {
  if (!isSwaggerEnabled()) {
    return router;
  }

  router.get('/docs/swagger.json', (req, res) => {
    return res.status(200).json(swaggerSpec);
  });

  router.use(
    '/docs',
    swaggerUi.serveFiles(swaggerSpec, swaggerUiOptions),
    swaggerUiHandler,
  );

  return router;
};
