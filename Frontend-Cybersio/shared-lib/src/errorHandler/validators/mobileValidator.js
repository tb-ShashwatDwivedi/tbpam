// mobileNumberValidator.js

export function validateMobileNumber(mobileNumber) {
    // Regex for validating a standard 10-digit mobile number (this can be customized based on country format)
    const mobileNumberRegex = /^[0-9]{10}$/;
  
    if (!mobileNumberRegex.test(mobileNumber)) {
      throw new Error('INVALID_MOBILE_NUMBER');
    }
  
    return true; // Return true if validation passes
  }
  