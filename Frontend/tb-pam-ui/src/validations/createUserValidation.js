import * as yup from "yup";
import { nameField, usernameField } from "./fieldSchemas";
import { getAccountValidityFieldErrors } from "../utils/timeRestrictionUtils";

/**
 * Shared email rules for create and edit user forms.
 */
const guacEmailField = yup
  .string()
  .email("Invalid email")
  .required("Email is required")
  .matches(
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
    "Enter a valid email"
  );

/**
 * Single validation schema for create and edit user.
 * Password is validated separately (required on create only).
 */
export const userValidationSchema = yup.object().shape({
  username: usernameField,

  attributes: yup.object().shape({
    "guac-full-name": nameField,
    "guac-email-address": guacEmailField,
  }),
});

/** @deprecated Use userValidationSchema — kept for existing imports */
export const createUserValidationSchema = userValidationSchema;

/** @deprecated Use userValidationSchema — kept for existing imports */
export const editUserValidationSchema = userValidationSchema;

/**
 * Validate create/edit user form with the same rules for both modes.
 * @param {object} data - Submit payload
 * @param {boolean} isEdit - When true, password is optional
 * @param {{ bulkUpload?: boolean }} options - bulkUpload: password min length 8 only
 */
export const validateCreateUserForm = async (data, isEdit = false, options = {}) => {
  const errors = {};

  try {
    await userValidationSchema.validate(data, { abortEarly: false });
  } catch (error) {
    if (error.inner) {
      error.inner.forEach((err) => {
        if (!errors[err.path]) {
          errors[err.path] = err.message;
        }
      });
    }
  }

  const password = data?.password;
  if (!isEdit && (!password || !String(password).trim())) {
    errors.password = "Password is required";
  } else if (password && String(password).trim()) {
    if (options.bulkUpload) {
      if (String(password).length < 8) {
        errors.password = "Password must be at least 8 characters";
      }
    }
  }

  const accountErrors = getAccountValidityFieldErrors({
    validFrom: data?.attributes?.["valid-from"],
    validUntil: data?.attributes?.["valid-until"],
  });
  if (accountErrors.validFrom) errors.validFrom = accountErrors.validFrom;
  if (accountErrors.validUntil) errors.validUntil = accountErrors.validUntil;

  const isValid = Object.keys(errors).length === 0;
  return { isValid, errors };
};
