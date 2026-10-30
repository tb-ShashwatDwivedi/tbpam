/**
 * Shared recipient validation for report scheduling and on-demand report runs.
 *
 * Both flows require at least one valid email address, so the rules live here
 * to keep the "Schedule Report" and "Run Report" modals consistent.
 */

export const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

/** Trim, drop blanks and keep the original order */
export const normalizeRecipients = (recipients) =>
  (Array.isArray(recipients) ? recipients : [])
    .map((r) => String(r ?? '').trim())
    .filter(Boolean);

export const getInvalidRecipients = (recipients) =>
  normalizeRecipients(recipients).filter((r) => !EMAIL_REGEX.test(r));

/**
 * Validate a recipient list for a report schedule or a report run.
 * @param {string[]} recipients - Raw recipient values from the form
 * @returns {{ valid: boolean, recipients: string[], message?: string }}
 */
export const validateRecipients = (recipients) => {
  const filled = normalizeRecipients(recipients);

  if (filled.length === 0) {
    return {
      valid: false,
      recipients: filled,
      message: 'At least one recipient email is required.',
    };
  }

  const invalid = filled.filter((r) => !EMAIL_REGEX.test(r));

  if (invalid.length === 1) {
    return {
      valid: false,
      recipients: filled,
      message: `Invalid email: ${invalid[0]}`,
    };
  }

  if (invalid.length > 1) {
    return {
      valid: false,
      recipients: filled,
      message: 'One or more recipient emails are invalid.',
    };
  }

  return { valid: true, recipients: filled };
};
