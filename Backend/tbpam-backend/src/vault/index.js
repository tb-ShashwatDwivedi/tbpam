import express from 'express';
import { loadVaultBrokerConfig } from './vaultBrokerConfig.js';
import { createVaultClient } from './vaultClient.js';
import { createVaultBrokerRouter, vaultBrokerErrorHandler } from './routes.js';

let brokerServer = null;

export const createVaultBrokerApp = (config, vaultClient) => {
  const app = express();
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'healthy' });
  });

  app.use(createVaultBrokerRouter({ config, vaultClient }));
  app.use(vaultBrokerErrorHandler);
  return app;
};

export const startVaultBroker = async () => {
  if (brokerServer) {
    return { enabled: true, alreadyStarted: true };
  }

  let config;
  try {
    config = await loadVaultBrokerConfig();
  } catch (error) {
    console.error('[VaultBroker] failed to load config:', error.message);
    return { enabled: false, error: error.message };
  }

  if (!config.enabled) {
    console.log('[VaultBroker] disabled (VAULT_BROKER_ENABLED=false)');
    return { enabled: false };
  }

  const vaultClient = createVaultClient(config);
  const app = createVaultBrokerApp(config, vaultClient);

  return new Promise((resolve) => {
    brokerServer = app.listen(config.port, config.host, () => {
      console.log('[VaultBroker] listening', {
        host: config.host,
        port: config.port,
        vaultAddr: config.vaultAddr || '(unset)',
        configPath: config.configPath,
        configFileExists: config.configFileExists,
      });
      resolve({ enabled: true, host: config.host, port: config.port });
    });

    brokerServer.on('error', (error) => {
      console.error('[VaultBroker] failed to bind', {
        host: config.host,
        port: config.port,
        message: error.message,
      });
      brokerServer = null;
      resolve({ enabled: false, error: error.message });
    });
  });
};

export const stopVaultBroker = async () => {
  if (!brokerServer) {
    return;
  }

  await new Promise((resolve) => {
    brokerServer.close(() => resolve());
  });
  brokerServer = null;
};

export { loadVaultBrokerConfig } from './vaultBrokerConfig.js';
export { createVaultClient } from './vaultClient.js';
export { generatePassword } from './password.js';

export default startVaultBroker;
