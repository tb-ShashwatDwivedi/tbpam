require("dotenv").config(); // Load environment variables from .env file
const { Pool } = require("pg");


// Postgres DB Configurations

// console.log("process.env.DB_HOST", process.env.DB_HOST);

const pgHosts = process.env.DB_HOST 
  ? (process.env.DB_HOST.startsWith('[') 
      ? JSON.parse(process.env.DB_HOST) 
      : [process.env.DB_HOST])
  : ['localhost']; // Ensure it's always an array with default
  console.log("pgHosts", pgHosts);

// Database connection configuration
const dbConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 5432, // Default to 5432 if not specified
  max: 1000, // Max number of connections in the pool (strict limit)
  // idleTimeoutMillis: 1500, // Close idle connections after 1.5 seconds
  // connectionTimeoutMillis: 5000, // Connection timeout

};

// Function to create a connection pool for a given host
const createPool = (host) => new Pool({ ...dbConfig, host });

// Function to check if a database is primary
const isPrimary = async (pool) => {
  let client;
  try {
    client = await pool.connect();
    const res = await client.query("SELECT pg_is_in_recovery() AS is_recovery;");
    return !res.rows[0].is_recovery;
  } catch (err) {
    console.error(`Error checking primary status: ${err.message}`);
    return false;
  } finally {
    if (client) client.release();
  }
};

// Function to check if a database pool is healthy (can connect)
const isHealthy = async (pool) => {
  let client;
  try {
    client = await pool.connect();
    await client.query("SELECT 1"); // Simple query to check connectivity
    return true;
  } catch (err) {
    console.error(`Error checking health for host ${pool.options.host}: ${err.message}`);
    return false;
  } finally {
    if (client) client.release();
  }
};

// Initialize primary and secondary DB pools
let primaryDBPool = null;
let secondaryDBPool = null;

// Function to determine and update primary and secondary databases
const updatePrimaryAndSecondary = async () => {
  let newPrimary = null;
  let newSecondary = null;

  for (const host of pgHosts) {
    const pool = createPool(host);
    const healthy = await isHealthy(pool);

    if (healthy) {
      const isPrimaryDB = await isPrimary(pool);
      if (!newPrimary && isPrimaryDB) {
        newPrimary = pool;
      } else if (!newSecondary && !isPrimaryDB) {
        newSecondary = pool;
      } else {
        await pool.end(); // Close unused pools
      }
    } else {
      console.error(`Host ${host} is unhealthy and will not be used.`);
      await pool.end();
    }
  }

  // Handle single database scenario
  if (pgHosts.length === 1) {
    newPrimary = createPool(pgHosts[0]); // Only one DB, make it primary
    newSecondary = null; // No secondary
  }
   

  primaryDBPool = newPrimary;
  secondaryDBPool = newSecondary;

  console.log(
    `Database roles updated. Primary: ${primaryDBPool?.options.host}, Secondary: ${secondaryDBPool?.options.host || "None"}`
  );
};

// Function to get the current primary database pool
const getPrimaryDatabase = async () => {
  if (!primaryDBPool) {
    console.log("Initializing primary database...");
    await updatePrimaryAndSecondary();
  }
  return primaryDBPool;
};

// Function to get the current secondary database pool
const getSecondaryDatabase = async () => {
  if (!secondaryDBPool) {
    console.log("Secondary database not available, using primary database instead");
    await updatePrimaryAndSecondary();
    return await getPrimaryDatabase();
  }
  return secondaryDBPool;
};



// Log every 5 seconds for debugging

module.exports = {
  getPrimaryDatabase,
  getSecondaryDatabase,
  updatePrimaryAndSecondary,
 
};


