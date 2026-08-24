import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const DEFAULT_CONFIG_PATH = '/etc/vault-broker/config.json';
const DEFAULT_SECRET_ENC_PATH = '/etc/vault-broker/secret.enc';
const DEFAULT_SOFTHSM_CONF = '/etc/softhsm/softhsm2.conf';
const DEFAULT_BROKER_PORT = 8000;

const firstDefined = (...values) => {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value;
    }
  }
  return '';
};

const parsePort = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const readJsonFile = (filePath) => {
  if (!fs.existsSync(filePath)) {
    return { exists: false, data: {} };
  }

  try {
    return {
      exists: true,
      data: JSON.parse(fs.readFileSync(filePath, 'utf8')),
    };
  } catch (error) {
    throw new Error(`Failed to parse vault broker config at ${filePath}: ${error.message}`);
  }
};

export const decryptSecretId = async (secretEncPath, passphrase) => {
  if (!secretEncPath || !fs.existsSync(secretEncPath)) {
    return '';
  }

  try {
    const { stdout } = await execFileAsync(
      'openssl',
      [
        'enc',
        '-aes-256-cbc',
        '-d',
        '-pbkdf2',
        '-in',
        secretEncPath,
        '-pass',
        'env:VAULT_SECRET_PASSPHRASE',
      ],
      {
        env: {
          ...process.env,
          VAULT_SECRET_PASSPHRASE: passphrase || process.env.VAULT_SECRET_PASSPHRASE || '',
        },
        timeout: 10000,
        maxBuffer: 64 * 1024,
      },
    );
    return String(stdout).trim();
  } catch {
    return '';
  }
};

const resolveEnabled = (explicit) => explicit !== 'false';

export const loadVaultBrokerConfig = async () => {
  const configPath = firstDefined(process.env.VAULT_BROKER_CONFIG, DEFAULT_CONFIG_PATH)
    || DEFAULT_CONFIG_PATH;
  const file = readJsonFile(configPath);
  const fileConfig = file.data || {};

  const vaultAddr = firstDefined(process.env.VAULT_ADDR, fileConfig.VAULT_ADDR);
  const secretEncPath = firstDefined(
    process.env.VAULT_SECRET_ENC_PATH,
    DEFAULT_SECRET_ENC_PATH,
  ) || DEFAULT_SECRET_ENC_PATH;
  const secretPassphrase = firstDefined(process.env.VAULT_SECRET_PASSPHRASE);
  const secretIdFromEnv = firstDefined(process.env.VAULT_SECRET_ID);
  const secretId = secretIdFromEnv || await decryptSecretId(secretEncPath, secretPassphrase);

  return {
    enabled: resolveEnabled(process.env.VAULT_BROKER_ENABLED),
    configPath,
    configFileExists: file.exists,
    host: firstDefined(process.env.VAULT_BROKER_HOST, '0.0.0.0') || '0.0.0.0',
    port: parsePort(process.env.VAULT_BROKER_PORT, DEFAULT_BROKER_PORT),
    vaultAddr,
    roleId: firstDefined(process.env.VAULT_ROLE_ID, fileConfig.VAULT_ROLE_ID),
    brokerApiKey: firstDefined(
      process.env.BROKER_API_KEY,
      fileConfig.BROKER_API_KEY,
      process.env.X_API_KEY,
    ),
    linuxMount: firstDefined(process.env.LINUX_MOUNT, fileConfig.LINUX_MOUNT),
    sshUser: firstDefined(process.env.VAULT_SSH_USER, fileConfig.VAULT_SSH_USER),
    sshKey: firstDefined(process.env.VAULT_SSH_KEY, fileConfig.VAULT_SSH_KEY),
    hsmPin: firstDefined(process.env.HSM_PIN, fileConfig.HSM_PIN),
    hsmModule: firstDefined(process.env.HSM_MODULE, fileConfig.HSM_MODULE),
    hsmKeyLabel: firstDefined(process.env.HSM_KEY_LABEL, fileConfig.HSM_KEY_LABEL),
    escrowDir: firstDefined(process.env.ESCROW_DIR, fileConfig.ESCROW_DIR),
    secretEncPath,
    secretId,
    softhsmConf: firstDefined(process.env.SOFTHSM2_CONF, DEFAULT_SOFTHSM_CONF)
      || DEFAULT_SOFTHSM_CONF,
  };
};

export const DEFAULT_VAULT_BROKER_CONFIG_PATH = DEFAULT_CONFIG_PATH;
export const DEFAULT_VAULT_SECRET_ENC_PATH = DEFAULT_SECRET_ENC_PATH;

export default loadVaultBrokerConfig;
