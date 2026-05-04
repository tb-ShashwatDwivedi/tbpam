// Simple captcha service for generating and validating math-based captchas

/**
 * Generates a random integer between min and max (inclusive)
 */
function getRandomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generates a simple math captcha (addition or subtraction)
 * Returns an object with the question and the correct answer
 */
export function generateCaptcha() {
  const operations = ['+', '-'];
  const operation = operations[Math.floor(Math.random() * operations.length)];
  
  let num1, num2, answer, question;
  
  if (operation === '+') {
    num1 = getRandomInt(1, 20);
    num2 = getRandomInt(1, 20);
    answer = num1 + num2;
    question = `${num1} + ${num2}`;
  } else {
    // For subtraction, ensure the result is positive
    num1 = getRandomInt(10, 30);
    num2 = getRandomInt(1, num1);
    answer = num1 - num2;
    question = `${num1} - ${num2}`;
  }
  
  return {
    question,
    answer: answer.toString()
  };
}

/**
 * Validates the user's captcha input against the correct answer
 */
export function validateCaptcha(userInput, correctAnswer) {
  if (!userInput || !correctAnswer) {
    return false;
  }
  
  // Convert both to strings and trim whitespace for comparison
  const userAnswer = userInput.toString().trim();
  const correct = correctAnswer.toString().trim();
  
  return userAnswer === correct;
}

/**
 * Generates a simple text-based captcha with random characters
 * Alternative to math captcha
 */
export function generateTextCaptcha() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ123456789'; // Removed similar looking chars
  let result = '';
  
  for (let i = 0; i < 5; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  return {
    question: result,
    answer: result
  };
}

/**
 * Hook for managing captcha state in React components
 */
export function useCaptcha(type = 'math') {
  const [captcha, setCaptcha] = React.useState(() => 
    type === 'math' ? generateCaptcha() : generateTextCaptcha()
  );
  const [userInput, setUserInput] = React.useState('');
  const [error, setError] = React.useState('');

  const refreshCaptcha = () => {
    const newCaptcha = type === 'math' ? generateCaptcha() : generateTextCaptcha();
    setCaptcha(newCaptcha);
    setUserInput('');
    setError('');
  };

  const validate = () => {
    const isValid = validateCaptcha(userInput, captcha.answer);
    if (!isValid) {
      setError('Invalid captcha. Please try again.');
      refreshCaptcha();
      return false;
    }
    setError('');
    return true;
  };

  return {
    captcha,
    userInput,
    setUserInput,
    error,
    setError,
    refreshCaptcha,
    validate
  };
}

// React import for the hook (will be available when React is imported in components)
import React from 'react'; 