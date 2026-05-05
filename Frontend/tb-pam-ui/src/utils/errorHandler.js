/**
 * Parse error response from API and extract user-friendly error message
 * 
 * @param {Error} error - The error object from API call
 * @param {string} defaultMessage - Default message if no specific error found
 * @returns {string} - Parsed error message
 */
export const parseErrorMessage = (error, defaultMessage = 'An error occurred') => {
  // Check for nested errors array (e.g., { message: { errors: [...] } })
  if (error?.response?.data?.message?.errors) {
    const errors = error.response.data.message.errors
    return Array.isArray(errors) ? errors.join(', ') : String(errors)
  }
  
  // Check for direct message string
  if (error?.response?.data?.message) {
    return String(error.response.data.message)
  }
  
  // Check for error message in response data
  if (error?.response?.data?.error) {
    return String(error.response.data.error)
  }
  
  // Check for axios error message
  if (error?.message) {
    return error.message
  }
  
  return defaultMessage
}

/**
 * Handle API error and show toast notification
 * 
 * @param {Error} error - The error object from API call
 * @param {Function} toastError - Toast error function
 * @param {string} defaultMessage - Default message if no specific error found
 */
export const handleApiError = (error, toastError, defaultMessage = 'An error occurred') => {
  const errorMessage = parseErrorMessage(error, defaultMessage)
  console.error('API Error:', error)
  toastError(errorMessage)
}
