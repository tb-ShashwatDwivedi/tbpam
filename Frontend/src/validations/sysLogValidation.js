import * as yup from "yup";

/**
 * ===============================
 * CREATE SYSLOG VALIDATION SCHEMA
 * ===============================
 */
export const createSyslogValidationSchema = yup.object().shape({
    syslogName: yup
        .string()
        .trim()
        .required("Syslog name is required"),

    protocol: yup
        .string()
        .oneOf(["tcp", "udp"], "Protocol must be TCP or UDP")
        .required("Protocol is required"),

    host: yup
        .string()
        .trim()
        .required("Host is required")
        .matches(
            /^(?:(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}|(?:\d{1,3}\.){3}\d{1,3})$/,
            "Enter a valid hostname or IP address"
        ),

    port: yup
        .number()
        .typeError("Port must be a number")
        .required("Port is required")
        .min(1, "Port must be between 1 and 65535")
        .max(65535, "Port must be between 1 and 65535"),


    format: yup.string().required("format is required"),

    allLogs: yup.boolean(),
});

/**
 * ===============================
 * VALIDATION HELPER
 * ===============================
 */
export const validateCreateSyslogForm = async (data) => {
    try {
        await createSyslogValidationSchema.validate(data, {
            abortEarly: false,
        });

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
