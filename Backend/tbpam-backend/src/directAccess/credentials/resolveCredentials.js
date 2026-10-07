import { query } from '../../config/db.js';
import { getLinuxCreds } from '../../vault/vaultBroker.js';

const vaultEnabled = () => {
  const v = process.env.VAULT_ENABLED;
  return v && String(v).toLowerCase() !== 'false';
};

/**
 * Collector credentials: Linux tries Vault by target IP, then Guacamole parameters.
 * Secrets stay in memory for the connection only.
 */
export const resolveCollectorCredentials = async (target) => {
  const host = target.hostname;
  const connectionId = target.connection_id;
  if (!host) {
    throw new Error('credential_unavailable: missing hostname');
  }

  if (vaultEnabled()) {
    try {
      const creds = await getLinuxCreds(host);
      if (creds?.username && (creds?.password || creds?.privateKey)) {
        return {
          host,
          port: creds.port || target.ssh_port || 22,
          username: creds.username,
          password: creds.password || undefined,
          privateKey: creds.privateKey || undefined,
          source: 'vault',
        };
      }
    } catch (err) {
      console.warn('[DirectAccess] Vault creds failed for', host, err.message);
    }
  }

  const res = await query(
    `SELECT
       NULLIF(TRIM(up.parameter_value), '') AS username,
       NULLIF(TRIM(pp.parameter_value), '') AS password
     FROM guacamole_connection_parameter up
     LEFT JOIN guacamole_connection_parameter pp
       ON pp.connection_id = up.connection_id AND pp.parameter_name = 'password'
     WHERE up.connection_id = $1 AND up.parameter_name = 'username'
     LIMIT 1`,
    [connectionId],
  );
  const row = res.rows[0];
  if (!row?.username || !row?.password) {
    throw new Error('credential_unavailable: no guacamole username/password');
  }

  return {
    host,
    port: target.ssh_port || 22,
    username: row.username,
    password: row.password,
    source: 'guacamole',
  };
};

export default resolveCollectorCredentials;
