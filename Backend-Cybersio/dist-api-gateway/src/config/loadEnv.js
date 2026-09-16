const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

/**
 * Load dist-api-gateway/.env regardless of process cwd (pm2, nodemon, webpack).
 */
const envPath =
  process.env.DOTENV_PATH ||
  path.resolve(__dirname, '../../.env');

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: false });
} else {
  dotenv.config();
}

module.exports = { envPath };
