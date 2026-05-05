import { ERROR_TYPES } from "../types/errorTypes";

export const errorMessages = {
  [ERROR_TYPES.TYPE_MISMATCH]: {
    message: 'There was a type mismatch. Please check your input.',
    title: 'Type Error',
    icon: 'error',
  },
  [ERROR_TYPES.PASSWORD_MISMATCH]: {
    message: 'Password did not match.',
    title: 'Mismatch Error',
    icon: 'error',
  },
  [ERROR_TYPES.FIELD_MISSING]: {
    message: (fieldName) => `${fieldName} is required. Please provide a value.`,
    title: 'Field Missing',
    icon: 'error',
  },
  [ERROR_TYPES.INVALID_EMAIL]: {
    message: 'Please provide a valid email address.',
    title: 'Invalid Email',
    icon: 'error',
  },
  [ERROR_TYPES.TEXT_EMPTY]: {
    message: 'This field cannot be empty.',
    title: 'Text Input Error',
    icon: 'error',
  },
  [ERROR_TYPES.TEXT_TOO_SHORT]: {
    message: (minLength) => `Text is too short. Minimum length is ${minLength} characters.`,
    title: 'Text Input Error',
    icon: 'error',
  },
  [ERROR_TYPES.TEXT_TOO_LONG]: {
    message: (maxLength) => `Text is too long. Maximum length is ${maxLength} characters.`,
    title: 'Text Input Error',
    icon: 'error',
  },
  [ERROR_TYPES.SERVER_ERROR]: {
    message: (errorMsg) => errorMsg || 'An error occurred on the server.',
    title: 'Server Error',
    icon: 'error',
  },
  [ERROR_TYPES.NETWORK_ERROR]: {
    message: (errorMsg) => errorMsg || 'There was a network issue. Please try again later.',
    title: 'Network Error',
    icon: 'error',
  },
  [ERROR_TYPES.IN_USE]: {
    message: (errorMsg) => errorMsg || "Already in use; can't be deleted",
    title: 'Already in Use',
    icon: 'error',
  },
  [ERROR_TYPES.INVALID_MOBILE_NUMBER]: {
    message: 'Please provide a valid 10-digit mobile number.',
    title: 'Invalid Mobile Number',
    icon: 'error',
  },
  [ERROR_TYPES.PASSWORD_TOO_SHORT]: {
    message: 'Password must be at least 8 characters long.',
    title: 'Password Too Short',
    icon: 'error',
  },
  [ERROR_TYPES.PASSWORD_WEAK]: {
    message: 'Password must be atleast 12 characters long and must include at least one uppercase letter, one number, and one special character.',
    title: 'Weak Password',
    icon: 'error',
  },
  [ERROR_TYPES.NAME_VALIDATION]: {
    message: 'Name check validation failed',
    title: 'Name validation failed',
    icon: 'error',
  },
};
