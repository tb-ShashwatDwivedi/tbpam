// handleError.js
import Swal from 'sweetalert2';
import { errorMessages } from './messages/errorMessages';
import { successMessages } from './messages/successMessages';
import { warningMessages } from './messages/warningMessages';

export function handler(errType, additionalData = {}) {
  const errConfig = errorMessages[errType] || successMessages[errType] || warningMessages[errType];

  if (!errConfig) {
    console.error('Unknown error type:', errType);
    return;
  }

  let messageContent = typeof errConfig.message === 'function'
    ? errConfig.message(additionalData)
    : errConfig.message;

  if (typeof additionalData === 'object' && !Array.isArray(additionalData)) {
    const messages = Object.entries(additionalData).map(
      ([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`
    );
    messageContent = messages.join('<br>');
  }

  Swal.fire({
    icon: errConfig.icon,
    title: errConfig.title,
    html: messageContent,
  });
}
