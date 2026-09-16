const NodeCache = require('node-cache');
const { getPrimaryDatabase, getSecondaryDatabase } = require('../config/ha_config');
const logger = require('../utils/logger');

const licenseCache = new NodeCache({ stdTTL: 30, checkperiod: 60, useClones: false });

const PLATFORM_CACHE_KEY = 'platform-license';
const PRODUCT_CACHE_PREFIX = 'product-license:';

function isWithinLicenseWindow(licenseRow) {
  const now = new Date();
  const startDate = new Date(licenseRow.start_date);
  const graceEndDate = new Date(licenseRow.grace_end_date || licenseRow.end_date);
  return now >= startDate && now <= graceEndDate;
}

function isStatusUsable(status) {
  return ['active', 'validated'].includes(status);
}

function buildLicenseError(message, status = 403, code = 'LICENSE_ENFORCEMENT_FAILED', details = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.details = details;
  return err;
}

async function fetchPlatformLicenseFromDb() {
  const pool = await getSecondaryDatabase();
  const result = await pool.query(
    `SELECT *
     FROM platform_license
     ORDER BY created_at DESC
     LIMIT 1`
  );
  return result.rows[0] || null;
}

async function fetchProductLicenseFromDb(productCode) {
  const pool = await getSecondaryDatabase();
  const result = await pool.query(
    `SELECT pl.*, p.code AS product_code, p.name AS product_name
     FROM product_licenses pl
     INNER JOIN products p ON p.product_id = pl.product_id
     WHERE p.code = $1
       AND pl.status IN ('active', 'validated')
     ORDER BY pl.updated_at DESC
     LIMIT 1`,
    [productCode]
  );
  return result.rows[0] || null;
}

async function getPlatformLicense({ refresh = false } = {}) {
  if (!refresh) {
    const cached = licenseCache.get(PLATFORM_CACHE_KEY);
    if (cached) return cached;
  }

  const license = await fetchPlatformLicenseFromDb();
  if (license) {
    licenseCache.set(PLATFORM_CACHE_KEY, license);
  }
  return license;
}

async function getProductLicenseByCode(productCode, { refresh = false } = {}) {
  const cacheKey = `${PRODUCT_CACHE_PREFIX}${productCode}`;
  if (!refresh) {
    const cached = licenseCache.get(cacheKey);
    if (cached) return cached;
  }

  const license = await fetchProductLicenseFromDb(productCode);
  if (license) {
    licenseCache.set(cacheKey, license);
  }
  return license;
}

function assertPlatformLicenseValidity(license) {
  if (!license) {
    throw buildLicenseError('Platform license is missing', 403, 'PLATFORM_LICENSE_MISSING');
  }
  if (!isStatusUsable(license.status)) {
    throw buildLicenseError('Platform license is not active', 403, 'PLATFORM_LICENSE_INACTIVE', {
      status: license.status
    });
  }
  if (!isWithinLicenseWindow(license)) {
    throw buildLicenseError('Platform license has expired', 403, 'PLATFORM_LICENSE_EXPIRED', {
      end_date: license.end_date,
      grace_end_date: license.grace_end_date
    });
  }
}

function assertProductLicenseValidity(license, productCode) {
  if (!license) {
    throw buildLicenseError(`No license found for product ${productCode}`, 403, 'PRODUCT_LICENSE_MISSING', {
      product_code: productCode
    });
  }
  if (!isStatusUsable(license.status)) {
    throw buildLicenseError(`Product ${productCode} license is not active`, 403, 'PRODUCT_LICENSE_INACTIVE', {
      product_code: productCode,
      status: license.status
    });
  }
  if (!isWithinLicenseWindow(license)) {
    throw buildLicenseError(`Product ${productCode} license has expired`, 403, 'PRODUCT_LICENSE_EXPIRED', {
      product_code: productCode,
      end_date: license.end_date,
      grace_end_date: license.grace_end_date
    });
  }
}

async function createUserWithPlatformLimit(payload) {
  const {
    username,
    email,
    passwordHash = null,
    createdBy = null,
    roles = []
  } = payload;

  const primaryPool = await getPrimaryDatabase();
  const client = await primaryPool.connect();

  try {
    await client.query('BEGIN');

    const platformLicenseResult = await client.query(
      `SELECT *
       FROM platform_license
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`
    );
    const license = platformLicenseResult.rows[0];
    assertPlatformLicenseValidity(license);

    if (license.current_users >= license.max_users) {
      throw buildLicenseError('User limit reached', 409, 'PLATFORM_USER_LIMIT_REACHED', {
        current_users: license.current_users,
        max_users: license.max_users
      });
    }

    const userInsertResult = await client.query(
      `INSERT INTO users (username, email, password_hash, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING user_id, username, email, created_at`,
      [username, email, passwordHash, createdBy]
    );
    const user = userInsertResult.rows[0];

    if (Array.isArray(roles) && roles.length > 0) {
      const roleRows = await client.query(
        `SELECT role_id, role_name
         FROM roles
         WHERE role_name = ANY($1::text[])`,
        [roles]
      );

      for (const roleRow of roleRows.rows) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT (user_id, role_id) DO NOTHING`,
          [user.user_id, roleRow.role_id]
        );
      }
    }

    await client.query(
      `UPDATE platform_license
       SET current_users = current_users + 1,
           updated_at = NOW()
       WHERE platform_license_id = $1`,
      [license.platform_license_id]
    );

    await client.query('COMMIT');

    // Refresh platform cache after commit.
    await getPlatformLicense({ refresh: true });

    return {
      user,
      license_usage: {
        current_users: license.current_users + 1,
        max_users: license.max_users
      }
    };
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to create user with platform license guard', {
      error: error.message,
      code: error.code
    });
    throw error;
  } finally {
    client.release();
  }
}

async function enforcePlatformLimitByAction(action) {
  const license = await getPlatformLicense();
  assertPlatformLicenseValidity(license);

  if (action === 'create_user' && license.current_users >= license.max_users) {
    throw buildLicenseError('User limit reached', license.enforcement_mode === 'soft' ? 429 : 403, 'PLATFORM_USER_LIMIT_REACHED', {
      current_users: license.current_users,
      max_users: license.max_users
    });
  }

  if (action === 'ingest_asset' && license.current_assets >= license.max_assets) {
    throw buildLicenseError('Asset limit reached', license.enforcement_mode === 'soft' ? 429 : 403, 'PLATFORM_ASSET_LIMIT_REACHED', {
      current_assets: license.current_assets,
      max_assets: license.max_assets
    });
  }

  return license;
}

module.exports = {
  getPlatformLicense,
  getProductLicenseByCode,
  assertPlatformLicenseValidity,
  assertProductLicenseValidity,
  createUserWithPlatformLimit,
  enforcePlatformLimitByAction
};
