const express = require('express');
const { body, param } = require('express-validator');
const { asyncHandler } = require('../../middleware/errorHandler');
const { verifyToken } = require('../../middleware/verifyTokenMiddleware');
const controller = require('./iamRealmSettings.controller');

const router = express.Router();

const validateRequest = (req, res, next) => {
  const { validationResult } = require('express-validator');
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array(),
    });
  }
  return next();
};

router.get(
  '/meta',
  asyncHandler(controller.getMeta)
);

router.get(
  '/realms',
  asyncHandler(controller.getPublicRealms)
);

router.get(
  '/',
  verifyToken,
  asyncHandler(controller.requireAdmin),
  asyncHandler(controller.listRealms)
);

router.get(
  '/:realm',
  verifyToken,
  asyncHandler(controller.requireAdmin),
  [param('realm').notEmpty().withMessage('realm is required')],
  validateRequest,
  asyncHandler(controller.getRealm)
);

router.post(
  '/sync',
  verifyToken,
  asyncHandler(controller.requireAdmin),
  asyncHandler(controller.syncRealms)
);

router.post(
  '/',
  verifyToken,
  asyncHandler(controller.requireAdmin),
  [
    body('realm').optional().isString(),
    body('clientId').optional().isString(),
    body('clientSecret').optional().isString(),
    body('redirectUri').optional().isString(),
  ],
  validateRequest,
  asyncHandler(controller.createRealm)
);

router.put(
  '/:realm',
  verifyToken,
  asyncHandler(controller.requireAdmin),
  [param('realm').notEmpty().withMessage('realm is required')],
  validateRequest,
  asyncHandler(controller.updateRealm)
);

router.delete(
  '/:realm',
  verifyToken,
  asyncHandler(controller.requireAdmin),
  [param('realm').notEmpty().withMessage('realm is required')],
  validateRequest,
  asyncHandler(controller.deleteRealm)
);

module.exports = router;
