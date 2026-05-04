import * as yup from 'yup';
import {
  nameField,
  usersArrayField,
  commentField,
} from './fieldSchemas';

/**
 * CreateGroup form validation schema
 * Used for creating and editing groups
 */
export const createGroupValidationSchema = yup.object().shape({
  name: nameField,
  users: usersArrayField,
  comment: commentField,
});


export const validateCreateGroupForm = async (data) => {
  try {
    await createGroupValidationSchema.validate(data, { abortEarly: false });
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
