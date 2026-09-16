const express = require('express');
const { body, param } = require('express-validator');
const { validationResult } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
// const { requireSuperAdmin } = require('../middleware/licenseAdminMiddleware');
const licenseIntegration = require('../services/licenseIntegration');
const licenseUtilization = require('../services/licenseUtilization');
const { logLicenseAudit, auditFromRequest, getLicenseAuditLogs } = require('../services/licenseAuditService');
const logger = require('../utils/logger');

async function auditLicenseAction(req, action, license, extra = {}) {
  await logLicenseAudit(
    auditFromRequest(req, {
      licenseId: license?.license_id ?? extra.licenseId ?? null,
      productId: license?.product_id ?? extra.productId ?? null,
      action,
      details: {
        license_key: license?.license_key,
        status: license?.status,
        ...extra,
      },
    })
  );
}

const router = express.Router();

router.use(express.json({ limit: '10mb' }));

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: errors.array()[0]?.msg || 'Validation failed',
      errors: errors.array(),
    });
  }
  return next();
};

const productMetadataValidators = [
  body('max_soc_analyst_users').optional().isInt({ min: 1 }),
  body('max_enterprise_users').optional().isInt({ min: 1 }),
  body('max_enterprise_entities').optional().isInt({ min: 1 }),
  body('max_enterprise_applications').optional().isInt({ min: 1 }),
  body('max_devices').optional().isInt({ min: 1 }),
  body('max_scans').optional().isInt({ min: 1 }),
  body('itdr_capability').optional().isIn(['Yes', 'No', 'yes', 'no']),
  body('password_vault_capability').optional().isIn(['Yes', 'No', 'yes', 'no']),
  body('mfa_capability').optional().isIn(['Yes', 'No', 'yes', 'no']),
  body('aaa_capability').optional().isIn(['Yes', 'No', 'yes', 'no']),
  body('captive_portal_capability').optional().isIn(['Yes', 'No', 'yes', 'no']),
  body('va_capability').optional().isIn(['Yes', 'No', 'yes', 'no']),
];

const licenseKeyValidator = body('license_key')
  .notEmpty()
  .withMessage('license_key is required')
  .matches(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$/)
  .withMessage('license_key must be 16 uppercase alphanumeric chars with at least one letter and one digit');

const dateValidators = [
  body('start_date')
    .isISO8601()
    .withMessage('start_date is required and must be ISO 8601')
    .custom((value) => {
      const start = new Date(value);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (start < today) throw new Error('start_date must not be a past date');
      return true;
    }),
  body('end_date')
    .isISO8601()
    .withMessage('end_date is required and must be ISO 8601')
    .custom((value, { req }) => {
      if (!req.body.start_date) return true;
      if (new Date(value) <= new Date(req.body.start_date)) {
        throw new Error('end_date must be greater than start_date');
      }
      return true;
    }),
  body('support_start_date')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('support_start_date must be ISO 8601 when provided')
    .custom((value) => {
      if (!value) return true;
      const start = new Date(value);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (start < today) throw new Error('support_start_date must not be a past date');
      return true;
    }),
  body('support_end_date')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('support_end_date must be ISO 8601 when provided')
    .custom((value, { req }) => {
      if (!value) return true;
      if (!req.body.support_start_date) return true;
      if (new Date(value) <= new Date(req.body.support_start_date)) {
        throw new Error('support_end_date must be greater than support_start_date');
      }
      return true;
    }),
];

// --- Read routes (authenticated via index.js) ---

router.get('/products', asyncHandler(async (req, res) => {
  const result = await licenseIntegration.getAllProducts();
  res.json(result);
}));

router.get('/platform-license', asyncHandler(async (req, res) => {
  const result = await licenseIntegration.getPlatformLicense();
  res.json(result);
}));

router.get('/utilization', asyncHandler(async (req, res) => {
  const result = await licenseUtilization.getAllActiveUtilization();
  res.json(result);
}));

router.get('/utilization/:productId',
  [param('productId').isInt({ min: 1 })],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseUtilization.getUtilizationByProductId(Number(req.params.productId));
    res.json(result);
  })
);

router.get('/my/licenses', asyncHandler(async (req, res) => {
  const result = await licenseIntegration.getAllLicenses();
  res.json(result);
}));

router.get('/audit',
  // requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const result = await getLicenseAuditLogs({
      limit: req.query.limit,
      offset: req.query.offset,
      licenseId: req.query.license_id,
    });
    res.json(result);
  })
);

router.get('/',  // requireSuperAdmin, 
  asyncHandler(async (req, res) => {
  const result = await licenseIntegration.getAllLicenses();
  res.json(result);
}));

