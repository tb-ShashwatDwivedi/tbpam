import { SUCCESS_TYPES } from "../types/successTypes";


export const successMessages = {
  [SUCCESS_TYPES.CREATE_SUCCESS]: {
    message: (resource) => resource ? `${resource} created successfully` : "Form submitted successfully",
    title: 'Success!',
    icon: 'success',
  },
  [SUCCESS_TYPES.UPDATE_SUCCESS]: {
    message: (resource) => resource ? `${resource} updated successfully` : "Form submitted successfully",
    title: 'Success!',
    icon: 'success',
  },
  [SUCCESS_TYPES.PATCH_SUCCESS]: {
    message: (resource) => resource ? `${resource} edited successfully` : "Form submitted successfully",
    title: 'Success!',
    icon: 'success',
  },
  [SUCCESS_TYPES.DELETE_SUCCESS]: {
    message: (resource) => resource ? `${resource} deleted successfully` : "Form submitted successfully",
    title: 'Success!',
    icon: 'success',
  },
};
