const express = require('express');
const { validationResult } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const { verifyToken } = require('../middleware/verifyTokenMiddleware');
const { requireLdapConfigured } = require('../middleware/ldapMiddleware');
const ldapController = require('../controllers/ldapController');
const { ldapSyncValidation } = require('../validations/ldapValidations');

const router = express.Router();

router.use(express.json({ limit: '1mb' }));

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  return next();
};

router.post(
  '/test-connection',
  verifyToken,
  requireLdapConfigured,
  ldapSyncValidation,
  validateRequest,
  asyncHandler(ldapController.testConnection)
);

router.post(
  '/sync-users',
  verifyToken,
  requireLdapConfigured,
  ldapSyncValidation,
  validateRequest,
  asyncHandler(ldapController.syncUsers)
);

router.post(
  '/sync-groups',
  verifyToken,
  requireLdapConfigured,
  ldapSyncValidation,
  validateRequest,
  asyncHandler(ldapController.syncGroups)
);

module.exports = router;
