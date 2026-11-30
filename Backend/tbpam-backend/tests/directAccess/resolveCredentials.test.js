/**
 * Vault credential resolution for the Linux collector.
 *
 * The asset's `hostname` connection parameter is the key the app itself writes the secret under
 * (Scripts.GET_CONNECTION_IP), so it is always tried first. A resolved IPv4 address is only a
 * second attempt. A total Vault miss must be loud, because the Guacamole fallback still holds
 * the last password `getConnectionVault` synced and would authenticate anyway.
 */
import { describe, it, expect, jest, beforeEach, afterAll } from '@jest/globals';

process.env.VAULT_ENABLED = 'true';

const queryMock = jest.fn();
jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: queryMock,
  initReady: Promise.resolve(),
}));

const getLinuxCredsMock = jest.fn();
jest.unstable_mockModule('../../src/vault/vaultBroker.js', () => ({
  getLinuxCreds: getLinuxCredsMock,
}));

const {
  resolveCollectorCredentials,
  resolveVaultKeys,
  normalizeConnectionHost,
  isIpv4,
  authModeOf,
  isPlaceholderUsername,
  resetDirectAccessVaultFailureCache,
} = await import('../../src/directAccess/credentials/resolveCredentials.js');
const { directAccessConfig } = await import(
  '../../src/directAccess/config/directAccessConfig.js'
);

const target = (overrides = {}) => ({
  connection_id: 3,
  hostname: '10.0.0.5',
  ssh_port: 22,
  ...overrides,
});

const guacamoleRow = { username: 'staticuser', password: 'staticpass' };

beforeEach(() => {
  queryMock.mockReset();
  getLinuxCredsMock.mockReset();
  resetDirectAccessVaultFailureCache();
  directAccessConfig.vaultRequired = false;
  directAccessConfig.vaultResolveDns = true;
  queryMock.mockResolvedValue({ rows: [guacamoleRow] });
});

afterAll(() => {
  jest.restoreAllMocks();
});

describe('resolveVaultKeys', () => {
  it('uses a bare IPv4 hostname as the only key and never calls DNS', async () => {
    const lookup = jest.fn();
    await expect(resolveVaultKeys('10.0.0.5', { lookup })).resolves.toEqual(['10.0.0.5']);
    expect(lookup).not.toHaveBeenCalled();
  });

  it('resolves DNS to an IPv4 vault key (broker accepts IPs only)', async () => {
    const lookup = jest.fn().mockResolvedValue({ address: '10.0.0.5' });
    await expect(resolveVaultKeys('web01.corp.local', { lookup })).resolves.toEqual(['10.0.0.5']);
  });

  it('returns no vault keys when DNS fails for a hostname', async () => {
    const lookup = jest.fn().mockRejectedValue(new Error('ENOTFOUND'));
    await expect(resolveVaultKeys('web01.corp.local', { lookup })).resolves.toEqual([]);
  });
});

describe('normalizeConnectionHost', () => {
  it('extracts host from https URLs', () => {
    expect(normalizeConnectionHost('https://192.168.0.54:9000/cybersio')).toEqual({
      host: '192.168.0.54',
      port: null,
      raw: 'https://192.168.0.54:9000/cybersio',
    });
  });

  it('strips path suffix without a scheme', () => {
    expect(normalizeConnectionHost('192.168.0.54/cybersio').host).toBe('192.168.0.54');
  });
});

describe('isIpv4', () => {
  it.each([
    ['10.0.0.5', true],
    [' 192.168.1.10 ', true],
    ['web01.corp.local', false],
    ['10.0.0.5:22', false],
    ['', false],
    [null, false],
  ])('%s -> %s', (value, expected) => {
    expect(isIpv4(value)).toBe(expected);
  });
});

