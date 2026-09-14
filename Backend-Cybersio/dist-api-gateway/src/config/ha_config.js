require('dotenv').config();
const { Pool } = require('pg');

const pgHosts = process.env.PGHOST
  ? (process.env.PGHOST.startsWith('[')
    ? JSON.parse(process.env.PGHOST)
    : [process.env.PGHOST])
  : ['localhost'];

const parsedPoolMax = Number.parseInt(
  process.env.PGPOOL_MAX || process.env.PG_POOL_MAX || '15',
  10
);

const dbConfig = {
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE,
  port: process.env.PGPORT || 5432,
  max: Number.isFinite(parsedPoolMax) && parsedPoolMax > 0 ? parsedPoolMax : 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
};

const createPool = (host) => new Pool({ ...dbConfig, host });

const isPrimary = async (pool) => {
  try {
    const res = await pool.query('SELECT pg_is_in_recovery() AS is_recovery;');
    return !res.rows[0].is_recovery;
  } catch (err) {
    console.error(`Error checking primary status: ${err.message}`);
    return false;
  }
};

const isHealthy = async (pool) => {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (err) {
    console.error(`Error checking health for host ${pool.options.host}: ${err.message}`);
    return false;
  }
};

let primaryDBPool = null;
let secondaryDBPool = null;
let poolUpdatePromise = null;
let lastPoolRefreshAt = 0;

const POOL_REFRESH_COOLDOWN_MS = 30000;

const closePoolSafely = async (pool) => {
  if (!pool) {
    return;
  }

  try {
    await pool.end();
  } catch (err) {
    console.error(`Error closing pool for host ${pool.options?.host}: ${err.message}`);
  }
};

const updatePrimaryAndSecondary = async () => {
  if (poolUpdatePromise) {
    return poolUpdatePromise;
  }

  poolUpdatePromise = (async () => {
    const previousPrimary = primaryDBPool;
    const previousSecondary = secondaryDBPool;

    let newPrimary = null;
    let newSecondary = null;
    const orphanPools = [];

    try {
      for (const host of pgHosts) {
        const pool = createPool(host);
        const healthy = await isHealthy(pool);

        if (!healthy) {
          await closePoolSafely(pool);
          continue;
        }

        const isPrimaryDB = await isPrimary(pool);
        if (!newPrimary && isPrimaryDB) {
          newPrimary = pool;
        } else if (!newSecondary && !isPrimaryDB && pgHosts.length > 1) {
          newSecondary = pool;
        } else {
          orphanPools.push(pool);
        }
      }

      if (!newPrimary && pgHosts.length === 1) {
        const pool = createPool(pgHosts[0]);
        if (await isHealthy(pool)) {
          newPrimary = pool;
        } else {
          await closePoolSafely(pool);
        }
      }

      if (!newPrimary) {
        throw new Error(`No healthy PostgreSQL host available (${pgHosts.join(', ')})`);
      }

      primaryDBPool = newPrimary;
      secondaryDBPool = newSecondary;

      if (previousPrimary && previousPrimary !== newPrimary) {
        await closePoolSafely(previousPrimary);
      }

      if (
        previousSecondary &&
        previousSecondary !== newSecondary &&
        previousSecondary !== newPrimary
      ) {
        await closePoolSafely(previousSecondary);
      }

      for (const pool of orphanPools) {
        await closePoolSafely(pool);
      }

      lastPoolRefreshAt = Date.now();
    } catch (err) {
      for (const pool of orphanPools) {
        await closePoolSafely(pool);
      }
      throw err;
    }
  })();

  try {
    return await poolUpdatePromise;
  } finally {
    poolUpdatePromise = null;
  }
};

const shouldRefreshPoolsOnError = (error) => {
  const message = String(error?.message || '');
  const code = error?.code;

  if (code === '53300') {
    return false;
  }

  if (
    message.includes('too many clients') ||
    message.includes('remaining connection slots are reserved')
  ) {
    return false;
  }

  return (
    message.includes('connection') ||
    code === 'ECONNRESET' ||
    code === '57P01' ||
    code === '08006'
  );
};

const refreshPoolsIfAllowed = async () => {
  const now = Date.now();
  if (now - lastPoolRefreshAt < POOL_REFRESH_COOLDOWN_MS) {
    return;
  }

  await updatePrimaryAndSecondary();
};

const getPrimaryDatabase = async () => {
  if (!primaryDBPool) {
    await updatePrimaryAndSecondary();
  }

  return primaryDBPool;
};

const getSecondaryDatabase = async () => {
  if (!primaryDBPool) {
    await updatePrimaryAndSecondary();
  }

  return secondaryDBPool || primaryDBPool;
};

module.exports = {
  getPrimaryDatabase,
  getSecondaryDatabase,
  updatePrimaryAndSecondary,
  shouldRefreshPoolsOnError,
  refreshPoolsIfAllowed,
};
