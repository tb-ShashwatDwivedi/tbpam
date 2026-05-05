// textValidator.js

export function validateText(value, minLength = 1, maxLength = 255) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new Error('TEXT_EMPTY');
    }
  
    if (value.length < minLength) {
      throw new Error(`TEXT_TOO_SHORT: Minimum length is ${minLength} characters.`);
    }
  
    if (value.length > maxLength) {
      throw new Error(`TEXT_TOO_LONG: Maximum length is ${maxLength} characters.`);
    }
  
    return true;  // Return true if validation passes
}
  