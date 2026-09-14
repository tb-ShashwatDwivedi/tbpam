const express = require('express');
const authRoutes = require('./auth.routes');
const rbacRoutes = require('./rbac.routes');

const router = express.Router();

// Default route
router.get('/', (req, res) => {
  res.json({
    service: 'RBAC/ABAC Authorization Service',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: '/api/v1/auth',
      rbac: '/api/v1/rbac',
      health: '/health',
      docs: '/api/docs'
    }
  });
});

// Route handlers
router.use('/auth', authRoutes);
router.use('/rbac', rbacRoutes);

module.exports = router;
