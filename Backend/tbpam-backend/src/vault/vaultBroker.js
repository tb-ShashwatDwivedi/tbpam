/**
 * Vault broker for the TBPAM backend (drop-in replacement for auto_vault_broker.py).
 *
 * - AppRole login using VAULT_SECRET_ID from .env (no secret.enc / openssl).
 * - Linux creds GET + UPDATE go through the Vault KV HTTP API (no local PKCS#11).
 * - Escrow uses Vault Transit encrypt/decrypt; ciphertext is stored in KV.
 * - HSM stays in Vault's container: this process talks to Vault over HTTP only.
 */

import crypto from 'crypto';
import { spawn } from 'child_process';
import net from 'net';
import express from 'express';
import { decodeEnvSecret } from '../helpers/envSecret.js';

const REQUIRED_ENV = ['VAULT_ADDR', 'VAULT_ROLE_ID', 'VAULT_SECRET_ID'];

let cachedToken = null;
let tokenExpiry = 0;

const env = (name, fallback) => {
  const value = process.env[name];
  if (value === undefined || value === '') {
    return fallback;
  }
  return value;
};

const secretEnv = (name, fallback) => {
  const value = env(name, fallback);
  if (value === undefined || value === '') {
    return value;
  }
  return decodeEnvSecret(value);
};

const requireConfig = () => {
  const missing = REQUIRED_ENV.filter((key) => !secretEnv(key) && !env(key));
  if (missing.length) {
    throw httpError(500, `Missing required env: ${missing.join(', ')}`);
  }
};

const vaultAddr = () => env('VAULT_ADDR', '').replace(/\/$/, '');

const timeoutMs = () => Number(env('REQUEST_TIMEOUT', '10')) * 1000;

export const kvMount = () => env('VAULT_KV_MOUNT', 'secret').replace(/^\/|\/$/g, '');

export const linuxMount = () => env('LINUX_MOUNT', 'linux').replace(/^\/|\/$/g, '');

const kvVersion = () => String(env('VAULT_KV_VERSION', '2'));

/**
 * Vault HTTP path for a linux secret (after /v1/).
 * Override with LINUX_SECRET_BASE_PATH, e.g. "hsm/data/linux".
 */
export const kvApiPath = (ip) => {
  const base = env('LINUX_SECRET_BASE_PATH');
  if (base) {
    return `${base.replace(/^\/|\/$/g, '')}/${ip}`;
  }
  const mount = kvMount();
  const path = `${linuxMount()}/${ip}`;
  return kvVersion() === '1' ? `${mount}/${path}` : `${mount}/data/${path}`;
};

const transitMount = () => env('VAULT_TRANSIT_MOUNT', 'transit').replace(/^\/|\/$/g, '');

const transitKey = () => env('VAULT_TRANSIT_KEY', env('HSM_KEY_LABEL', 'EscrowKey'));

export const escrowPath = (ip) => {
  const base = env('ESCROW_SECRET_BASE_PATH', `${kvMount()}/data/escrow`);
  return `${base.replace(/^\/|\/$/g, '')}/${ip}`;
};

const vaultHeaders = (token) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['X-Vault-Token'] = token;
  }
  const namespace = env('VAULT_NAMESPACE');
  if (namespace) {
    headers['X-Vault-Namespace'] = namespace;
  }
  return headers;
};

const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

export const vaultRequest = async (method, apiPath, { token, body } = {}) => {
  const url = `${vaultAddr()}/v1/${apiPath.replace(/^\//, '')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs());

  try {
    const res = await fetch(url, {
      method,
      headers: vaultHeaders(token),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await res.text();
    let json = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }

    return { status: res.status, json, text };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw httpError(502, 'Vault request timed out');
    }
    throw httpError(502, `Vault unreachable: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
};

export const resetVaultTokenCache = () => {
  cachedToken = null;
  tokenExpiry = 0;
};

