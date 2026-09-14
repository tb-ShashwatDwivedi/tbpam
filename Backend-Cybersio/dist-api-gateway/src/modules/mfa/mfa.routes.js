const express = require('express');
const { body, param } = require('express-validator');
const { asyncHandler } = require('../../middleware/errorHandler');
const { verifyToken } = require('../../middleware/verifyTokenMiddleware');
const mfaController = require('./mfa.controller');
const {
  requireMfaChallengeLogin,
  requireMfaChallengeEnroll,
  requireMfaChallengeAny,
  mfaVerifyRateLimit,
  requireMfaAdmin,
} = require('./mfa.middleware');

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

router.post(
  '/verify',
  mfaVerifyRateLimit,
  requireMfaChallengeLogin,
  [
    body('otp').optional().isString(),
    body('code').optional().isString(),
  ],
  validateRequest,
  asyncHandler(mfaController.postVerifyLogin)
);

router.post(
  '/enrollment',
  requireMfaChallengeEnroll,
  asyncHandler(mfaController.postEnrollment)
);

router.post(
  '/qr',
  requireMfaChallengeEnroll,
  asyncHandler(mfaController.postQr)
);

router.post(
  '/enrollment/verify',
  mfaVerifyRateLimit,
  requireMfaChallengeEnroll,
  [
    body('otp').optional().isString(),
    body('code').optional().isString(),
  ],
  validateRequest,
  asyncHandler(mfaController.postEnrollmentVerify)
);

router.get(
  '/status',
  verifyToken,
  asyncHandler(mfaController.getStatus)
);

router.put(
  '/admin/users/:userId/enable',
  verifyToken,
  requireMfaAdmin,
  [param('userId').isUUID().withMessage('Valid user ID is required')],
  validateRequest,
  asyncHandler(mfaController.putAdminEnable)
);

router.put(
  '/admin/users/:userId/disable',
  verifyToken,
  requireMfaAdmin,
  [param('userId').isUUID().withMessage('Valid user ID is required')],
  validateRequest,
  asyncHandler(mfaController.putAdminDisable)
);

router.delete(
  '/admin/users/:userId/reset',
  verifyToken,
  requireMfaAdmin,
  [param('userId').isUUID().withMessage('Valid user ID is required')],
  validateRequest,
  asyncHandler(mfaController.deleteAdminReset)
);

module.exports = router;
