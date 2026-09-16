const { body } = require('express-validator');

const ldapLoginValidation = [
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required')
    .isLength({ max: 64 })
    .withMessage('Username must be at most 64 characters')
    .matches(/^[a-zA-Z0-9._@+-]+$/)
    .withMessage('Username contains invalid characters'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ max: 256 })
    .withMessage('Password exceeds maximum length')
];

const ldapSyncValidation = [
  body('ldapProviderId')
    .optional()
    .trim()
    .isLength({ min: 1, max: 64 })
    .matches(/^[a-z0-9][a-z0-9_-]*$/)
    .withMessage('ldapProviderId must be a lowercase slug (a-z, 0-9, _, -)'),
  body('triggeredBy')
    .optional()
    .isString()
    .isLength({ max: 100 })
    .withMessage('triggeredBy must be a string up to 100 characters')
];

module.exports = {
  ldapLoginValidation,
  ldapSyncValidation
};