export const getVaultToken = async () => {
  requireConfig();
  const now = Date.now() / 1000;
  if (cachedToken && now < tokenExpiry - 30) {
    return cachedToken;
  }

  const { status, json, text } = await vaultRequest('POST', 'auth/approle/login', {
    body: {
      role_id: secretEnv('VAULT_ROLE_ID'),
      secret_id: secretEnv('VAULT_SECRET_ID'),
    },
  });

  if (status !== 200 || !json?.auth?.client_token) {
    throw httpError(502, `Vault login failed: ${text || status}`);
  }

  cachedToken = json.auth.client_token;
  tokenExpiry = now + (json.auth.lease_duration || 1800);
  return cachedToken;
};

export const unwrapKvData = (payload) => {
  if (!payload || typeof payload !== 'object') {
    throw httpError(500, 'Invalid Vault KV response');
  }
  if (payload.data && payload.data.data && typeof payload.data.data === 'object') {
    return payload.data.data;
  }
  if (payload.data && typeof payload.data === 'object' && !payload.data.data) {
    return payload.data;
  }
  throw httpError(500, 'Malformed Vault secret data');
};

export const validateIp = (ip) => {
  if (!ip || net.isIP(ip) === 0) {
    throw httpError(400, 'Invalid IP address');
  }
};

export const generatePassword = (length = 32) => {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
};

const vaultRead = async (ip) => {
  const token = await getVaultToken();
  const { status, json, text } = await vaultRequest('GET', kvApiPath(ip), { token });

  if (status === 404) {
    throw httpError(404, 'No credentials for this IP');
  }
  if (status !== 200) {
    throw httpError(502, `Vault read failed: ${text || status}`);
  }
  return unwrapKvData(json);
};

const vaultWrite = async (ip, payload) => {
  const token = await getVaultToken();
  const body = kvVersion() === '1' ? payload : { data: payload };
  const { status, text } = await vaultRequest('POST', kvApiPath(ip), { token, body });

  if (status !== 200 && status !== 204) {
    throw httpError(502, `Vault update failed: ${text || status}`);
  }
};

const transitEncrypt = async (plaintext) => {
  const token = await getVaultToken();
  const { status, json, text } = await vaultRequest(
    'POST',
    `${transitMount()}/encrypt/${transitKey()}`,
    {
      token,
      body: { plaintext: Buffer.from(plaintext, 'utf8').toString('base64') },
    },
  );

  if (status !== 200 || !json?.data?.ciphertext) {
    throw httpError(502, `HSM/Transit encrypt failed: ${text || status}`);
  }
  return json.data.ciphertext;
};

const transitDecrypt = async (ciphertext) => {
  const token = await getVaultToken();
  const { status, json, text } = await vaultRequest(
    'POST',
    `${transitMount()}/decrypt/${transitKey()}`,
    { token, body: { ciphertext } },
  );

  if (status !== 200 || !json?.data?.plaintext) {
    throw httpError(502, `HSM/Transit decrypt failed: ${text || status}`);
  }
  return Buffer.from(json.data.plaintext, 'base64').toString('utf8');
};

const createEscrow = async (ip, username, password) => {
  const ciphertext = await transitEncrypt(JSON.stringify({ ip, username, password }));
  const token = await getVaultToken();
  const payload = { ciphertext, ip, updated_at: new Date().toISOString() };
  const body = kvVersion() === '1' ? payload : { data: payload };
  const { status, text } = await vaultRequest('POST', escrowPath(ip), { token, body });

  if (status !== 200 && status !== 204) {
    throw httpError(502, `Escrow write failed: ${text || status}`);
  }
};

