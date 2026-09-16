const express = require('express');
const swaggerUi = require('swagger-ui-express');
const { getSwaggerSpec } = require('../config/swagger');

const router = express.Router();

const swaggerUiOptions = {
  customSiteTitle: 'Cybersio API Gateway',
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
    docExpansion: 'list',
    filter: true,
  },
};

router.get('/json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(getSwaggerSpec(req));
});

router.use('/ui', swaggerUi.serve);
router.get('/ui', (req, res, next) => {
  swaggerUi.setup(getSwaggerSpec(req), swaggerUiOptions)(req, res, next);
});

router.get('/', (req, res) => {
  res.redirect(301, '/api/docs/ui');
});

module.exports = router;
