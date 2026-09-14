/**
 * Product license field definitions — mirrors Phase 2 spec (tool / capacity / feature licensing).
 */

const PRODUCT_ID_MAP = {
  1: 'TBSIEM',
  2: 'TBSYSLOG',
  3: 'TBUEBA',
  4: 'TBSOAR',
  5: 'TBVA',
  6: 'TBIAM',
  7: 'TBNAC',
  8: 'TBPATCH',
  9: 'TBPAM',
  10: 'ASTRAAI',
};

const CAPACITY_FIELDS = {
  TBSIEM: ['eps_value', 'storage_value'],
  TBSYSLOG: ['eps_value', 'storage_value'],
  TBSOAR: ['max_soc_analyst_users'],
  TBUEBA: ['max_enterprise_users', 'max_enterprise_entities'],
  TBVA: ['max_scans', 'max_assets'],
  ASTRAAI: [],
  TBIAM: ['max_enterprise_users', 'max_enterprise_applications'],
  TBNAC: ['max_enterprise_entities'],
  TBPATCH: ['max_enterprise_entities'],
  TBPAM: ['max_devices'],
  ASTRAAI: [],
};

const FEATURE_FIELDS = {
  TBUEBA: ['itdr_capability'],
  TBPAM: ['password_vault_capability'],
  TBIAM: ['mfa_capability'],
  TBNAC: ['aaa_capability', 'captive_portal_capability'],
  TBPATCH: ['va_capability'],
};

const METADATA_FIELDS = [
  'max_users',
  'max_assets',
  'asset_scope',
  'max_soc_analyst_users',
  'max_enterprise_users',
  'max_enterprise_entities',
  'max_enterprise_applications',
  'max_devices',
  'max_scans',
  'itdr_capability',
  'password_vault_capability',
  'mfa_capability',
  'aaa_capability',
  'captive_portal_capability',
  'va_capability',
  'current_eps',
  'current_storage_gb',
  'current_soc_analyst_users',
  'current_enterprise_users',
  'current_enterprise_entities',
  'current_enterprise_applications',
  'current_devices',
  'current_scans',
];

const CURRENT_KEY_MAP = {
  eps_value: 'current_eps',
  storage_value: 'current_storage_gb',
  max_soc_analyst_users: 'current_soc_analyst_users',
  max_enterprise_users: 'current_enterprise_users',
  max_enterprise_entities: 'current_enterprise_entities',
  max_enterprise_applications: 'current_enterprise_applications',
  max_devices: 'current_devices',
  max_scans: 'current_scans',
  max_assets: 'current_assets',
};

const LABELS = {
  eps_value: { max: 'Max EPS', current: 'Current EPS' },
  storage_value: { max: 'Max Storage (GB)', current: 'Current Storage (GB)' },
  max_soc_analyst_users: { max: 'Max SOC Analyst Users', current: 'Current Users' },
  max_enterprise_users: { max: 'Max Enterprise Users', current: 'Current Users' },
  max_enterprise_entities: { max: 'Max Enterprise Entities', current: 'Current Entities' },
  max_enterprise_applications: { max: 'Max Enterprise Applications', current: 'Current Applications' },
  max_devices: { max: 'Max Devices', current: 'Current Devices' },
  max_scans: { max: 'Max Scans', current: 'Current Scans' },
  max_assets: { max: 'Max Assets', current: 'Current Assets' },
};

function getProductKey(productId, productName = '') {
  const byId = PRODUCT_ID_MAP[Number(productId)];
  if (byId) return byId;
  return String(productName).trim().toUpperCase().replace(/\s+/g, '');
}

function getCapacityFields(productId, productName) {
  return CAPACITY_FIELDS[getProductKey(productId, productName)] || [];
}

function getFeatureFields(productId, productName) {
  return FEATURE_FIELDS[getProductKey(productId, productName)] || [];
}

function isFeatureEnabled(value) {
  if (value == null || value === '') return true;
  return String(value).toLowerCase() !== 'no';
}

const PRODUCT_REQUIRED_FIELDS = {
  TBSIEM: {
    capacity: ['eps_value', 'storage_value'],
    features: [],
  },
  TBSYSLOG: {
    capacity: ['eps_value', 'storage_value'],
    features: [],
  },
  TBSOAR: {
    capacity: ['max_soc_analyst_users'],
    features: [],
  },
  TBUEBA: {
    capacity: ['max_enterprise_users', 'max_enterprise_entities'],
    features: ['itdr_capability'],
  },
  TBVA: {
    capacity: [],
    features: [],
  },
  TBIAM: {
    capacity: ['max_enterprise_users', 'max_enterprise_applications'],
    features: ['mfa_capability'],
  },
  TBNAC: {
    capacity: ['max_enterprise_entities'],
    features: ['aaa_capability', 'captive_portal_capability'],
  },
  TBPATCH: {
    capacity: ['max_enterprise_entities'],
    features: ['va_capability'],
  },
  TBPAM: {
    capacity: ['max_devices'],
    features: ['password_vault_capability'],
  },
  ASTRAAI: {
    capacity: [],
    features: [],
  },
};

const FIELD_LABELS = {
  eps_value: 'Max EPS',
  storage_value: 'Max Storage (GB)',
  max_soc_analyst_users: 'Max SOC Analyst Users',
  max_enterprise_users: 'Max Enterprise Users',
  max_enterprise_entities: 'Max Enterprise Entities',
  max_enterprise_applications: 'Max Enterprise Applications',
  max_devices: 'Max Devices',
  itdr_capability: 'ITDR Capability',
  password_vault_capability: 'Password Vault Capability',
  mfa_capability: 'MFA Capability',
  aaa_capability: 'AAA Capability',
  captive_portal_capability: 'Captive Portal Capability',
  va_capability: 'VA Capability',
};

function getPayloadValue(payload, field) {
  if (payload[field] !== undefined && payload[field] !== null && payload[field] !== '') {
    return payload[field];
  }
  if (payload.metadata && payload.metadata[field] != null && payload.metadata[field] !== '') {
    return payload.metadata[field];
  }
  return undefined;
}

function validateProductLicensePayload(productId, productName, payload = {}) {
  const productKey = getProductKey(productId, productName);
  const rules = PRODUCT_REQUIRED_FIELDS[productKey];
  if (!rules) return;

  const errors = [];

  for (const field of rules.capacity || []) {
    const value = getPayloadValue(payload, field);
    const num = Number(value);
    if (value == null || value === '' || !Number.isFinite(num) || num <= 0) {
      errors.push(`${FIELD_LABELS[field] || field} is required and must be greater than 0`);
    }
  }

  for (const field of rules.features || []) {
    const value = getPayloadValue(payload, field);
    if (value == null || value === '') {
      errors.push(`${FIELD_LABELS[field] || field} is required`);
    } else if (!['Yes', 'No', 'yes', 'no'].includes(String(value))) {
      errors.push(`${FIELD_LABELS[field] || field} must be Yes or No`);
    }
  }

  if (errors.length) {
    const err = new Error(errors.join('; '));
    err.status = 400;
    throw err;
  }
}

module.exports = {
  PRODUCT_ID_MAP,
  CAPACITY_FIELDS,
  FEATURE_FIELDS,
  METADATA_FIELDS,
  CURRENT_KEY_MAP,
  LABELS,
  getProductKey,
  getCapacityFields,
  getFeatureFields,
  isFeatureEnabled,
  PRODUCT_REQUIRED_FIELDS,
  FIELD_LABELS,
  validateProductLicensePayload,
};
