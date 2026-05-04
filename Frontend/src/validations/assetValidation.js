import * as yup from "yup";

export const assetValidationSchema = yup.object().shape({
  name: yup
    .string()
    .transform((value, originalValue) =>
      typeof originalValue === "string" ? originalValue.trim() : originalValue
    )
    .trim()
    .required("Name is required"),

  protocol: yup.string().nullable().notRequired(),

  parameters: yup.object().shape({
    hostname: yup.string().nullable().notRequired(),
    port: yup.string().nullable().notRequired(),
    username: yup.string().nullable().notRequired(),
    password: yup.string().nullable().notRequired(),

    "enable-sftp": yup.boolean().notRequired(),

    "sftp-hostname": yup
      .string()
      .nullable()
      .transform((v) => (v === "" ? null : v))
      .notRequired(),

    "sftp-port": yup
      .string()
      .nullable()
      .transform((v) => (v === "" ? null : v))
      .notRequired(),

    "sftp-username": yup
      .string()
      .nullable()
      .transform((v) => (v === "" ? null : v))
      .notRequired(),

    "sftp-password": yup
      .string()
      .nullable()
      .transform((v) => (v === "" ? null : v))
      .notRequired(),
  }),
});


export const validateAssetForm = async (data) => {
  try {
    await assetValidationSchema.validate(data, { abortEarly: false });
    return { isValid: true, errors: {} };
  } catch (error) {
    const errors = {};
    error.inner?.forEach((err) => {
      errors[err.path] = err.message;
    });
    return { isValid: false, errors };
  }
};




