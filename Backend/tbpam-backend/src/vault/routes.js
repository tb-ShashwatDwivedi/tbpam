import express from 'express';
import { VaultBrokerError } from './errors.js';
import { generatePassword } from './password.js';
import { createEscrow, recoverEscrow } from './escrow.js';
import { rotateLinuxPassword } from './linuxRotate.js';

const isSafeHost = (value) => (
  typeof value === 'string'
  && value.trim().length > 0
  && !/[\\/]/.test(value)
  && !value.includes('..')
);

const requireApiKey = (config) => (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== config.brokerApiKey) {
    return res.status(401).json({ detail: 'Invalid API Key' });
  }
  return next();
};

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const secretPath = (config, ip) => `secret/data/${config.linuxMount}/${ip}`;

export const createVaultBrokerRouter = ({
  config,
  vaultClient,
  escrow = { createEscrow, recoverEscrow },
  rotatePassword = rotateLinuxPassword,
  passwordGenerator = generatePassword,
}) => {
  const router = express.Router();

  router.use(requireApiKey(config));

  router.post('/linux-creds', asyncHandler(async (req, res) => {
    const ip = req.query.ip;
    if (!isSafeHost(ip)) {
      return res.status(400).json({ detail: 'Valid ip query parameter is required' });
    }

    const token = await vaultClient.getToken();
    const creds = await vaultClient.vaultRead(secretPath(config, ip), token);
    return res.status(200).json(creds);
  }));

  router.post('/linux-rotate', asyncHandler(async (req, res) => {
    const ip = req.query.ip;
    if (!isSafeHost(ip)) {
      return res.status(400).json({ detail: 'Valid ip query parameter is required' });
    }

    const token = await vaultClient.getToken();
    const creds = await vaultClient.vaultRead(secretPath(config, ip), token);
    const user = creds?.username;
    if (!user) {
      throw new VaultBrokerError(500, 'Vault read failed');
    }

    const newPassword = passwordGenerator();
    await rotatePassword(config, ip, user, newPassword);
    await vaultClient.vaultWrite(secretPath(config, ip), token, {
      username: user,
      password: newPassword,
    });
    await escrow.createEscrow(config, ip, user, newPassword);

    return res.status(200).json({
      status: 'rotated',
      new_password: newPassword,
    });
  }));

  router.post('/break-glass', asyncHandler(async (req, res) => {
    const ip = req.query.ip;
    if (!isSafeHost(ip)) {
      return res.status(400).json({ detail: 'Valid ip query parameter is required' });
    }

    const data = await escrow.recoverEscrow(config, ip);
    return res.status(200).json(data);
  }));

  return router;
};

export const vaultBrokerErrorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status = error instanceof VaultBrokerError ? error.status : 500;
  return res.status(status).json({
    detail: error.message || 'Vault broker error',
  });
};

export default createVaultBrokerRouter;