const recoverEscrow = async (ip) => {
  const token = await getVaultToken();
  const { status, json, text } = await vaultRequest('GET', escrowPath(ip), { token });

  if (status === 404) {
    throw httpError(404, 'No escrow record for this IP');
  }
  if (status !== 200) {
    throw httpError(502, `Escrow read failed: ${text || status}`);
  }

  const data = unwrapKvData(json);
  if (!data.ciphertext) {
    throw httpError(500, 'Escrow record missing ciphertext');
  }
  return JSON.parse(await transitDecrypt(data.ciphertext));
};

const spawnWithStdin = (command, args, input, { timeout = 20000 } = {}) => (
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (err, result) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      if (err) {
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error('SSH rotation timed out'));
    }, timeout);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => finish(err));
    child.on('close', (code) => {
      if (code === 0) {
        finish(null, { stdout, stderr });
        return;
      }
      finish(Object.assign(new Error(`ssh exited with code ${code}`), { stderr }));
    });

    child.stdin.on('error', () => {});
    child.stdin.end(input);
  })
);

const rotateOnHost = async (ip, username, password) => {
  const sshUser = env('VAULT_SSH_USER');
  const sshKey = env('VAULT_SSH_KEY');
  if (!sshUser || !sshKey) {
    throw httpError(500, 'VAULT_SSH_USER and VAULT_SSH_KEY are required for rotation');
  }

  try {
    await spawnWithStdin(
      'ssh',
      [
        '-i', sshKey,
        '-o', 'BatchMode=yes',
        '-o', 'StrictHostKeyChecking=accept-new',
        '-o', 'ConnectTimeout=10',
        `${sshUser}@${ip}`,
        'sudo chpasswd',
      ],
      `${username}:${password}\n`,
      { timeout: 20000 },
    );
  } catch (err) {
    throw httpError(500, `Password rotation failed on Linux: ${err.stderr || err.message}`);
  }
};

export const getLinuxCreds = async (ip) => {
  validateIp(ip);
  const data = await vaultRead(ip);
  return {
    username: data.username,
    password: data.password,
    port: Number(data.port || 22),
    ttl: Number(data.ttl || 3600),
  };
};

export const rotateLinuxCreds = async (ip) => {
  validateIp(ip);
  const current = await vaultRead(ip);
  const username = current.username;
  const password = generatePassword();

  await rotateOnHost(ip, username, password);
  await vaultWrite(ip, { username, password });

  try {
    await createEscrow(ip, username, password);
  } catch (err) {
    console.error(`[vaultBroker] escrow after rotate failed for ${ip}: ${err.message}`);
  }

  return { status: 'rotated', ip, user: username };
};

export const breakGlass = async (ip) => {
  validateIp(ip);
  return recoverEscrow(ip);
};

export const createRouter = (expressLib = express) => {
  const router = expressLib.Router();
  const apiKey = secretEnv('BROKER_API_KEY') || secretEnv('X_API_KEY');

  const auth = (req, res, next) => {
    if (!apiKey) {
      return res.status(401).json({ detail: 'Unauthorized' });
    }
    if (req.header('x-api-key') !== apiKey) {
      return res.status(401).json({ detail: 'Unauthorized' });
    }
    return next();
  };

  const wrap = (fn) => (req, res) => {
    const ip = req.query.ip || req.body?.ip;
    Promise.resolve(fn(ip))
      .then((data) => res.json(data))
      .catch((err) => {
        res.status(err.statusCode || 500).json({ detail: err.message });
      });
  };

  router.post('/linux-creds', auth, wrap(getLinuxCreds));
  router.post('/linux-rotate', auth, wrap(rotateLinuxCreds));
  router.post('/break-glass', auth, wrap(breakGlass));
  router.get('/vault-broker/health', (_req, res) => {
    res.json({
      status: 'ok',
      vault: vaultAddr() || '(unset)',
      kv_mount: kvMount(),
    });
  });

  return router;
};

export default {
  getLinuxCreds,
  rotateLinuxCreds,
  breakGlass,
  getVaultToken,
  createRouter,
  resetVaultTokenCache,
  kvApiPath,
  generatePassword,
};
