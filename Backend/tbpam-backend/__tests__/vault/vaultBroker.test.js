import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';

const { generatePassword } = await import('../../src/vault/password.js');
const { loadVaultBrokerConfig } = await import('../../src/vault/vaultBrokerConfig.js');
const { createVaultBrokerRouter, vaultBrokerErrorHandler } = await import('../../src/vault/routes.js');
const { VaultBrokerError } = await import('../../src/vault/errors.js');

const originalEnv = { ...process.env };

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

const buildApp = ({ config, vaultClient, escrow, rotatePassword, passwordGenerator }) => {
  const app = express();
  app.use(express.json());
  app.get('/health', (req, res) => res.status(200).json({ status: 'healthy' }));
  app.use(createVaultBrokerRouter({
    config,
    vaultClient,
    escrow,
    rotatePassword,
    passwordGenerator,
  }));
  app.use(vaultBrokerErrorHandler);
  return app;
};

describe('vault broker password', () => {
  it('generates a 32-character password from the allowed charset', () => {
    const password = generatePassword();
    expect(password).toHaveLength(32);
    expect(password).toMatch(/^[A-Za-z0-9!@#$%^&*]+$/);
  });
});

describe('loadVaultBrokerConfig', () => {
  let tmpDir;

  beforeEach(() => {
    restoreEnv();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-broker-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    restoreEnv();
  });

  it('overlays environment variables on the JSON config file', async () => {
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({
      VAULT_ADDR: 'http://file-vault:8200',
      VAULT_ROLE_ID: 'file-role',
      BROKER_API_KEY: 'file-key',
      LINUX_MOUNT: 'linux',
      VAULT_SSH_USER: 'file-user',
      VAULT_SSH_KEY: '/tmp/id_rsa',
      HSM_PIN: '1111',
      HSM_MODULE: '/tmp/lib.so',
      HSM_KEY_LABEL: 'file-label',
      ESCROW_DIR: '/tmp/escrow',
    }, null, 2));

    process.env.VAULT_BROKER_CONFIG = configPath;
    process.env.VAULT_ADDR = 'http://env-vault:8200';
    process.env.BROKER_API_KEY = 'env-key';
    process.env.VAULT_SECRET_ID = 'env-secret';
    process.env.VAULT_BROKER_PORT = '8100';

    const config = await loadVaultBrokerConfig();
    expect(config.configFileExists).toBe(true);
    expect(config.vaultAddr).toBe('http://env-vault:8200');
    expect(config.roleId).toBe('file-role');
    expect(config.brokerApiKey).toBe('env-key');
    expect(config.secretId).toBe('env-secret');
    expect(config.port).toBe(8100);
    expect(config.enabled).toBe(true);
  });

  it('disables the broker when VAULT_BROKER_ENABLED=false', async () => {
    process.env.VAULT_BROKER_ENABLED = 'false';
    process.env.VAULT_BROKER_CONFIG = path.join(tmpDir, 'missing.json');
    const config = await loadVaultBrokerConfig();
    expect(config.enabled).toBe(false);
  });
});

describe('vault broker routes', () => {
  const config = {
    brokerApiKey: 'test-key',
    linuxMount: 'linux',
  };

  it('returns healthy without an API key', async () => {
    const app = buildApp({
      config,
      vaultClient: {},
    });
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'healthy' });
  });

  it('rejects linux-creds with an invalid API key', async () => {
    const app = buildApp({
      config,
      vaultClient: {},
    });
    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '10.0.0.1' })
      .set('x-api-key', 'wrong');
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ detail: 'Invalid API Key' });
  });

  it('rejects unsafe ip values', async () => {
    const app = buildApp({
      config,
      vaultClient: {
        getToken: jest.fn(),
        vaultRead: jest.fn(),
      },
    });
    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '../etc/passwd' })
      .set('x-api-key', 'test-key');
    expect(response.status).toBe(400);
  });

  it('returns vault credentials for linux-creds', async () => {
    const vaultClient = {
      getToken: jest.fn(async () => 'token'),
      vaultRead: jest.fn(async () => ({ username: 'root', password: 'p@ss' })),
    };
    const app = buildApp({ config, vaultClient });
    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '10.0.0.12' })
      .set('x-api-key', 'test-key');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ username: 'root', password: 'p@ss' });
    expect(vaultClient.vaultRead).toHaveBeenCalledWith('secret/data/linux/10.0.0.12', 'token');
  });

  it('rotates, writes vault, and creates escrow', async () => {
    const vaultClient = {
      getToken: jest.fn(async () => 'token'),
      vaultRead: jest.fn(async () => ({ username: 'ubuntu', password: 'old' })),
      vaultWrite: jest.fn(async () => undefined),
    };
    const escrow = {
      createEscrow: jest.fn(async () => undefined),
      recoverEscrow: jest.fn(),
    };
    const rotatePassword = jest.fn(async () => undefined);
    const passwordGenerator = () => 'NewPassword123!@#$%^&*AAAAAAA';

    const app = buildApp({
      config,
      vaultClient,
      escrow,
      rotatePassword,
      passwordGenerator,
    });

    const response = await request(app)
      .post('/linux-rotate')
      .query({ ip: '10.0.0.12' })
      .set('x-api-key', 'test-key');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'rotated',
      new_password: 'NewPassword123!@#$%^&*AAAAAAA',
    });
    expect(rotatePassword).toHaveBeenCalledWith(
      config,
      '10.0.0.12',
      'ubuntu',
      'NewPassword123!@#$%^&*AAAAAAA',
    );
    expect(vaultClient.vaultWrite).toHaveBeenCalledWith(
      'secret/data/linux/10.0.0.12',
      'token',
      { username: 'ubuntu', password: 'NewPassword123!@#$%^&*AAAAAAA' },
    );
    expect(escrow.createEscrow).toHaveBeenCalled();
  });

  it('maps VaultBrokerError to the FastAPI-style detail body', async () => {
    const vaultClient = {
      getToken: jest.fn(async () => {
        throw new VaultBrokerError(500, 'Vault auth failed');
      }),
    };
    const app = buildApp({ config, vaultClient });
    const response = await request(app)
      .post('/linux-creds')
      .query({ ip: '10.0.0.12' })
      .set('x-api-key', 'test-key');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ detail: 'Vault auth failed' });
  });

  it('recovers escrowed credentials for break-glass', async () => {
    const escrow = {
      createEscrow: jest.fn(),
      recoverEscrow: jest.fn(async () => ({
        ip: '10.0.0.12',
        username: 'ubuntu',
        password: 'recovered',
      })),
    };
    const app = buildApp({
      config,
      vaultClient: {},
      escrow,
    });
    const response = await request(app)
      .post('/break-glass')
      .query({ ip: '10.0.0.12' })
      .set('x-api-key', 'test-key');

    expect(response.status).toBe(200);
    expect(response.body.password).toBe('recovered');
  });
});
