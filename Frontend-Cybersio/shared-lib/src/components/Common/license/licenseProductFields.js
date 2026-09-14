import { getLiveCapacityOverrides } from './licenseLiveMetrics';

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

const PRODUCT_CAPACITY_FIELDS = {
  TBSIEM: [
    { key: 'eps_value', label: 'Max EPS', currentLabel: 'Current EPS' },
    { key: 'storage_value', label: 'Max Storage (GB)', currentLabel: 'Current Storage (GB)' },
  ],
  TBSYSLOG: [
    { key: 'eps_value', label: 'Max EPS', currentLabel: 'Current EPS' },
    { key: 'storage_value', label: 'Max Storage (GB)', currentLabel: 'Current Storage (GB)' },
  ],
  TBSOAR: [{ key: 'max_soc_analyst_users', label: 'Max SOC Analyst Users', currentLabel: 'Current Users' }],
  TBUEBA: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', currentLabel: 'Current Users' },
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', currentLabel: 'Current Entities' },
  ],
  TBVA: [
    { key: 'max_scans', label: 'Max Scans', currentLabel: 'Current Scans' },
    { key: 'max_assets', label: 'Max Assets', currentLabel: 'Current Assets' },
  ],
  TBIAM: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', currentLabel: 'Current Users' },
    { key: 'max_enterprise_applications', label: 'Max Enterprise Applications', currentLabel: 'Current Applications' },
  ],
  TBNAC: [{ key: 'max_enterprise_entities', label: 'Max Enterprise Entities', currentLabel: 'Current Entities' }],
  TBPATCH: [{ key: 'max_enterprise_entities', label: 'Max Enterprise Entities', currentLabel: 'Current Entities' }],
  TBPAM: [{ key: 'max_devices', label: 'Max Devices', currentLabel: 'Current Devices' }],
  ASTRAAI: [],
};

/** Products that use dedicated monitoring UI (EPS/SSE) or should not show the generic utilization card */
const PRODUCTS_WITHOUT_UTILIZATION_CARD = new Set(['TBSIEM', 'TBSYSLOG', 'TBVA']);

const PRODUCT_FEATURE_FIELDS = {
  TBUEBA: [{ key: 'itdr_capability', label: 'ITDR Capability' }],
  TBPAM: [{ key: 'password_vault_capability', label: 'Password Vault Capability' }],
  TBIAM: [{ key: 'mfa_capability', label: 'MFA Capability' }],
  TBNAC: [
    { key: 'aaa_capability', label: 'AAA Capability' },
    { key: 'captive_portal_capability', label: 'Captive Portal Capability' },
  ],
  TBPATCH: [{ key: 'va_capability', label: 'VA Capability' }],
};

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

const toNumber = (value) => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const storageMBToGB = (value) => {
  const n = toNumber(value);
  if (n == null || n <= 0) return null;
  return Math.round((n / 1024) * 100) / 100;
};

const resolveCapacityMax = (fieldKey, license = {}, metadata = {}, util = null) => {
  if (util?.maximum != null) return toNumber(util.maximum);

  if (fieldKey === 'storage_value') {
    return (
      toNumber(license.storage_value_gb)
      ?? toNumber(metadata.storage_value_gb)
      ?? storageMBToGB(license.storage_value)
      ?? storageMBToGB(metadata.storage_value)
    );
  }

  if (fieldKey === 'eps_value') {
    return toNumber(metadata.eps_value ?? license.eps_value);
  }

  return toNumber(metadata[fieldKey] ?? license[fieldKey]);
};

const normalizeProductName = (name = '') => String(name).trim().toUpperCase().replace(/\s+/g, '');

const getProductKey = (license = {}) => PRODUCT_ID_MAP[Number(license.product_id)] || normalizeProductName(license.product_name);

const normalizeFeatureValue = (value) => {
  if (value == null || value === '') return 'No';
  const normalized = String(value).trim();
  if (normalized.toLowerCase() === 'yes') return 'Yes';
  if (normalized.toLowerCase() === 'no') return 'No';
  return normalized;
};

