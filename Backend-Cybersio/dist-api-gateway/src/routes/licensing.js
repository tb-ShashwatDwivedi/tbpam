const express = require('express');
const { body } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const { authMiddleware } = require('../middleware/authMiddleware');
const { platformLicenseMiddleware } = require('../middleware/platformLicenseMiddleware');
const { productLicenseMiddleware } = require('../middleware/productLicenseMiddleware');
const { createUserWithPlatformLimit } = require('../services/licensingService');

const router = express.Router();

// router.use(express.json({ limit: '20mb' }));

// POST /users -> platform user-limit check + transaction-safe increment.
router.post(
  '/users',
  authMiddleware,
  platformLicenseMiddleware({ action: 'create_user' }),
  [
    body('username').isString().trim().notEmpty().withMessage('username is required'),
    body('email').isEmail().withMessage('valid email is required'),
    body('passwordHash').optional().isString(),
    body('roles').optional().isArray()
  ],
  asyncHandler(async (req, res) => {
    const createdBy = req.user?.userId || null;

    const result = await createUserWithPlatformLimit({
      username: req.body.username,
      email: req.body.email,
      passwordHash: req.body.passwordHash,
      roles: req.body.roles || [],
      createdBy
    });

    return res.status(201).json({
      message: 'User created successfully',
      user: result.user,
      license_usage: result.license_usage
    });
  })
);

// Example protected product endpoints.
router.get(
  '/siem/logs',
  authMiddleware,
  productLicenseMiddleware('SIEM'),
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      product: 'SIEM',
      license_key: req.productLicense.license_key,
      eps_value: req.productLicense.eps_value,
      storage_value: req.productLicense.storage_value
    });
  })
);

router.get(
  '/ueba/events',
  authMiddleware,
  productLicenseMiddleware('UEBA'),
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      product: 'UEBA',
      license_key: req.productLicense.license_key
    });
  })
);

router.get(
  '/otherservices/status',
  authMiddleware,
  productLicenseMiddleware('OTHERSERVICES'),
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      product: 'OTHERSERVICES',
      license_status: req.productLicense.status
    });
  })
);

module.exports = router;
