/**
 * Parse error response from API and extract user-friendly error message
 * 
 * @param {Error} error - The error object from API call
 * @param {string} defaultMessage - Default message if no specific error found
 * @returns {string} - Parsed error message
 */
const messageFromPayload = (payload) => {
  if (payload == null) return null;
  if (typeof payload === 'string' && payload.trim()) return payload.trim();
  if (typeof payload !== 'object') return null;

  if (typeof payload.message === 'string' && payload.message.trim()) {
    return payload.message.trim();
  }

  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    return payload.errors.map((e) => (typeof e === 'string' ? e : e?.message || String(e))).join(', ');
  }

  const translated = payload.translatableMessage?.variables?.MESSAGE;
  if (typeof translated === 'string' && translated.trim()) {
    return translated.trim();
  }

  return null;
};

export const parseErrorMessage = (error, defaultMessage = 'An error occurred') => {
  const data = error?.response?.data ?? error?.data;

  const fromDataMessage = messageFromPayload(data?.message);
  if (fromDataMessage) return fromDataMessage;

  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }

  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }

  if (typeof error?.message === 'string' && error.message.trim() && !error.message.startsWith('Request failed')) {
    return error.message.trim();
  }

  return defaultMessage;
};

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
