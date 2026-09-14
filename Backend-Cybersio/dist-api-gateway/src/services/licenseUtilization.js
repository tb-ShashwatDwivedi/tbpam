const { query } = require('../database/db');
const { getActiveLicenseByProduct } = require('./licenseService');
const {
  getCapacityFields,
  getFeatureFields,
  CURRENT_KEY_MAP,
  LABELS,
  isFeatureEnabled,
} = require('./licenseProductConfig');

function storageMBToGB(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round((n / 1024) * 100) / 100;
}

function parseMetaInt(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function getMaxForField(license, fieldKey) {
  if (!license) return null;
  const meta = license.metadata && typeof license.metadata === 'object' ? license.metadata : {};

  if (fieldKey === 'storage_value') {
    return storageMBToGB(license.storage_value);
  }
  if (fieldKey === 'eps_value') {
    return parseMetaInt(license.eps_value);
  }
  if (fieldKey === 'max_assets') {
    return parseMetaInt(meta.max_assets) ?? parseMetaInt(license.max_assets);
  }

  return parseMetaInt(meta[fieldKey]) ?? parseMetaInt(license[fieldKey]);
}

async function resolveCurrentUsage(license, product, fieldKey) {
  const meta = license.metadata && typeof license.metadata === 'object' ? license.metadata : {};
  const currentKey = CURRENT_KEY_MAP[fieldKey] || `current_${fieldKey}`;

  if (meta[currentKey] != null) {
    return parseMetaInt(meta[currentKey]);
  }

  if (fieldKey === 'max_assets' && license.current_assets != null) {
    return parseMetaInt(license.current_assets);
  }

  if (
    ['max_enterprise_users', 'max_soc_analyst_users'].includes(fieldKey) &&
    product?.current_users != null
  ) {
    return parseMetaInt(product.current_users);
  }

  if (
    ['max_enterprise_entities', 'max_devices', 'max_scans'].includes(fieldKey) &&
    product?.current_assets != null
  ) {
    return parseMetaInt(product.current_assets);
  }

  return 0;
}

async function buildUtilizationForLicense(license, product) {
  const capacityFields = getCapacityFields(license.product_id, product?.name);
  const featureFields = getFeatureFields(license.product_id, product?.name);
  const utilization = [];

  for (const fieldKey of capacityFields) {
    const max = getMaxForField(license, fieldKey);
    if (max == null) continue;
    const current = await resolveCurrentUsage(license, product, fieldKey);
    const labels = LABELS[fieldKey] || { max: fieldKey, current: `Current ${fieldKey}` };
    utilization.push({
      attribute: fieldKey,
      label: labels.max,
      currentLabel: labels.current,
      maximum: max,
      current: current ?? 0,
      percent: max > 0 ? Math.round(((current ?? 0) / max) * 1000) / 10 : 0,
    });
  }

  const features = featureFields.map((key) => ({
    attribute: key,
    enabled: isFeatureEnabled(license.metadata?.[key] ?? license[key]),
    value: license.metadata?.[key] ?? license[key] ?? 'No',
  }));

  return {
    license_id: license.license_id,
    product_id: license.product_id,
    product_name: product?.name || null,
    license_key: license.license_key,
    status: license.status,
    start_date: license.start_date,
    end_date: license.end_date,
    utilization,
    features,
  };
}

async function getProductRow(productId) {
  const { rows } = await query(
    `SELECT product_id, name, current_users, current_assets FROM products WHERE product_id = $1`,
    [productId]
  );
  return rows[0] || null;
}

async function getUtilizationByProductId(productId) {
  const license = await getActiveLicenseByProduct(productId);
  if (!license) {
    const err = new Error('No active license found for product');
    err.status = 404;
    throw err;
  }
  const product = await getProductRow(productId);
  return buildUtilizationForLicense(license, product);
}

async function getAllActiveUtilization() {
  const { rows } = await query(
    `SELECT l.*, p.name AS product_name, p.current_users, p.current_assets
     FROM product_licenses l
     LEFT JOIN products p ON l.product_id = p.product_id
     WHERE l.status IN ('active', 'validated')
       AND l.start_date <= NOW()
       AND l.grace_end_date >= NOW()
     ORDER BY l.product_id ASC`
  );

  const snapshots = [];
  for (const row of rows) {
    snapshots.push(
      await buildUtilizationForLicense(row, {
        name: row.product_name,
        current_users: row.current_users,
        current_assets: row.current_assets,
      })
    );
  }
  return { utilization: snapshots };
}

module.exports = {
  buildUtilizationForLicense,
  getUtilizationByProductId,
  getAllActiveUtilization,
  getMaxForField,
  resolveCurrentUsage,
};
