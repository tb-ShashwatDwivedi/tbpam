import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './spec.js';

const swaggerUiHandler = swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'TBPAM Backend Swagger',
  explorer: true,
  swaggerOptions: {
    docExpansion: 'list',
    persistAuthorization: true,
    displayRequestDuration: true,
  },
});

export const registerSwaggerRoutes = (router) => {
  router.get('/docs/swagger.json', (req, res) => {
    return res.status(200).json(swaggerSpec);
  });

  router.use('/docs', swaggerUi.serve, swaggerUiHandler);

  return router;
};
