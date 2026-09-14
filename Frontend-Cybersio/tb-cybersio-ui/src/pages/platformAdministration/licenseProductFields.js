const YES_NO_OPTIONS = [
  { label: 'Yes', value: 'Yes' },
  { label: 'No', value: 'No' },
];

export const normalizeProductKey = (name = '') =>
  String(name).trim().toUpperCase().replace(/\s+/g, '');

export const PRODUCT_CAPACITY_FIELDS = {
  TBSIEM: [
    { key: 'eps_value', label: 'Max EPS', type: 'number', min: 1, required: true },
    { key: 'storage_value', label: 'Max Storage (GB)', type: 'number', min: 1, required: true },
  ],
  TBSYSLOG: [
    { key: 'eps_value', label: 'Max EPS', type: 'number', min: 1, required: true },
    { key: 'storage_value', label: 'Max Storage (GB)', type: 'number', min: 1, required: true },
  ],
  TBSOAR: [
    { key: 'max_soc_analyst_users', label: 'Max SOC Analyst Users', type: 'number', min: 1, required: true, description: 'Maximum users allowed to access tbSOAR' },
  ],
  TBUEBA: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', type: 'number', min: 1, required: true, description: 'Maximum users monitored by UEBA' },
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', type: 'number', min: 1, required: true, description: 'Maximum entities monitored by UEBA' },
  ],
  TBVA: [],
  TBIAM: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', type: 'number', min: 1, required: true, description: 'Maximum managed identities' },
    { key: 'max_enterprise_applications', label: 'Max Enterprise Applications', type: 'number', min: 1, required: true, description: 'Maximum onboarded enterprise applications' },
  ],
  TBNAC: [
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', type: 'number', min: 1, required: true, description: 'Maximum managed network entities' },
  ],
  TBPATCH: [
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', type: 'number', min: 1, required: true, description: 'Maximum managed endpoints' },
  ],
  TBPAM: [
    { key: 'max_devices', label: 'Max Devices', type: 'number', min: 1, required: true, description: 'Maximum managed privileged devices' },
  ],
  ASTRAAI: [],
};

export const PRODUCT_FEATURE_FIELDS = {
  TBUEBA: [
    { key: 'itdr_capability', label: 'ITDR Capability', description: 'Enables Identity Threat Detection & Response module', required: true },
  ],
  TBPAM: [
    { key: 'password_vault_capability', label: 'Password Vault Capability', description: 'Enables password vault functionality', required: true },
  ],
  TBIAM: [
    { key: 'mfa_capability', label: 'MFA Capability', description: 'Enables Multi-Factor Authentication', required: true },
  ],
  TBNAC: [
    { key: 'aaa_capability', label: 'AAA Capability', description: 'Authentication, Authorization & Accounting feature', required: true },
    { key: 'captive_portal_capability', label: 'Captive Portal Capability', description: 'To enable Captive Portal capabilities', required: true },
  ],
  TBPATCH: [
    { key: 'va_capability', label: 'VA Capability', description: 'Enables Vulnerability Assessment capability', required: true },
  ],
};

export function getProductFields(productName) {
  const key = normalizeProductKey(productName);
  return {
    capacity: PRODUCT_CAPACITY_FIELDS[key] || [],
    features: PRODUCT_FEATURE_FIELDS[key] || [],
  };
}

export function getDefaultProductFieldValues(productName) {
  const { capacity, features } = getProductFields(productName);
  const values = {};
  capacity.forEach((field) => {
    values[field.key] = '';
  });
  features.forEach((field) => {
    values[field.key] = 'No';
  });
  return values;
}

export function formatLicenseStatus(status) {
  if (['active', 'validated'].includes(status)) return 'Active';
  if (['issued', 'inactive'].includes(status)) return 'Inactive';
  if (status === 'expired') return 'Expired';
  if (status === 'revoked') return 'Revoked';
  return status || '-';
}

export function isWithinActivationWindow(license) {
  if (!license?.start_date || !license?.end_date) return false
  const now = new Date()
  const start = new Date(license.start_date)
  const end = new Date(license.end_date)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false
  return start <= now && end > now
}

export function canActivateLicense(licenseOrStatus) {
  if (typeof licenseOrStatus !== 'object' || !licenseOrStatus) return false

  const { status } = licenseOrStatus
  if (!['issued', 'inactive', 'expired'].includes(status)) return false

  return isWithinActivationWindow(licenseOrStatus)
}

export function canDeactivateLicense(status) {
  return ['active', 'validated'].includes(status);
}

export { YES_NO_OPTIONS };
