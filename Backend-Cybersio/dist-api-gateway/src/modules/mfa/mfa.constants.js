const MFA_AUDIT = {
  ENABLED: 'MFA_ENABLED',
  DISABLED: 'MFA_DISABLED',
  RESET: 'MFA_RESET',
  ENROLLMENT_COMPLETE: 'MFA_ENROLLMENT_COMPLETE',
  LOGIN_FAILED: 'MFA_LOGIN_FAILED',
};

const MFA_STATUS = {
  OFF: 'off',
  PENDING_ENROLLMENT: 'pending_enrollment',
  ENROLLED: 'enrolled',
};

const MFA_PURPOSE = {
  LOGIN: 'login',
  ENROLL: 'enroll',
};

module.exports = {
  MFA_AUDIT,
  MFA_STATUS,
  MFA_PURPOSE,
};
