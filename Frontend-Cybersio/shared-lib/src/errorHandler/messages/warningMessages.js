import { WARNING_TYPES } from "../types/warningTypes";


export const warningMessages = {
  [WARNING_TYPES.CREATE_WARNING]: {
    message: (resource) => resource ? `${resource} created partially with warning` : "Form submitted successfully",
    title: 'Warning!',
    icon: 'warning',
  },
  [WARNING_TYPES.UPDATE_WARNING]: {
    message: (resource) => resource ? `${resource} updated partially with warning` : "Form submitted successfully",
    title: 'Warning!',
    icon: 'warning',
  },
  [WARNING_TYPES.PATCH_WARNING]: {
    message: (resource) => resource ? `${resource} edited partially with warning` : "Form submitted successfully",
    title: 'Warning!',
    icon: 'warning',
  },
  [WARNING_TYPES.DELETE_WARNING]: {
    message: (resource) => resource ? `${resource} deleted partially with warning` : "Form submitted successfully",
    title: 'Warning!',
    icon: 'warning',
  },
};
