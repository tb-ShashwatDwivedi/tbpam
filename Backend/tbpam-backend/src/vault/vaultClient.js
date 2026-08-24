import axios from 'axios';
import { VaultBrokerError } from './errors.js';

const VAULT_TIMEOUT_MS = 10000;
const TOKEN_EXPIRY_SKEW_MS = 30_000;

const vaultHeaders = (token) => ({
  'X-Vault-Token': token,
});

export const createVaultClient = (config) => {
  let cachedToken = null;
  let tokenExpiryMs = 0;

  const getToken = async () => {
    if (cachedToken && Date.now() < tokenExpiryMs - TOKEN_EXPIRY_SKEW_MS) {
      return cachedToken;
    }

    let response;
    try {
      response = await axios.post(
        `${config.vaultAddr}/v1/auth/approle/login`,
        {
          role_id: config.roleId,
          secret_id: config.secretId,
        },
        { timeout: VAULT_TIMEOUT_MS },
      );
    } catch {
      throw new VaultBrokerError(500, 'Vault auth failed');
    }

    if (response.status !== 200) {
      throw new VaultBrokerError(500, 'Vault auth failed');
    }

    const auth = response.data?.auth;
    if (!auth?.client_token) {
      throw new VaultBrokerError(500, 'Vault auth failed');
    }

    cachedToken = auth.client_token;
    tokenExpiryMs = Date.now() + (Number(auth.lease_duration) || 0) * 1000;
    return cachedToken;
  };

  const vaultRead = async (path, token) => {
    let response;
    try {
      response = await axios.get(`${config.vaultAddr}/v1/${path}`, {
        headers: vaultHeaders(token),
        timeout: VAULT_TIMEOUT_MS,
      });
    } catch {
      throw new VaultBrokerError(500, 'Vault read failed');
    }

    if (response.status !== 200) {
      throw new VaultBrokerError(500, 'Vault read failed');
    }

    return response.data?.data?.data;
  };

  const vaultWrite = async (path, token, payload) => {
    let response;
    try {
      response = await axios.post(
        `${config.vaultAddr}/v1/${path}`,
        { data: payload },
        {
          headers: vaultHeaders(token),
          timeout: VAULT_TIMEOUT_MS,
          validateStatus: () => true,
        },
      );
    } catch {
      throw new VaultBrokerError(500, 'Vault write failed');
    }

    if (![200, 204].includes(response.status)) {
      throw new VaultBrokerError(500, 'Vault write failed');
    }
  };

  const resetTokenCache = () => {
    cachedToken = null;
    tokenExpiryMs = 0;
  };

  return {
    getToken,
    vaultRead,
    vaultWrite,
    resetTokenCache,
  };
};

export default createVaultClient;
