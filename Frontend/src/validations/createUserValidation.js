import * as yup from "yup";

/**
 * ===============================
 * CREATE USER VALIDATION SCHEMA
 * ===============================
 */
export const createUserValidationSchema = yup.object().shape({
  username: yup
    .string()
    .transform((value, originalValue) =>
      typeof originalValue === "string" ? originalValue.trim() : originalValue
    )
    .trim()
    .required("Username is required"),

  // password: yup
  //   .string()
  //   .required("Password is required")
  //   .matches(
  //     /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/,
  //     "Password must be 8+ characters with uppercase, lowercase, special character, and must not contain the username."
  //   ),

  attributes: yup.object().shape({
    "guac-full-name": yup
      .string()
      .transform((value, originalValue) =>
        typeof originalValue === "string" ? originalValue.trim() : originalValue
      )
      .trim()
      .required("Name is required"),

    "guac-email-address": yup
      .string()
      .email("Invalid email")
      .required("Email is required")
      .matches(/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,"Enter a valid email"),

    // "valid-until": yup
    //   .string()
    //   .nullable()
    //   .required("Expiry date is required"),

    // BACKEND EXPECTS STRING (single role ID)
    // "guac-organizational-role": yup
    //   .string()
    //   .trim()
    //   .required("System role is required"),
  }),
});

/**
 * ===============================
 * EDIT USER VALIDATION SCHEMA
 * (password optional)
 * ===============================
 */
export const editUserValidationSchema = yup.object().shape({
  username: yup
    .string()
    .transform((value, originalValue) =>
      typeof originalValue === "string" ? originalValue.trim() : originalValue
    )
    .trim()
    .required("Username is required"),

  // password: yup
  //   .string()
  //   .trim()
  //   .nullable()
  //   .notRequired()
  //   .test(
  //     "password-strength",
  //     "Password must be 8+ characters with uppercase, lowercase, special character, and must not contain the username",
  //     function (value) {
  //       if (!value || value.length === 0) return true;
  //       return /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(value);
  //     }
  //   ),

  attributes: yup.object().shape({
    "guac-full-name": yup
      .string()
      .transform((value, originalValue) =>
        typeof originalValue === "string" ? originalValue.trim() : originalValue
      )
      .trim()
      .required("Name is required"),

    "guac-email-address": yup
      .string()
      .email("Invalid email")
      .required("Email is required"),

    // "valid-until": yup
    //   .string()
    //   .nullable()
    //   .required("Expiry date is required"),

    // "guac-organizational-role": yup
    //  .string()
    //   .nullable()
    //   .required("System role is required"),
  }),
});

/**
 * ===============================
 * VALIDATION HELPER
 * ===============================
 */
export const validateCreateUserForm = async (data, isEdit = false) => {
  try {
    const schema = isEdit
      ? editUserValidationSchema
      : createUserValidationSchema;

    await schema.validate(data, { abortEarly: false });

    return {
      isValid: true,
      errors: {},
    };
  } catch (error) {
    const errors = {};
    if (error.inner) {
      error.inner.forEach((err) => {
        errors[err.path] = err.message;
      });
    }
    return {
      isValid: false,
      errors,
    };
  }
};
