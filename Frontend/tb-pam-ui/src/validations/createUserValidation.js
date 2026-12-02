import * as yup from "yup";
import { nameField, usernameField } from "./fieldSchemas";
import { getAccountValidityFieldErrors } from "../utils/timeRestrictionUtils";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MIN_LENGTH_MESSAGE,
} from "../constants/password";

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

/**
 * Edit mode: name and email are read-only there - they belong to the
 * identity service - so an empty value must not block the save. PAM cannot
 * fill in what it is not allowed to edit.
 */
export const editUserValidationSchema = yup.object().shape({
  username: usernameField,
});

/**
 * Validate create/edit user form with the same rules for both modes.
 * @param {object} data - Submit payload
 * @param {boolean} isEdit - When true, password is optional
 */
export const validateCreateUserForm = async (data, isEdit = false) => {
  const errors = {};

  try {
    const schema = isEdit ? editUserValidationSchema : userValidationSchema;
    await schema.validate(data, { abortEarly: false });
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
    if (String(password).length < PASSWORD_MIN_LENGTH) {
      errors.password = PASSWORD_MIN_LENGTH_MESSAGE;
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
