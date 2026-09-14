const { query } = require('../database/db');
const ServiceClient = require('./ServiceClient');
const logger = require('../utils/logger');
const dotenv = require('dotenv');
dotenv.config();

function getProductId(req) {
  const headerVal = req.headers['x-product-id'];
  if (headerVal) {
    const parsed = parseInt(headerVal, 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const envVal = process.env.TBIAM_PRODUCT_ID;
  if (envVal) {
    const parsed = parseInt(envVal, 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  // return null;
}
function getProductIdSIEM(req) {
  const headerVal = req.headers['x-product-id'];
  if (headerVal) {
    const parsed = parseInt(headerVal, 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const envVal = process.env.TBSIEM_PRODUCT_ID;
  if (envVal) {
    const parsed = parseInt(envVal, 10);;
    if (!Number.isNaN(parsed)) return parsed;
  }
  // return null;
}

async function getActiveLicenseByProduct(productId) {
  const id = Number(productId);
  if (productId == null || productId === '' || !Number.isFinite(id)) {

    return null;
  }
  const sql = `
    SELECT
      pl.*,
      (NULLIF(pl.metadata->>'max_users',''))::int AS max_users,
      COALESCE(
        (NULLIF(pl.metadata->>'max_assets',''))::int,
        pl.max_assets
      ) AS max_assets,
      pl.metadata->>'asset_scope' AS asset_scope
    FROM product_licenses pl
    WHERE pl.product_id = $1
      AND pl.status IN ('active', 'validated')
      AND pl.start_date <= NOW()
      AND pl.grace_end_date >= NOW()
    ORDER BY pl.updated_at DESC
    LIMIT 1
  `;
  const { rows } = await query(sql, [id]);
  return rows[0] || null;
}

async function countUsers(productId) {
  const { rows } = await query(`SELECT current_users::int AS c FROM products WHERE product_id = $1`, [productId]);
  // const { rows } = await query(`SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`);
  return rows[0]?.c || 0;
}
async function countUsersSIEM(productId) {

  const { rows } = await query(`SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`);
  return rows[0]?.c || 0;
}

async function safeCountFromTbpam(endpoint) {
  const client = new ServiceClient('tbpam');
  const res = await client.get(endpoint);
  const data = res?.data;
  if (Array.isArray(data)) return data.length;
  if (data && typeof data.total === 'number') return data.total;
  if (data && Array.isArray(data.items)) return data.items.length;
  return 0;
}

async function countAssets(assetKind) {
  // Sum across types if 'any'
  if (!assetKind || assetKind === 'any') {
    const [hosts, devices, databases, clouds] = await Promise.all([
      safeCountFromTbpam('/api/v1/tbpam/hosts'),
      safeCountFromTbpam('/api/v1/tbpam/devices'),
      safeCountFromTbpam('/api/v1/tbpam/databases'),
      safeCountFromTbpam('/api/v1/tbpam/clouds')
    ]);
    return hosts + devices + databases + clouds;
  }
  if (assetKind === 'host') return safeCountFromTbpam('/api/v1/tbpam/hosts');
  if (assetKind === 'device') return safeCountFromTbpam('/api/v1/tbpam/devices');
  if (assetKind === 'database') return safeCountFromTbpam('/api/v1/tbpam/databases');
  if (assetKind === 'cloud') return safeCountFromTbpam('/api/v1/tbpam/clouds');
  return 0;
}

async function ensureWithinLimit(req, { type, assetKind }) {

  const productId = getProductId(req);
  // const productId = parseInt(process.env.TBIAM_PRODUCT_ID, 10);
  if (!productId) {
    const err = new Error('Product context missing');
    err.status = 400;
    throw err;
  }

  const lic = await getActiveLicenseByProduct(productId);
  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }

  if (type === 'user' && lic.max_users != null) {
    const used = await countUsers(productId);
    if (used >= lic.max_users) {
      const e = new Error('User limit reached');
      e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      e.code = 'LICENSE_LIMIT_USER';
      e.details = { used, max: lic.max_users };
      throw e;
    }
  }

  if (type === 'asset' && lic.max_assets != null) {
    const scope = lic.asset_scope || assetKind || 'any';
    try {
      const used = await countAssets(scope);
      if (used >= lic.max_assets) {
        const e = new Error('Asset limit reached');
        e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
        e.code = 'LICENSE_LIMIT_ASSET';
        e.details = { used, max: lic.max_assets, scope };
        throw e;
      }
    } catch (err) {
      logger.warn('Asset usage count failed', { error: err.message, scope });
      if (lic.enforcement_mode === 'hard') {
        const e = new Error('Unable to verify asset limits');
        e.status = 503;
        e.code = 'LICENSE_ASSET_COUNT_UNAVAILABLE';
        throw e;
      }
      // soft mode: allow
    }
  }

  return { ok: true };
}
async function ensureWithinLimitSIEM(req, { type, assetKind }) {

  const productId = getProductIdSIEM(req);
  // const productId = parseInt(process.env.TBIAM_PRODUCT_ID, 10);
  if (!productId) {
    const err = new Error('Product context missing');
    err.status = 400;
    throw err;
  }
  const used = await countUsersSIEM(productId);
  // console.log("-----------------used--------------------",used);
  if(used === 0) {
    return { ok: true };
  }
  const lic = await getActiveLicenseByProduct(productId);
  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }


  if (type === 'user' && lic.max_users != null) {
    if (used >= lic.max_users) {
      const e = new Error('User limit reached');
      e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      e.code = 'LICENSE_LIMIT_USER';
      e.details = { used, max: lic.max_users };
      throw e;
    }
  }

  if (type === 'asset' && lic.max_assets != null) {
    const scope = lic.asset_scope || assetKind || 'any';
    try {
      const used = await countAssets(scope);
      if (used >= lic.max_assets) {
        const e = new Error('Asset limit reached');
        e.status = lic.enforcement_mode === 'soft' ? 429 : 403;
        e.code = 'LICENSE_LIMIT_ASSET';
        e.details = { used, max: lic.max_assets, scope };
        throw e;
      }
    } catch (err) {
      logger.warn('Asset usage count failed', { error: err.message, scope });
      if (lic.enforcement_mode === 'hard') {
        const e = new Error('Unable to verify asset limits');
        e.status = 503;
        e.code = 'LICENSE_ASSET_COUNT_UNAVAILABLE';
        throw e;
      }
      // soft mode: allow
    }
  }

  return { ok: true };
}

const { isFeatureEnabled } = require('./licenseProductConfig');

async function ensureFeatureEnabled(productId, featureKey) {
  const lic = await getActiveLicenseByProduct(productId);
  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }
  const meta = lic.metadata && typeof lic.metadata === 'object' ? lic.metadata : {};
  const value = meta[featureKey];
  if (!isFeatureEnabled(value)) {
    const err = new Error(`Licensed feature disabled: ${featureKey}`);
    err.status = 403;
    err.code = 'LICENSE_FEATURE_DISABLED';
    throw err;
  }
  return lic;
}

async function ensureCapacityAvailable(productId, fieldKey, incrementBy = 1) {
  const lic = await getActiveLicenseByProduct(productId);
  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }
  const meta = lic.metadata && typeof lic.metadata === 'object' ? lic.metadata : {};
  let max = null;
  if (fieldKey === 'eps_value') max = lic.eps_value;
  else if (fieldKey === 'storage_value') max = lic.storage_value;
  else max = meta[fieldKey] != null ? Number(meta[fieldKey]) : null;

  if (max == null || !Number.isFinite(max)) return lic;

  const currentKey = `current_${fieldKey.replace(/^max_/, '')}`;
  const used = Number(meta[currentKey] || 0);
  if (used + incrementBy > max) {
    const err = new Error(`License capacity exceeded for ${fieldKey}`);
    err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
    err.code = 'LICENSE_CAPACITY_EXCEEDED';
    err.details = { used, max, field: fieldKey };
    throw err;
  }
  return lic;
}

module.exports = {
  ensureWithinLimit,
  ensureWithinLimitSIEM,
  getActiveLicenseByProduct,
  ensureFeatureEnabled,
  ensureCapacityAvailable,
};


