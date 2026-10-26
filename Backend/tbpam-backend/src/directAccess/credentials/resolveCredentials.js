import dns from 'dns/promises';

import { query } from '../../config/db.js';
import { getLinuxCreds } from '../../vault/vaultBroker.js';
import { directAccessConfig } from '../config/directAccessConfig.js';

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;

/**
 * The collector always reads from Vault. Deliberately NOT tied to `VAULT_ENABLED`, which gates
 * the GUI credential-sync paths (getConnectionVault, rotate, escrow) and is currently false in
 * the shipped .env / docker-compose.
 *
 * The collector cannot honour that flag: on a vault-marked asset the only usable credential is
 * the Vault secret (the DB holds a `${tbpam_username}` placeholder), so treating the feature as
 * "off" would leave every vault asset uncollectable. A static asset is unaffected — Vault is
 * tried first and falls back to the real connection parameters.
 *
 * Cost when Vault is unreachable: one failed lookup per candidate key (hostname, then its
 * resolved IPv4), each bounded by REQUEST_TIMEOUT, before the static fallback runs.
 */
const COLLECTOR_VAULT_ENABLED = true;

/**
 * Asset Settings (frontend Settings.jsx -> POST /auth-mode-switching) does not store an
 * "is_vault" column. It writes a magic placeholder into the Guacamole username parameter and
 * lets the Guacamole core expand it at connect time:
 *
 *   vault   -> '${tbpam_username}' / '${tbpam_password}'
 *   domain  -> '${GUAC_USERNAME}@<LDAP_DOMAIN>'
 *   static  -> '' (empty)
 *
 * `getAuthModeSwitching` infers the mode from exactly these values (service.js:5861).
 *
 * For the collector this matters twice over: such a value is not a credential the collector
 * can use, and it is the only durable proof of which assets were switched to Vault.
 */
const VAULT_PLACEHOLDER = /^\$\{\s*tbpam_username\s*\}/;
const DOMAIN_PLACEHOLDER = /^\$\{\s*GUAC_USERNAME\s*\}/;

export const authModeOf = (username) => {
  const value = String(username || '').trim();
  if (VAULT_PLACEHOLDER.test(value)) return 'vault';
  if (DOMAIN_PLACEHOLDER.test(value)) return 'domain';
  return 'static';
};

/** True when the DB holds a Guacamole-side placeholder instead of a usable credential. */
export const isPlaceholderUsername = (username) => authModeOf(username) !== 'static';

export const isIpv4 = (value) => IPV4.test(String(value || '').trim());

/**
 * Vault addresses the secret by asset address, so the lookup key has to match the one the app
 * writes. `getConnectionVault` reads the `hostname` connection parameter verbatim
 * (Scripts.GET_CONNECTION_IP), so `hostname` is tried first and stays authoritative.
 *
 * A DNS hostname can still miss: the secret may have been created under the asset's IPv4
 * address. Resolving it gives a second, harmless attempt — if DNS fails or the name already is
 * an IP, the list is simply the single hostname key and behaviour is unchanged.
 *
 * @param {string} host - connection `hostname` parameter
 * @param {object} [deps]
 * @param {Function} [deps.lookup] - injectable resolver, for tests
 * @returns {Promise<string[]>} candidate Vault keys, most specific first
 */
export const resolveVaultKeys = async (host, { lookup } = {}) => {
  const raw = String(host || '').trim();
  if (!raw) return [];
  // A bare IP is already the key the app uses; never waste a DNS call on it.
  if (isIpv4(raw)) return [raw];

  const keys = [raw];
  if (!directAccessConfig.vaultResolveDns) return keys;

  try {
    const resolve = lookup || ((name) => dns.lookup(name, { family: 4 }));
    const { address } = await resolve(raw);
    const ip = String(address || '').trim();
    if (isIpv4(ip) && ip !== raw) keys.push(ip);
  } catch {
    // Not resolvable (or no DNS in the container): hostname-only lookup is still correct.
  }
  return keys;
};

/**
 * Collector credentials.
 *
 * Vault first, Guacamole connection parameters second. On a Vault-backed asset the parameters
 * hold whatever password was last written back by `getConnectionVault`, so a Vault miss would
 * otherwise degrade silently into a stale static login — which still connects, and is exactly
 * the failure mode this resolver makes visible.
 *
 * Linux collectors only. Windows (WinRM) shares the target list but is not wired to this path.
 *
 * @param {object} target - row from listLinuxSshTargets
 * @param {object} [deps] - injectable collaborators, for tests
 * @returns {Promise<object>} `{host, port, username, password, privateKey, source, vaultKey}`
 */
export const resolveCollectorCredentials = async (target, deps = {}) => {
  const getCreds = deps.getLinuxCreds || getLinuxCreds;
  const host = target.hostname;
  const connectionId = target.connection_id;
  if (!host) {
    throw new Error('credential_unavailable: missing hostname');
  }

  const attempts = [];

  if (COLLECTOR_VAULT_ENABLED) {
    const keys = await resolveVaultKeys(host, deps);
    for (const key of keys) {
      try {
        const creds = await getCreds(key);
        if (creds?.username && (creds?.password || creds?.privateKey)) {
          const source = key === host ? 'vault' : 'vault_by_ip';
          console.log(
            `[DirectAccess] creds host=${host} source=${source} key=${key} user=${creds.username}`,
          );
          return {
            host,
            port: creds.port || target.ssh_port || 22,
            username: creds.username,
            password: creds.password || undefined,
            privateKey: creds.privateKey || undefined,
            source,
            vaultKey: key,
          };
        }
        attempts.push({ key, error: 'no_username_or_secret_in_secret' });
      } catch (err) {
        attempts.push({ key, error: err.message });
      }
    }

    const detail = attempts.map((a) => `${a.key}: ${a.error}`).join(' | ');
    if (attempts.length) {
      console.warn(`[DirectAccess] Vault creds failed for ${host} -> ${detail}`);
    }
    // Strict mode: an asset switched to Vault must not silently fall back to the last synced
    // static password, which would still authenticate and hide the breakage.
    if (directAccessConfig.vaultRequired) {
      throw new Error(
        `credential_unavailable: vault_required_but_unavailable (${detail || 'vault_disabled'})`,
      );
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
    throw new Error('credential_unavailable: no tbpam-core username/password');
  }

  /**
   * The asset is marked vault (or domain) in Asset Settings, so the DB value is a placeholder
   * Guacamole expands itself — not something SSH can authenticate with. Vault should have
   * answered above; since it did not, say so plainly instead of letting the collector try to
   * log in as the literal string "${tbpam_username}".
   */
  const mode = authModeOf(row.username);
  if (mode !== 'static') {
    const detail = attempts.map((a) => `${a.key}: ${a.error}`).join(' | ');
    throw new Error(
      `credential_unavailable: asset_is_${mode}_mode_but_vault_lookup_failed` +
        `${detail ? ` (${detail})` : ''}`,
    );
  }

  console.warn(
    `[DirectAccess] creds host=${host} source=guacamole vault_attempts=${attempts.length || 0}`,
  );
  return {
    host,
    port: target.ssh_port || 22,
    username: row.username,
    password: row.password,
    source: 'guacamole',
    vaultKey: null,
  };
};

export default resolveCollectorCredentials;