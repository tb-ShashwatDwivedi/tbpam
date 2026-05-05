// passwordValidator.js

export function passwordValidator(password, minLength=8) {
    
    // Regular expression for password validation
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&#]{8,}$/;
  
    if (password.length < minLength) {
      throw new Error('PASSWORD_TOO_SHORT');
    }
  
    if (!passwordRegex.test(password)) {
      throw new Error('PASSWORD_WEAK');
    }
  
    return true; // Return true if validation passes
  }
  