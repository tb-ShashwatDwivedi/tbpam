// numberValidator.js

export function validateNumber(value) {
    // Check if the input is a valid number
    if (isNaN(value) || value === '') {
      throw new Error('INVALID_NUMBER');
    }
  
    return true;  // Return true if validation passes
}  