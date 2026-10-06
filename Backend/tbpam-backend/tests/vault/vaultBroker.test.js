import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';

const {
  generatePassword,
  kvApiPath,
  escrowPath,
  validateIp,
  createRouter,
  getLinuxCreds,
  breakGlass,
  resetVaultTokenCache,
} = await import('../../src/vault/vaultBroker.js');

const originalEnv = { ...process.env };
const originalFetch = global.fetch;

const restoreEnv = () => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) {
      delete process.env[key];
    }
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    process.env[key] = value;
  }
};

const jsonResponse = (status, body) => ({
  status,
  text: async () => JSON.stringify(body),
});

describe('vault broker helpers', () => {
  afterEach(() => {
    restoreEnv();
    resetVaultTokenCache();
  });

  it('generates a 32-character password from the allowed charset', () => {
    const password = generatePassword();
    expect(password).toHaveLength(32);
    expect(password).toMatch(/^[A-Za-z0-9!@#$%^&*()\-_]+$/);
  });

  it('builds KV v2 linux paths from mount env', () => {
    process.env.VAULT_KV_MOUNT = 'secret';
    process.env.LINUX_MOUNT = 'linux';
    delete process.env.LINUX_SECRET_BASE_PATH;
    expect(kvApiPath('10.0.0.12')).toBe('secret/data/linux/10.0.0.12');
  });

  it('honors LINUX_SECRET_BASE_PATH and escrow path', () => {
    process.env.LINUX_SECRET_BASE_PATH = 'hsm/data/linux';
    process.env.VAULT_KV_MOUNT = 'hsm';
    expect(kvApiPath('10.0.0.12')).toBe('hsm/data/linux/10.0.0.12');
    expect(escrowPath('10.0.0.12')).toBe('hsm/data/escrow/10.0.0.12');
  });

  it('rejects non-IP hosts', () => {
    expect(() => validateIp('../etc/passwd')).toThrow('Invalid IP address');
    expect(() => validateIp('web01.local')).toThrow('Invalid IP address');
    expect(() => validateIp('10.0.0.12')).not.toThrow();
  });
});

describe('vault broker HTTP API', () => {
  let app;

  beforeEach(() => {
    restoreEnv();
    resetVaultTokenCache();
    process.env.VAULT_ADDR = 'http://vault.test:8200';
    process.env.VAULT_ROLE_ID = 'role-id';
    process.env.VAULT_SECRET_ID = 'secret-id';
    process.env.BROKER_API_KEY = 'test-key';
    process.env.LINUX_MOUNT = 'linux';
    process.env.VAULT_KV_MOUNT = 'secret';
    delete process.env.LINUX_SECRET_BASE_PATH;
    app = express();
    app.use(express.json());
    app.use(createRouter());
  });

  afterEach(() => {
    global.fetch = originalFetch;
    restoreEnv();
    resetVaultTokenCache();
  });

  it('rejects linux-creds with an invalid API key', async () => {
    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '10.0.0.1' })
      .set('x-api-key', 'wrong');
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ detail: 'Unauthorized' });
  });

  it('rejects invalid IP addresses', async () => {
    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '../etc/passwd' })
      .set('x-api-key', 'test-key');
    expect(response.status).toBe(400);
    expect(response.body.detail).toBe('Invalid IP address');
  });

  it('returns vault credentials for linux-creds', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('auth/approle/login')) {
        return jsonResponse(200, {
          auth: { client_token: 'token', lease_duration: 1800 },
        });
      }
      if (String(url).includes('secret/data/linux/10.0.0.12')) {
        return jsonResponse(200, {
          data: { data: { username: 'root', password: 'p@ss', port: 22 } },
        });
      }
      return jsonResponse(404, {});
    });

    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '10.0.0.12' })
      .set('x-api-key', 'test-key');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      username: 'root',
      password: 'p@ss',
      port: 22,
      ttl: 3600,
    });
  });

  it('recovers escrow via Transit decrypt', async () => {
    const recovered = { ip: '10.0.0.12', username: 'ubuntu', password: 'recovered' };
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('auth/approle/login')) {
        return jsonResponse(200, {
          auth: { client_token: 'token', lease_duration: 1800 },
        });
      }
      if (String(url).includes('secret/data/escrow/10.0.0.12')) {
        return jsonResponse(200, {
          data: { data: { ciphertext: 'vault:v1:abc', ip: '10.0.0.12' } },
        });
      }
      if (String(url).includes('transit/decrypt/EscrowKey')) {
        return jsonResponse(200, {
          data: { plaintext: Buffer.from(JSON.stringify(recovered), 'utf8').toString('base64') },
        });
      }
      return jsonResponse(404, {});
    });

    const response = await request(app)
      .post('/break-glass')
      .query({ ip: '10.0.0.12' })
      .set('x-api-key', 'test-key');

    expect(response.status).toBe(200);
    expect(response.body.password).toBe('recovered');
  });

  it('exposes vault-broker health without an API key', async () => {
    const response = await request(app).get('/vault-broker/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.kv_mount).toBe('secret');
  });
});

describe('getLinuxCreds / breakGlass functions', () => {
  beforeEach(() => {
    restoreEnv();
    resetVaultTokenCache();
    process.env.VAULT_ADDR = 'http://vault.test:8200';
    process.env.VAULT_ROLE_ID = 'role-id';
    process.env.VAULT_SECRET_ID = 'secret-id';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    restoreEnv();
    resetVaultTokenCache();
  });

  it('maps a Vault 404 to No credentials for this IP', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('auth/approle/login')) {
        return jsonResponse(200, {
          auth: { client_token: 'token', lease_duration: 1800 },
        });
      }
      return jsonResponse(404, {});
    });

    await expect(getLinuxCreds('10.0.0.9')).rejects.toMatchObject({
      statusCode: 404,
      message: 'No credentials for this IP',
    });
  });

  it('maps missing escrow to 404', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('auth/approle/login')) {
        return jsonResponse(200, {
          auth: { client_token: 'token', lease_duration: 1800 },
        });
      }
      return jsonResponse(404, {});
    });

    await expect(breakGlass('10.0.0.9')).rejects.toMatchObject({
      statusCode: 404,
      message: 'No escrow record for this IP',
    });
  });
});
