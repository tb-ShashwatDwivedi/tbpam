const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const profileService = require('../services/profileService');

const router = express.Router();

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array(),
    });
  }
  return next();
};

const normalizeUserIdsFromBody = ({ user_id: userId, user_ids: userIds }) => {
  const userIdArray = Array.isArray(userId)
    ? userId.map((id) => id.trim())
    : [];

  return [
    ...new Set([
      ...(Array.isArray(userIds) ? userIds.map((id) => id.trim()) : []),
      ...userIdArray,
      ...(typeof userId === 'string' ? [userId.trim()] : []),
    ]),
  ];
};

const userIdBodyValidators = [
  body().custom((value) => {
    const hasSingle = typeof value?.user_id === 'string' && value.user_id.trim() !== '';
    const hasSingleAsArray = Array.isArray(value?.user_id) && value.user_id.length > 0;
    const hasMultiple = Array.isArray(value?.user_ids) && value.user_ids.length > 0;
    if (!hasSingle && !hasSingleAsArray && !hasMultiple) {
      throw new Error('Provide user_id or user_ids');
    }
    return true;
  }),
  body('user_id')
    .optional()
    .custom((value) => {
      if (typeof value === 'string') {
        return true;
      }
      if (Array.isArray(value)) {
        return value.length > 0;
      }
      throw new Error('user_id must be a UUID string or a non-empty array');
    }),
  body('user_id')
    .optional()
    .if(body('user_id').isString())
    .trim()
    .isUUID()
    .withMessage('user_id must be a valid UUID'),
  body('user_id.*')
    .optional()
    .trim()
    .isUUID()
    .withMessage('Each user_id in user_id array must be a valid UUID'),
  body('user_ids')
    .optional()
    .isArray({ min: 1 })
    .withMessage('user_ids must be a non-empty array'),
  body('user_ids.*')
    .optional()
    .trim()
    .isUUID()
    .withMessage('Each user_id in user_ids must be a valid UUID'),
];

router.get(
  '/',
  [
    query('profile_name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('profile_name cannot be empty'),
    query('product_name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('product_name cannot be empty'),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { profile_name: profileName, product_name: productName } = req.query;
    const profiles = await profileService.getProfiles(profileName, productName);
    const hasFilters = Boolean(profileName || productName);

    if (hasFilters && !profiles.length) {
      return res.status(404).json({
        success: false,
        message: 'No profile found for the provided filters',
      });
    }

    return res.json({
      success: true,
      count: profiles.length,
      data: profiles,
    });
  })
);

router.post(
  '/map',
  [
    ...userIdBodyValidators,
    body('product_name')
      .trim()
      .notEmpty()
      .withMessage('product_name is required'),
    body('profile_id')
      .custom((value) => {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < 1) {
          throw new Error('profile_id must be a positive integer');
        }
        return true;
      }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const {
      user_id: userId,
      user_ids: userIds,
      profile_id: profileId,
      product_name: productName,
    } = req.body;
    const normalizedUserIds = normalizeUserIdsFromBody({ user_id: userId, user_ids: userIds });
    const result = await profileService.mapUsersToProfile(
      normalizedUserIds,
      Number(profileId),
      productName.trim()
    );

    return res.status(201).json({
      success: true,
      message: 'Users mapped to profile successfully',
      data: {
        product_name: productName.trim(),
        profile_id: Number(profileId),
        profile_name: result.profile.profile_name,
        removed_mappings: result.removed,
        mapped: result.inserted,
      },
    });
  })
);

router.delete(
  '/map',
  [
    ...userIdBodyValidators,
    body('profile_id')
      .custom((value) => {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < 1) {
          throw new Error('profile_id must be a positive integer');
        }
        return true;
      }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user_id: userId, user_ids: userIds, profile_id: profileId } = req.body;
    const normalizedUserIds = normalizeUserIdsFromBody({ user_id: userId, user_ids: userIds });

    const result = await profileService.unmapUsersFromProfile(
      normalizedUserIds,
      Number(profileId)
    );
    const allNotMapped = result.deleted.length === 0 && result.notMapped.length > 0;

    return res.status(200).json({
      success: true,
      message: allNotMapped
        ? 'User is already unassigned from given profile'
        : 'Users unassigned from profile successfully',
      data: {
        unmapped: result.deleted,
        already_unmapped_user_ids: result.notMapped,
      },
    });
  })
);

router.get(
  '/user/:user_id/profiles',
  [
    param('user_id')
      .trim()
      .isUUID()
      .withMessage('user_id must be a valid UUID'),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user_id: userId } = req.params;
    const profiles = await profileService.getProfilesByUserId(userId);

    return res.json({
      success: true,
      count: profiles.length,
      data: profiles,
    });
  })
);

module.exports = router;
