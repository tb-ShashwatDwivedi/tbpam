// emailValidator.js

export function validateEmail(email) {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    
    if (!emailRegex.test(email)) {
      throw new Error('INVALID_EMAIL');
    }
    
    return true;  // Return true if validation passes
}