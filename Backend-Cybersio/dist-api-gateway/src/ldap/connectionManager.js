const { Client } = require('ldapts');
const {
  getLdapConfig,
  assertLdapConfigured,
  assertLdapAuthConfigured
} = require('./config');
const logger = require('../utils/logger');

/** Map common AD AcceptSecurityContext subcodes (hex in LDAP message). */
const AD_BIND_SUBCODE_HINTS = {
  '525': 'User not found in Active Directory.',
  '52e': 'Invalid username or password.',
  '530': 'Not permitted to log on at this time.',
  '531': 'Not permitted to log on to this workstation.',
  '532': 'Password expired.',
  '533': 'Account disabled.',
  '701': 'Account expired.',
  '773': 'User must reset password before logging in.',
  '775': 'Account locked out (too many failed logon attempts). Unlock in AD or wait for lockout to expire.'
};

const extractAdSubcode = (message) => {
  const match = String(message || '').match(/\bdata\s+([0-9a-fA-F]{3,4})\b/i);
  return match ? match[1].toLowerCase() : null;
};

const describeAdBindFailure = (message, { serviceAccount = false } = {}) => {
  const subcode = extractAdSubcode(message);
  const hint = subcode ? AD_BIND_SUBCODE_HINTS[subcode] : null;

  if (hint) {
    return serviceAccount
      ? `LDAP service account bind failed (AD ${subcode}): ${hint}`
      : hint;
  }

  return serviceAccount
    ? 'LDAP service account authentication failed. Verify bind UPN/DN and password for this provider.'
    : 'Invalid username or password';
};

const isBindFailureError = (error) => {
  const msg = String(error?.message || '');
  return (
    error?.name === 'InvalidCredentialsError' ||
    msg.includes('InvalidCredentials') ||
    msg.includes('AcceptSecurityContext') ||
    /\bdata\s+[0-9a-fA-F]{3,4}\b/i.test(msg)
  );
};

const wrapServiceBindError = (error, config) => {
  if (!isBindFailureError(error)) {
    return error;
  }
  const subcode = extractAdSubcode(error.message);
  logger.error('LDAP service account bind failed', {
    ldapProviderId: config?.id,
    bindIdentity: config?.bindIdentity,
    adSubcode: subcode,
    code: 'LDAP_SERVICE_BIND_FAILED'
  });
  const err = new Error(describeAdBindFailure(error.message, { serviceAccount: true }));
  err.status = 503;
  err.code = 'LDAP_SERVICE_BIND_FAILED';
  err.adSubcode = subcode;
  err.isOperational = true;
  err.cause = error;
  return err;
};

const wrapUserBindError = (error) => {
  if (!isBindFailureError(error)) {
    return error;
  }
  const subcode = extractAdSubcode(error.message);
  const err = new Error(describeAdBindFailure(error.message));
  err.status = subcode === '775' || subcode === '533' || subcode === '532' ? 403 : 401;
  err.code = 'LDAP_INVALID_CREDENTIALS';
  err.adSubcode = subcode;
  err.isOperational = true;
  err.cause = error;
  return err;
};

const normalizeEntry = (entry) => {
  const result = { dn: entry.dn };
  for (const [key, value] of Object.entries(entry)) {
    if (key === 'dn' || key === 'controls') continue;
    const attr = key.toLowerCase();
    if (Array.isArray(value)) {
      result[attr] = value.length === 1 ? value[0] : value;
    } else {
      result[attr] = value;
    }
  }
  return result;
};

const createLdapClient = (config) => {
  const clientOptions = {
    url: config.url,
    timeout: config.timeoutMs,
    connectTimeout: config.timeoutMs,
    strictDN: true
  };

  if (String(config.url).toLowerCase().startsWith('ldaps://')) {
    clientOptions.tlsOptions = {
      rejectUnauthorized: config.tlsRejectUnauthorized
    };
  }

  return new Client(clientOptions);
};

/**
 * Run LDAP operations with service-account bind and automatic connect/unbind.
 */
const withLdapClient = async (operation, providerId) => {
  const config = assertLdapConfigured(providerId);
  const client = createLdapClient(config);

  try {
    try {
      await client.bind(config.bindIdentity, config.bindPassword);
    } catch (bindError) {
      throw wrapServiceBindError(bindError, config);
    }
    return await operation(client, config);
  } finally {
    try {
      await client.unbind();
    } catch (unbindError) {
      logger.debug('LDAP client unbind skipped', { error: unbindError.message });
    }
  }
};

const bindServiceAccount = async (client, config) => {
  try {
    await client.bind(config.bindIdentity, config.bindPassword);
  } catch (bindError) {
    throw wrapServiceBindError(bindError, config);
  }
};

const withLdapUserClient = async (bindIdentity, password, operation, providerId) => {
  const config = assertLdapAuthConfigured(providerId);
  const client = createLdapClient(config);

  try {
    try {
      await client.bind(bindIdentity, password);
    } catch (bindError) {
      throw wrapUserBindError(bindError);
    }
    return await operation(client, config);
  } finally {
    try {
      await client.unbind();
    } catch (unbindError) {
      logger.debug('LDAP user client unbind skipped', { error: unbindError.message });
    }
  }
};

const bindUser = async (userDn, password, providerId) => {
  const config = assertLdapConfigured(providerId);
  const client = createLdapClient(config);

  try {
    await client.bind(userDn, password);
    return true;
  } catch (error) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    err.cause = error;
    throw err;
  } finally {
    try {
      await client.unbind();
    } catch (_) {
      /* ignore */
    }
  }
};

const searchEntries = async (client, base, filter, attributes = []) => {
  const { searchEntries: entries } = await client.search(base, {
    scope: 'sub',
    filter,
    attributes: attributes.length ? attributes : undefined,
    sizeLimit: parseInt(process.env.LDAP_SEARCH_SIZE_LIMIT, 10) || 5000
  });

  return entries.map(normalizeEntry);
};

const testLdapConnection = async (providerId) => {
  const config = assertLdapConfigured(providerId);
  const startedAt = Date.now();

  return withLdapClient(async (client) => {
    const baseProbe = await client.search(config.baseDn, {
      scope: 'base',
      filter: '(objectClass=*)',
      attributes: ['dn'],
      sizeLimit: 1
    });

    const userBaseProbe = await client.search(config.userSearchBase, {
      scope: 'base',
      filter: '(objectClass=*)',
      attributes: ['dn'],
      sizeLimit: 1
    });

    return {
      success: true,
      message: 'LDAP connection successful',
      details: {
        ldapProviderId: config.id,
        url: config.url,
        baseDn: config.baseDn,
        userSearchBase: config.userSearchBase,
        groupSearchBase: config.groupSearchBase || null,
        baseDnReachable: baseProbe.searchEntries.length >= 0,
        userSearchBaseReachable: userBaseProbe.searchEntries.length >= 0,
        latencyMs: Date.now() - startedAt
      }
    };
  }, providerId);
};

module.exports = {
  createLdapClient,
  withLdapClient,
  withLdapUserClient,
  bindServiceAccount,
  bindUser,
  searchEntries,
  testLdapConnection,
  normalizeEntry
};
