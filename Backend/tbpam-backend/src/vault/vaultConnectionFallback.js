import { queryReadPrimary } from '../config/db.js';
import { writeHsmEscrowSnapshot } from './hsmEscrowFileStore.js';

export const isGuacCredentialPlaceholder = (value) =>
  /^\$\{\s*(tbpam_username|tbpam_password|GUAC_USERNAME)/i.test(String(value || '').trim());

export const isVaultInfrastructureError = (error) => {
  const msg = String(error?.message || '');
  const code = error?.statusCode ?? error?.status;
  if (code === 502 || code === 503) return true;
  return /Vault login failed|Vault unreachable|Vault request timed out|ECONNREFUSED|fetch failed|ENOTFOUND|EAI_AGAIN/i.test(
    msg,
  );
};

const syncedCredFromRow = (row) => {
  if (!row?.username || !row?.password) return null;
  if (isGuacCredentialPlaceholder(row.username) || isGuacCredentialPlaceholder(row.password)) {
    return null;
  }
  return {
    username: row.username,
    password: row.password,
    port: Number(row.port || 22),
    ttl: 3600,
  };
};

/** Last credentials written by getConnectionVault (real values, not Guacamole placeholders). */
export const getSyncedGuacamoleCredentials = async (connectionId) => {
  const res = await queryReadPrimary(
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
  return syncedCredFromRow(res.rows[0]);
};

/**
 * Guacamole vault extension calls /linux-creds?ip= at connect time — use last-synced DB creds when Vault is down.
 */
export const getSyncedGuacamoleCredentialsByIp = async (ip) => {
  const host = String(ip || '').trim();
  if (!host) return null;

  const res = await queryReadPrimary(
    `SELECT
       c.connection_id,
       NULLIF(TRIM(up.parameter_value), '') AS username,
       NULLIF(TRIM(pp.parameter_value), '') AS password,
       NULLIF(TRIM(prt.parameter_value), '') AS port
     FROM guacamole_connection_parameter hp
     INNER JOIN guacamole_connection c ON c.connection_id = hp.connection_id
     LEFT JOIN guacamole_connection_parameter up
       ON up.connection_id = c.connection_id AND up.parameter_name = 'username'
     LEFT JOIN guacamole_connection_parameter pp
       ON pp.connection_id = c.connection_id AND pp.parameter_name = 'password'
     LEFT JOIN guacamole_connection_parameter prt
       ON prt.connection_id = c.connection_id AND prt.parameter_name = 'port'
     WHERE hp.parameter_name = 'hostname' AND TRIM(hp.parameter_value) = $1
     ORDER BY c.connection_id DESC
     LIMIT 1`,
    [host],
  );
  return syncedCredFromRow(res.rows[0]);
};

/** Keep Guacamole params aligned with post-rotate password so vault-down SSH still works. */
export const syncGuacamoleCredsForHost = async (ip, username, password) => {
  const host = String(ip || '').trim();
  const user = String(username || '').trim();
  const pass = String(password || '');
  if (!host || !user || !pass) return 0;

  const res = await queryReadPrimary(
    `WITH targets AS (
       SELECT hp.connection_id
       FROM guacamole_connection_parameter hp
       WHERE hp.parameter_name = 'hostname' AND TRIM(hp.parameter_value) = $1
     )
     UPDATE guacamole_connection_parameter gcp
     SET parameter_value = CASE gcp.parameter_name WHEN 'username' THEN $2 ELSE $3 END
     WHERE gcp.connection_id IN (SELECT connection_id FROM targets)
       AND gcp.parameter_name IN ('username', 'password')`,
    [host, user, pass],
    { isWrite: true },
  );
  const hsmFileOk = await writeHsmEscrowSnapshot(host, user, pass);
  return { guacamole_rows: res.rowCount || 0, hsm_escrow_file: hsmFileOk };
};

export const logHsmGlassBreakEvent = async ({ ip, connectionId, source, detail }) => {
  const host = String(ip || '').trim();
  if (!host) return;
  const message = `Glass break: ${detail || `credentials restored for ${host} while Vault is unavailable`}`;
  const context = {
    ip: host,
    connection_id: connectionId ?? null,
    source: source || 'vault_break_glass',
    detail: detail || null,
  };
  await queryReadPrimary(
    `INSERT INTO notification_events (event_type, message, context)
     VALUES ($1, $2, $3)`,
    ['hsm_events', message, JSON.stringify(context)],
    { isWrite: true },
  ).catch((err) => {
    console.error('[vaultConnectionFallback] glass break event insert failed:', err.message);
  });
};