describe('resolveCollectorCredentials (vault-backed Linux asset)', () => {
  it('returns Vault credentials on the hostname key without touching Guacamole', async () => {
    getLinuxCredsMock.mockResolvedValue({ username: 'vaultuser', password: 'vaultpass' });

    const creds = await resolveCollectorCredentials(target());

    expect(creds).toMatchObject({
      host: '10.0.0.5',
      username: 'vaultuser',
      password: 'vaultpass',
      source: 'vault',
      vaultKey: '10.0.0.5',
    });
    expect(getLinuxCredsMock).toHaveBeenCalledTimes(1);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('recovers a DNS-named asset by retrying the resolved IP', async () => {
    const lookup = jest.fn().mockResolvedValue({ address: '10.0.0.5' });
    getLinuxCredsMock.mockResolvedValue({ username: 'vaultuser', password: 'vaultpass' });

    const creds = await resolveCollectorCredentials(
      target({ hostname: 'web01.corp.local' }),
      { lookup },
    );

    expect(getLinuxCredsMock).toHaveBeenCalledTimes(1);
    expect(getLinuxCredsMock).toHaveBeenCalledWith('10.0.0.5');
    expect(creds).toMatchObject({ source: 'vault_by_ip', vaultKey: '10.0.0.5' });
  });

  it('falls back to the Guacamole parameters on a total Vault miss', async () => {
    getLinuxCredsMock.mockRejectedValue(new Error('no secret'));

    const creds = await resolveCollectorCredentials(target());

    expect(creds).toMatchObject({
      username: 'staticuser',
      password: 'staticpass',
      source: 'guacamole',
      vaultKey: null,
    });
    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it('refuses to fall back when DIRECT_ACCESS_VAULT_REQUIRED is set', async () => {
    directAccessConfig.vaultRequired = true;
    getLinuxCredsMock.mockRejectedValue(new Error('no secret'));

    await expect(resolveCollectorCredentials(target())).rejects.toThrow(
      /vault_required_but_unavailable.*10\.0\.0\.5: no secret/,
    );
    // The stale static password must never be used on a Vault-backed asset.
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('treats a secret with no username as a miss', async () => {
    getLinuxCredsMock.mockResolvedValue({ username: '', password: '' });

    const creds = await resolveCollectorCredentials(target());

    expect(creds.source).toBe('guacamole');
  });

  it('accepts a Vault private key without a password', async () => {
    getLinuxCredsMock.mockResolvedValue({ username: 'vaultuser', privateKey: 'KEY' });

    const creds = await resolveCollectorCredentials(target());

    expect(creds).toMatchObject({ source: 'vault', password: undefined, privateKey: 'KEY' });
  });

  it('still consults Vault when VAULT_ENABLED=false — the collector ignores that flag', async () => {
    process.env.VAULT_ENABLED = 'false';
    try {
      getLinuxCredsMock.mockResolvedValue({ username: 'vaultuser', password: 'vaultpass' });

      const creds = await resolveCollectorCredentials(target());

      expect(creds).toMatchObject({ source: 'vault', username: 'vaultuser' });
      expect(getLinuxCredsMock).toHaveBeenCalledWith('10.0.0.5');
    } finally {
      process.env.VAULT_ENABLED = 'true';
    }
  });

  it('rejects a target with no hostname before any lookup', async () => {
    await expect(resolveCollectorCredentials(target({ hostname: '' }))).rejects.toThrow(
      /missing hostname/,
    );
    expect(getLinuxCredsMock).not.toHaveBeenCalled();
    expect(queryMock).not.toHaveBeenCalled();
  });
});

/**
 * Asset Settings stores no "is_vault" column. It writes a placeholder into the Guacamole
 * username parameter, and that value is the only durable marker of the asset's mode.
 */
describe('authModeOf', () => {
  // Only the username parameter carries the marker, matching getAuthModeSwitching's
  // `parameter_value LIKE '${tbpam_username}%'` test. The password placeholder is separate.
  it.each([
    ['${tbpam_username}', 'vault'],
    ['${GUAC_USERNAME}@corp.local', 'domain'],
    ['root', 'static'],
    ['', 'static'],
    [null, 'static'],
  ])('%s -> %s', (value, expected) => {
    expect(authModeOf(value)).toBe(expected);
  });

  it('flags only placeholder usernames as unusable', () => {
    expect(isPlaceholderUsername('${tbpam_username}')).toBe(true);
    expect(isPlaceholderUsername('root')).toBe(false);
  });
});

describe('resolveCollectorCredentials (asset marked vault in Asset Settings)', () => {
  it('never falls back to the ${tbpam_username} placeholder when Vault answers', async () => {
    queryMock.mockResolvedValue({ rows: [{ username: '${tbpam_username}', password: '${tbpam_password}' }] });
    getLinuxCredsMock.mockResolvedValue({ username: 'root', password: 'root1234' });

    const creds = await resolveCollectorCredentials(target());

    expect(creds).toMatchObject({ username: 'root', password: 'root1234', source: 'vault' });
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('reports the mode instead of SSHing with the placeholder when Vault misses', async () => {
    queryMock.mockResolvedValue({ rows: [{ username: '${tbpam_username}', password: '${tbpam_password}' }] });
    getLinuxCredsMock.mockRejectedValue(new Error('no secret'));

    await expect(resolveCollectorCredentials(target())).rejects.toThrow(
      /asset_is_vault_mode_but_vault_lookup_failed.*10\.0\.0\.5: no secret/,
    );
  });

  it('reports domain mode distinctly', async () => {
    queryMock.mockResolvedValue({ rows: [{ username: '${GUAC_USERNAME}@corp.local', password: 'x' }] });
    getLinuxCredsMock.mockRejectedValue(new Error('no secret'));

    await expect(resolveCollectorCredentials(target())).rejects.toThrow(/asset_is_domain_mode/);
  });

  it('still uses real parameters for a static asset on a Vault miss', async () => {
    getLinuxCredsMock.mockRejectedValue(new Error('no secret'));

    const creds = await resolveCollectorCredentials(target());

    expect(creds).toMatchObject({ source: 'guacamole', username: 'staticuser' });
  });
});