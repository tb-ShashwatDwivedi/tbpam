import * as yup from "yup";
import { nameField, usernameField } from "./fieldSchemas";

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
 */
export const validateCreateUserForm = async (data, isEdit = false) => {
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

  // Password: required on create; optional on edit
  const password = data?.password;
  if (!isEdit && (!password || !String(password).trim())) {
    errors.password = "Password is required";
  }

  const isValid = Object.keys(errors).length === 0;
  return { isValid, errors };
};
