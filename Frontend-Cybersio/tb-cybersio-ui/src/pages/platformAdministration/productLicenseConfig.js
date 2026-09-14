export const YES_NO_OPTIONS = [
  { label: 'Yes', value: 'Yes' },
  { label: 'No', value: 'No' },
]

export const normalizeProductName = (name = '') =>
  String(name).trim().toUpperCase().replace(/\s+/g, '')

export const isLicenseActive = (status) =>
  ['active', 'validated'].includes(String(status || '').toLowerCase())

export const isLicenseInactive = (status) =>
  ['issued', 'inactive'].includes(String(status || '').toLowerCase())

export const formatLicenseStatus = (status) => {
  const s = String(status || '').toLowerCase()
  if (['active', 'validated'].includes(s)) return 'Active'
  if (['issued', 'inactive'].includes(s)) return 'Inactive'
  if (s === 'expired') return 'Expired'
  if (s === 'revoked') return 'Revoked'
  return status || '-'
}

export const PRODUCT_FIELD_CONFIG = {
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
    { key: 'itdr_capability', label: 'ITDR Capability', type: 'select', options: YES_NO_OPTIONS, required: true, description: 'Enables Identity Threat Detection & Response module' },
  ],
  TBPAM: [
    { key: 'max_devices', label: 'Max Devices', type: 'number', min: 1, required: true, description: 'Maximum managed privileged devices' },
    { key: 'password_vault_capability', label: 'Password Vault Capability', type: 'select', options: YES_NO_OPTIONS, required: true, description: 'Enables password vault functionality' },
  ],
  TBIAM: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', type: 'number', min: 1, required: true, description: 'Maximum managed identities' },
    { key: 'max_enterprise_applications', label: 'Max Enterprise Applications', type: 'number', min: 1, required: true, description: 'Maximum onboarded enterprise applications' },
    { key: 'mfa_capability', label: 'MFA Capability', type: 'select', options: YES_NO_OPTIONS, required: true, description: 'Enables Multi-Factor Authentication' },
  ],
  TBNAC: [
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', type: 'number', min: 1, required: true, description: 'Maximum managed network entities' },
    { key: 'aaa_capability', label: 'AAA Capability', type: 'select', options: YES_NO_OPTIONS, required: true, description: 'Authentication, Authorization & Accounting feature' },
    { key: 'captive_portal_capability', label: 'Captive Portal Capability', type: 'select', options: YES_NO_OPTIONS, required: true, description: 'To enable Captive Portal capabilities' },
  ],
  TBPATCH: [
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', type: 'number', min: 1, required: true, description: 'Maximum managed endpoints' },
    { key: 'va_capability', label: 'VA Capability', type: 'select', options: YES_NO_OPTIONS, required: true, description: 'Enables Vulnerability Assessment capability' },
  ],
  TBVA: [
    { key: 'max_scans', label: 'Max Scans', type: 'number', min: 1, required: true, description: 'Maximum vulnerability scans' },
    { key: 'max_assets', label: 'Max Assets', type: 'number', min: 1, required: true, description: 'Maximum scanned assets' },
  ],
  ASTRAAI: [],
}

export const PRODUCT_ID_FIELD_CONFIG = {
  '1': 'TBSIEM', '2': 'TBSYSLOG', '3': 'TBUEBA', '4': 'TBSOAR',
  '5': 'TBVA', '6': 'TBIAM', '7': 'TBNAC', '8': 'TBPATCH',
  '9': 'TBPAM', '10': 'ASTRAAI',
}

export const ALL_PRODUCT_FIELD_KEYS = [
  ...new Set(Object.values(PRODUCT_FIELD_CONFIG).flatMap((f) => f.map((x) => x.key))),
]

export const getProductFieldsById = (productId, productName = '') => {
  const key = PRODUCT_ID_FIELD_CONFIG[String(productId)]
  if (key && PRODUCT_FIELD_CONFIG[key]) return PRODUCT_FIELD_CONFIG[key]
  return PRODUCT_FIELD_CONFIG[normalizeProductName(productName)] || []
}