export function getLicenseDetailRows(license = {}, utilSnapshot = null) {
  const productKey = getProductKey(license);
  const capacityDefs = PRODUCT_CAPACITY_FIELDS[productKey] || [];
  const featureDefs = PRODUCT_FEATURE_FIELDS[productKey] || [];
  const metadata = license.metadata && typeof license.metadata === 'object' ? license.metadata : {};

  const utilByAttribute = {};
  (utilSnapshot?.utilization || []).forEach((item) => {
    if (item?.attribute) utilByAttribute[item.attribute] = item;
  });

  const utilFeaturesByAttribute = {};
  (utilSnapshot?.features || []).forEach((item) => {
    if (item?.attribute) utilFeaturesByAttribute[item.attribute] = item;
  });

  const capacityRows = capacityDefs
    .map((def) => {
      const util = utilByAttribute[def.key];
      const max = resolveCapacityMax(def.key, license, metadata, util);
      if (max == null || max <= 0) return null;

      const currentKey = CURRENT_KEY_MAP[def.key];
      const currentFromLicense = toNumber(metadata[currentKey] ?? license[currentKey]);
      const current = toNumber(util?.current) ?? currentFromLicense ?? 0;
      return {
        key: def.key,
        label: util?.label || def.label,
        currentLabel: util?.currentLabel || def.currentLabel,
        max,
        current,
        percent: max > 0 ? Math.round((current / max) * 1000) / 10 : 0,
      };
    })
    .filter(Boolean);

  const featureRows = featureDefs.map((def) => {
    const utilFeature = utilFeaturesByAttribute[def.key];
    const raw = utilFeature?.value ?? metadata[def.key] ?? license[def.key];
    return {
      key: def.key,
      label: def.label,
      value: normalizeFeatureValue(raw),
      enabled: utilFeature?.enabled ?? normalizeFeatureValue(raw).toLowerCase() === 'yes',
    };
  });

  const infoRows = [];
  if (license.enforcement_mode) infoRows.push({ key: 'enforcement_mode', label: 'Enforcement', value: license.enforcement_mode });
  if (license.grace_days != null) infoRows.push({ key: 'grace_days', label: 'Grace Days', value: license.grace_days });

  return { capacityRows, featureRows, infoRows };
}

const applyLiveCapacityOverrides = (items, license, liveMetrics) => {
  if (!liveMetrics || !items?.length) return items;

  const overrides = getLiveCapacityOverrides(license.product_id, liveMetrics);
  if (!Object.keys(overrides).length) return items;

  return items.map((item) => {
    const liveCurrent = overrides[item.key];
    if (liveCurrent == null) return item;

    const current = Number(liveCurrent) || 0;
    const max = item.max;
    return {
      ...item,
      current,
      percent: max > 0 ? Math.round((current / max) * 1000) / 10 : 0,
    };
  });
};

export function getCapacityDisplayItems(
  license = {},
  utilSnapshot = null,
  { skipEpsStorage = false, liveMetrics = null } = {}
) {
  const productKey = getProductKey(license);
  if (PRODUCTS_WITHOUT_UTILIZATION_CARD.has(productKey)) {
    return [];
  }

  const { capacityRows } = getLicenseDetailRows(license, utilSnapshot);

  let items;
  if (utilSnapshot?.utilization?.length > 0) {
    items = utilSnapshot.utilization.map((item) => ({
      key: item.attribute,
      label: item.label,
      currentLabel: item.currentLabel,
      max: item.maximum,
      current: item.current ?? 0,
      percent: item.percent ?? (item.maximum > 0 ? Math.round(((item.current ?? 0) / item.maximum) * 1000) / 10 : 0),
    }));
  } else if (skipEpsStorage) {
    items = capacityRows.filter((row) => !['eps_value', 'storage_value'].includes(row.key));
  } else {
    items = capacityRows;
  }

  return applyLiveCapacityOverrides(items, license, liveMetrics);
}
