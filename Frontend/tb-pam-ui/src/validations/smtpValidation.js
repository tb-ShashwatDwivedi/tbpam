import * as yup from "yup";

const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const SMTP_PROVIDERS = ["gmail", "refiffmail", "other", "outlook", "Yahoo", "Zoho"];

export const smtpValidationSchema = yup.object().shape({
  smtp_provider: yup
    .string()
    .trim()
    .required("SMTP provider is required")
    .oneOf(SMTP_PROVIDERS, "Select a valid provider"),

  host: yup
    .string()
    .trim()
    .required("Host is required")
    .min(1, "Host is required"),

  port: yup
    .number()
    .typeError("Port must be a number")
    .nullable()
    .transform((v) => (v === "" || v == null ? undefined : Number(v)))
    .optional()
    .min(1, "Port must be between 1 and 65535")
    .max(65535, "Port must be between 1 and 65535"),

  username: yup
    .string()
    .trim()
    .required("Username is required")
    .min(1, "Username is required"),

  password: yup
    .string()
    .required("Password is required")
    .min(1, "Password is required"),

  from_address: yup
    .string()
    .trim()
    .required("From address is required")
    .matches(emailRegex, "Enter a valid email address"),

  from_name: yup.string().trim().nullable(),
});

export const validateSmtpForm = async (data, { isEdit = false } = {}) => {
  const schema = isEdit
    ? smtpValidationSchema.shape({
        password: yup.string().nullable().optional(),
      })
    : smtpValidationSchema;

  try {
    await schema.validate(data, { abortEarly: false });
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
