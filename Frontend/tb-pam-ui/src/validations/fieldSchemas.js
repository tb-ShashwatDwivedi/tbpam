import * as yup from 'yup';

const trimString = (value, originalValue) =>
  typeof originalValue === 'string' ? originalValue.trim() : originalValue;

/**
 * Reusable field validation schemas
 * These can be combined to create complete form validation schemas
 */

export const emailField = yup
  .string()
  .transform(trimString)
  .trim()
  .required('Email is a required field')
  .email('Invalid email address');

export const passwordField = yup
  .string()
  .required('Password is required')
  .min(8, 'Password must be at least 8 characters')
  .matches(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/,
    'Password must contain at least one uppercase, lowercase, and a special character'
  );

export const usernameField = yup
  .string()
  .transform(trimString)
  .trim()
  .required('Username is required')
  .matches(/^[a-zA-Z]/, 'Username must start with a letter')
  .matches(
    /[a-zA-Z]$/,
    'Username cannot end with a number or special character'
  );

export const editUsernameField = yup
  .string()
  .transform(trimString)
  .trim()
  .required('Username is required');

export const nameField = yup
  .string()
  .transform(trimString)
  .trim()
  .required('Name is required')
  .matches(/^[a-zA-Z]/, 'Name must start with a letter')
  .matches(
    /[a-zA-Z]$/,
    'Name cannot end with a number or special character'
  );

export const phoneField = yup
  .mixed()
  .nullable()
  .notRequired();

export const requiredPhoneField = yup
  .string()
  .required('Phone is required')
  .matches(/^[0-9]{10}$/, 'Phone must be 10 digits');

export const commentField = yup
  .string()
  .max(500, 'Comment cannot exceed 500 characters');

export const ipAddressField = yup
  .string()
  .required('IP address is required')
  .matches(
    /^(\d{1,3}\.){3}\d{1,3}$/,
    'Invalid IP address format'
  );

export const dateField = yup
  .string()
  .required('Date is required');

export const dateExpiredField = yup
  .string()
  .required('Expiry date is required');

export const usersArrayField = yup
  .array()
  .of(yup.object().shape({
    value: yup.string(),
    label: yup.string(),
    pk: yup.string(),
    id: yup.string(),
  }))
  .min(1, 'Minimum 1 users is required');

export const groupsArrayField = yup
  .array()
  .of(
    yup.object().shape({
      value: yup.string(),
      label: yup.string(),
      pk: yup.string(),
      id: yup.string(),
    })
  )
  .notRequired();

export const rolesArrayField = yup
  .array()
  .of(yup.string())
  .required('System Roles is required')
  .min(1, 'System Roles is required');

export const nodeField = yup
  .string()
  .required('Node is required');

export const nodesArrayField = yup
  .array()
  .of(yup.string())
  .required('Nodes is required')
  .min(1, 'At least one node is required');

export const booleanField = yup
  .boolean()
  .default(false);

export const sourceField = yup
  .string()
  .oneOf(['local', 'ldap', 'saml', 'oauth'], 'Invalid source')
  .default('local');

export const mfaLevelField = yup
  .number()
  .oneOf([0, 1, 2], 'Invalid MFA level')
  .default(0);

export const passwordStrategyField = yup
  .string()
  .oneOf(['email', 'manual'], 'Invalid password strategy')
  .default('email');
