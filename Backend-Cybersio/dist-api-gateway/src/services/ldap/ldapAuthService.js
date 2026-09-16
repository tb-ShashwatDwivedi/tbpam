const {
  assertLdapAuthConfigured,
  buildUserBindIdentity,
  getLdapConfig,
  resolveLdapProviderId
} = require('../../ldap/config');
const {
  withLdapClient,
  withLdapUserClient,
  bindUser,
  searchEntries
} = require('../../ldap/connectionManager');
const { mapLdapEntryToUser } = require('../../ldap/attributeMapper');
const { buildUserSearchFilter } = require('../../utils/ldapFilter');
const { logLdapEvent } = require('./ldapAuditService');
const {
  provisionUserFromLdap,
  findUserByUsername,
  findUserByLdapDn,
  deactivateUser
} = require('./ldapProvisioningService');

const AUTH_ATTRS = [
  'dn',
  'sAMAccountName',
  'userPrincipalName',
  'cn',
  'mail',
  'proxyAddresses',
  'memberOf',
  'department',
  'title',
  'userAccountControl'
];

const mapEntryForLogin = (entry, loginUsername, providerId) => {
  const { emailDomain } = getLdapConfig(providerId);
  return mapLdapEntryToUser(entry, { loginUsername, emailDomain });
};

const USERNAME_PATTERN = /^[a-zA-Z0-9._@+-]{1,64}$/;

const validateUsername = (username) => {
  if (!username || typeof username !== 'string') {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }
  const trimmed = username.trim();
  if (!USERNAME_PATTERN.test(trimmed)) {
    const err = new Error('Username contains invalid characters');
    err.status = 400;
    throw err;
  }
  return trimmed;
};

const validatePassword = (password) => {
  if (!password || typeof password !== 'string' || !password.length) {
    const err = new Error('Password is required');
    err.status = 400;
    throw err;
  }
  if (password.length > 256) {
    const err = new Error('Password exceeds maximum length');
    err.status = 400;
    throw err;
  }
  return password;
};

const resolveProviderForLogin = ({ ldapProviderId, username, email }) => {
  const providerId = resolveLdapProviderId({ providerId: ldapProviderId, username, email });
  if (!providerId) {
    const err = new Error(
      'ldapProviderId is required (or use username@domain matching loginDomains)'
    );
    err.status = 400;
    err.code = 'LDAP_PROVIDER_REQUIRED';
    throw err;
  }
  return providerId;
};

const findLdapUserEntry = async (username, providerId) => {
  const config = assertLdapAuthConfigured(providerId);
  const filter = buildUserSearchFilter(config.userFilter, username);

  const entries = await withLdapClient(
    async (client) => searchEntries(client, config.userSearchBase, filter, AUTH_ATTRS),
    providerId
  );

  if (!entries.length) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  if (entries.length > 1) {
    const err = new Error('Multiple directory accounts match this username');
    err.status = 409;
    throw err;
  }

  return entries[0];
};

const findLdapUserEntryDirect = async (username, password, providerId) => {
  const config = assertLdapAuthConfigured(providerId);
  const bindIdentity = buildUserBindIdentity(username, config);

  if (!bindIdentity) {
    const err = new Error('LDAP direct auth requires userDomain or netbiosDomain on the provider');
    err.status = 503;
    throw err;
  }

  const filter = buildUserSearchFilter(config.userFilter, username);

  const entries = await withLdapUserClient(
    bindIdentity,
    password,
    async (client) => searchEntries(client, config.userSearchBase, filter, AUTH_ATTRS),
    providerId
  );

  if (!entries.length) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  if (entries.length > 1) {
    const err = new Error('Multiple directory accounts match this username');
    err.status = 409;
    throw err;
  }

  return entries[0];
};

const finalizeLdapLogin = async (entry, safeUsername, providerId) => {
  const ldapUser = mapEntryForLogin(entry, safeUsername, providerId);

  if (ldapUser.disabled) {
    const existing = ldapUser.ldap_dn
      ? await findUserByLdapDn(ldapUser.ldap_dn, providerId)
      : await findUserByUsername(safeUsername, providerId);
    if (existing) {
      await deactivateUser(existing.user_id, 'ldap_account_disabled');
    }
    const err = new Error('User account is disabled in directory');
    err.status = 403;
    logLdapEvent('warn', 'LDAP login rejected: account disabled', {
      username: safeUsername,
      ldapProviderId: providerId
    });
    throw err;
  }

  const user = await provisionUserFromLdap(ldapUser, providerId);

  logLdapEvent('info', 'LDAP login successful', {
    userId: user.user_id,
    username: user.user_name,
    roles: user.roles,
    ldapProviderId: providerId,
    authMode: getLdapConfig(providerId).authMode
  });

  return user;
};

const authenticateLdapUserService = async (safeUsername, password, providerId) => {
  const entry = await findLdapUserEntry(safeUsername, providerId);
  const ldapUser = mapEntryForLogin(entry, safeUsername, providerId);

  if (!ldapUser.ldap_dn) {
    const err = new Error('LDAP user entry is missing distinguished name');
    err.status = 500;
    throw err;
  }

  try {
    await bindUser(ldapUser.ldap_dn, password, providerId);
  } catch (error) {
    logLdapEvent('warn', 'LDAP login failed: bind rejected', {
      username: safeUsername,
      ldapDn: ldapUser.ldap_dn,
      ldapProviderId: providerId
    });
    if (error.status === 401) throw error;
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  return finalizeLdapLogin(entry, safeUsername, providerId);
};

const authenticateLdapUserDirect = async (safeUsername, password, providerId) => {
  const entry = await findLdapUserEntryDirect(safeUsername, password, providerId);
  return finalizeLdapLogin(entry, safeUsername, providerId);
};

const authenticateLdapUser = async ({ username, password, ldapProviderId, email }) => {
  const safeUsername = validateUsername(username);
  validatePassword(password);

  const providerId = resolveProviderForLogin({
    ldapProviderId,
    username: safeUsername,
    email
  });

  assertLdapAuthConfigured(providerId);
  const { authMode } = getLdapConfig(providerId);

  try {
    if (authMode === 'direct') {
      return authenticateLdapUserDirect(safeUsername, password, providerId);
    }

    try {
      return await authenticateLdapUserService(safeUsername, password, providerId);
    } catch (serviceError) {
      const cfg = getLdapConfig(providerId);
      const canFallback =
        cfg.userDomain &&
        serviceError.code === 'LDAP_SERVICE_BIND_FAILED' &&
        (serviceError.adSubcode === '775' || serviceError.adSubcode === '52e');

      if (!canFallback) {
        throw serviceError;
      }

      logLdapEvent('warn', 'LDAP service bind failed; falling back to direct user bind', {
        username: safeUsername,
        ldapProviderId: providerId,
        adSubcode: serviceError.adSubcode
      });
      return authenticateLdapUserDirect(safeUsername, password, providerId);
    }
  } catch (error) {
    logLdapEvent('warn', 'LDAP login failed', {
      username: safeUsername,
      ldapProviderId: providerId,
      authMode,
      status: error.status,
      code: error.code,
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  authenticateLdapUser,
  findLdapUserEntry,
  validateUsername,
  validatePassword
};