router.get('/:licenseId',
  [param('licenseId').isInt({ min: 1 })],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getLicenseById(Number(req.params.licenseId));
    res.json(result);
  })
);

// --- Write routes (super admin) ---

router.post('/platform-license',
  // requireSuperAdmin,
  [
    licenseKeyValidator,
    body('end_date').isISO8601().withMessage('end_date is required'),
    body('max_users').isInt({ min: 0 }),
    body('max_admins').isInt({ min: 0 }),
    body('max_assets').isInt({ min: 0 }),
    body('status').optional().isIn(['issued', 'active', 'validated', 'expired', 'revoked']),
  ],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.createPlatformLicense(req.body);
    logger.info('Platform license saved', { licenseKey: req.body.license_key });
    res.status(201).json(result);
  })
);

router.post('/product-licenses',
  // requireSuperAdmin,
  [
    body('product_id').isInt({ min: 1 }),
    licenseKeyValidator,
    ...dateValidators,
    body('eps_value').optional().isInt({ min: 1 }),
    body('storage_value').optional(),
    ...productMetadataValidators,
  ],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.createProductLicense(req.body);
    await auditLicenseAction(req, 'CREATE_PRODUCT_LICENSE', result.license);
    logger.info('Product license created', { productId: req.body.product_id });
    res.status(201).json(result);
  })
);

router.patch('/:licenseId/activate',
  // requireSuperAdmin,
  [param('licenseId').isInt({ min: 1 })],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.activateLicense(Number(req.params.licenseId));
    await auditLicenseAction(req, 'ACTIVATE_PRODUCT_LICENSE', result.license);
    res.json(result);
  })
);

router.patch('/:licenseId/deactivate',
  // requireSuperAdmin,
  [param('licenseId').isInt({ min: 1 })],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.deactivateLicense(Number(req.params.licenseId));
    await auditLicenseAction(req, 'DEACTIVATE_PRODUCT_LICENSE', result.license);
    res.json(result);
  })
);

router.patch('/:licenseId/renew',
  // requireSuperAdmin,
  [
    param('licenseId').isInt({ min: 1 }),
    body('end_date').optional().isISO8601(),
    body('start_date').optional().isISO8601(),
    body('eps_value').optional().isInt({ min: 1 }),
    body('storage_value').optional(),
    body('support_start_date')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('support_start_date must be ISO 8601 when provided'),
    body('support_end_date')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('support_end_date must be ISO 8601 when provided')
      .custom((value, { req }) => {
        if (!value || !req.body.support_start_date) return true;
        if (new Date(value) <= new Date(req.body.support_start_date)) {
          throw new Error('support_end_date must be greater than support_start_date');
        }
        return true;
      }),
    ...productMetadataValidators,
    body().custom((value) => {
      const keys = [
        'end_date', 'start_date', 'eps_value', 'storage_value', 'status',
        'support_start_date', 'support_end_date', 'max_users', 'max_assets',
        'max_soc_analyst_users', 'max_enterprise_users', 'max_enterprise_entities',
        'max_enterprise_applications', 'max_devices', 'max_scans',
        'itdr_capability', 'password_vault_capability', 'mfa_capability',
        'aaa_capability', 'captive_portal_capability', 'va_capability',
      ];
      if (!keys.some((k) => value?.[k] !== undefined)) {
        throw new Error('At least one field is required for update');
      }
      return true;
    }),
  ],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.renewLicense(
      Number(req.params.licenseId),
      req.body
    );
    await auditLicenseAction(req, 'UPDATE_PRODUCT_LICENSE', result.license, {
      updatedFields: req.body,
    });
    res.json(result);
  })
);

router.patch('/:licenseId/revoke',
  // requireSuperAdmin,
  [
    param('licenseId').isInt({ min: 1 }),
    body('reason').optional().isString(),
  ],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.revokeLicense(
      Number(req.params.licenseId),
      req.body.reason
    );
    await auditLicenseAction(req, 'REVOKE_PRODUCT_LICENSE', result.license, {
      reason: req.body.reason,
    });
    res.json(result);
  })
);

router.patch('/:licenseId/expire',
  // requireSuperAdmin,
  [param('licenseId').isInt({ min: 1 })],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.expireLicense(Number(req.params.licenseId));
    await auditLicenseAction(req, 'EXPIRE_PRODUCT_LICENSE', result.license);
    res.json(result);
  })
);

router.post('/validate',
  [
    body('license_key').notEmpty(),
    body('product_id').isInt({ min: 1 }),
  ],
  handleValidation,
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.validateLicense(req.body);
    res.json(result);
  })
);

module.exports = router;
