import * as yup from 'yup';
import { nameField, commentField } from './fieldSchemas';

/**
 * Command Filter Validation Schemas
 * Validates command filter creation and editing
 */

const baseCommandFilterSchema = yup.object().shape({
  name: nameField,
  priority: yup
    .number()
    .required('Priority is required')
    .typeError('Priority must be a number'),
  comment: commentField,
  action: yup
    .string()
    .oneOf(['accept', 'reject', 'warning'])
    .required('Action is required'),
  is_active: yup
    .string()
    .oneOf(['on', 'off'])
    .required('Is Active is required'),
  command_groups: yup
    .array()
    .nullable()
    .notRequired(),
});

/**
 * Command Filter Creation/Edit Schema
 * Validates required fields based on selection mode (all vs specific)
 */
export const commandFilterValidationSchema = yup.object().shape({
  ...baseCommandFilterSchema.fields,
  user: yup
    .string()
    .oneOf(['all', 'ids'])
    .required('User selection is required'),
  asset: yup
    .string()
    .oneOf(['all', 'ids'])
    .required('Asset selection is required'),
  account: yup
    .string()
    .oneOf(['@ALL', 'ids'])
    .required('Account selection is required'),
  users: yup
    .array()
    .when('user', {
      is: 'ids',
      then: () =>
        yup
          .array()
          .min(1, 'Please select at least one user')
          .required('Please select at least one user'),
      otherwise: () => yup.array().notRequired(),
    }),
  assets: yup
    .array()
    .when('asset', {
      is: 'ids',
      then: () =>
        yup
          .array()
          .min(1, 'Please select at least one asset')
          .required('Please select at least one asset'),
      otherwise: () => yup.array().notRequired(),
    }),
  accounts: yup
    .array()
    .when('account', {
      is: 'ids',
      then: () =>
        yup
          .array()
          .min(1, 'Please select at least one account')
          .required('Please select at least one account'),
      otherwise: () => yup.array().notRequired(),
    }),
});

/**
 * Validate command filter form
 * @param {object} values - Form values to validate
 * @returns {Promise} Validation result
 */
export const validateCommandFilter = async (values) => {
  try {
    await commandFilterValidationSchema.validate(values, { abortEarly: false });
    return { isValid: true, errors: {} };
  } catch (error) {
    const errors = {};
    if (error.inner) {
      error.inner.forEach((err) => {
        errors[err.path] = err.message;
      });
    }
    return { isValid: false, errors };
  }
};
