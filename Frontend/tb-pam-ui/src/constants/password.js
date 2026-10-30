/**
 * Minimum password length enforced on every user password entry point:
 * create user, edit user and bulk user upload.
 *
 * Keep the server-side policy (Password Policies > Minimum Password Length)
 * at or above this value so the UI never accepts what the backend rejects.
 */
export const PASSWORD_MIN_LENGTH = 12;

export const PASSWORD_MIN_LENGTH_MESSAGE = `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
