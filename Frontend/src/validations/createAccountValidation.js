import * as yup from 'yup';
import { nameField, usernameField, passwordField } from './fieldSchemas';

const createAccountValidationSchema = yup.object().shape({
    name: nameField,
    username: usernameField,
    password: passwordField,
    assets: yup
    .array()
    .required("Assets is required")
}) 

const editAccountValidationSchema = yup.object().shape({
    name: nameField,
    username: usernameField,
    password: yup
    .string()
    .trim()
    .nullable()
    .notRequired()
    .test(
      'password-strength',
      'Password must be at least 8 characters and contain at least one uppercase, lowercase, and a special character',
      function(value) {
        // Allow empty or null values
        if (!value || value.length === 0) {
          return true;
        }
        // If value exists, validate it
        return /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(value);
      }
    ),
}) 



export const validateCreateAccountForm = async (data, editAccount = false) => {
    try {
      const schema = editAccount ? editAccountValidationSchema : createAccountValidationSchema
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