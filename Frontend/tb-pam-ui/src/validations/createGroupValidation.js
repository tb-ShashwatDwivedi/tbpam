import * as yup from 'yup';
import {
  usersArrayField,
  commentField,
} from './fieldSchemas';

const trimString = (value, originalValue) =>
  typeof originalValue === 'string' ? originalValue.trim() : originalValue;

const groupNameField = yup
  .string()
  .transform(trimString)
  .trim()
  .required('Group Name is required')
  .matches(/^[a-zA-Z]/, 'Group Name must start with a letter');

/**
 * CreateGroup form validation schema
 * Used for creating and editing groups
 */
export const createGroupValidationSchema = yup.object().shape({
  name: groupNameField,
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
        if (!errors[err.path]) {
          errors[err.path] = err.message;
        }
      });
    }
    return {
      isValid: false,
      errors,
    };
  }
};
