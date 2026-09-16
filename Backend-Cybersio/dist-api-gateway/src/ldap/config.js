/**
 * LDAP configuration from environment variables only (never stored in Postgres).
 *
 * Single AD (legacy): LDAP_URL, LDAP_BIND_*, LDAP_BASE_DN, ...
 *
 * Multiple AD: LDAP_CONFIGS JSON array in .env, e.g.
 *   [{"name":"India AD","url":"ldap://...","bindDN":"reader@india.company.com",
 *     "bindPassword":"***","searchBase":"DC=india,DC=company,DC=com",
 *     "userFilter":"(sAMAccountName={{username}})"}]
 *
 * Alias: LDAP_PROVIDERS (same shape; also supports explicit "id" per entry).
 */

const logger = require('../utils/logger');

const DEFAULT_PROVIDER_ID = 'default';
let cachedProviders = null;

const parseBoolean = (value, defaultValue = false) => {
  if (value == null || String(value).trim() === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
};

const parsePositiveInt = (value, fallback) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeAuthMode = (raw) => {
  const mode = String(raw || 'service').trim().toLowerCase();
  return mode === 'direct' ? 'direct' : 'service';
};

const normalizeProviderId = (raw) => {
  const id = String(raw || '').trim().toLowerCase();
  if (!id || !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(id)) {
    return null;
  }
  return id;
};

/** "India AD" -> "india-ad" (used as ldapProviderId when id is omitted) */
const slugFromName = (name) => {
  const slug = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalizeProviderId(slug);
};

/**
 * Map LDAP_CONFIGS entry (bindDN, searchBase, bindPassword, ...) to internal provider shape.
 */
const normalizeLdapConfigEntry = (entry) => {
  const providerId = normalizeProviderId(entry?.id) || slugFromName(entry?.name);
  if (!providerId) return null;

  const bindRaw = (entry.bindDN || entry.bindDn || entry.bindUpn || entry.bind_upn || '').trim();
  const bindUpn = bindRaw.includes('@') ? bindRaw : '';
  const bindDn = bindRaw && !bindRaw.includes('@') ? bindRaw : '';
  const searchBase = (
    entry.searchBase ||
    entry.search_base ||
    entry.baseDn ||
    entry.base_dn ||
    ''
  ).trim();

  const loginDomains = [];
  if (Array.isArray(entry.loginDomains)) {
    loginDomains.push(...entry.loginDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean));
  } else if (bindUpn.includes('@')) {
    loginDomains.push(bindUpn.split('@').pop().toLowerCase());
  }

  const globalDefaults = {
    authMode: process.env.LDAP_AUTH_MODE,
    timeoutMs: process.env.LDAP_TIMEOUT,
    tlsRejectUnauthorized: process.env.LDAP_SSL_VALIDATE,
    defaultRole: process.env.LDAP_DEFAULT_ROLE,
    useGroupRoleMapping: process.env.LDAP_USE_GROUP_ROLE_MAPPING,
    roleMapping: parseRoleMappingFromEnv(),
    rolePriority: parseRolePriorityFromEnv(),
    groupFilter: process.env.LDAP_GROUP_FILTER,
    userSyncFilter: process.env.LDAP_USER_SYNC_FILTER,
    groupSyncFilter: process.env.LDAP_GROUP_SYNC_FILTER
  };

  return {
    providerId,
    source: {
      id: providerId,
      name: entry.name || providerId,
      enabled: entry.enabled !== false,
      url: entry.url,
      bindDn,
      bindUpn,
      bindPassword: entry.bindPassword || entry.bind_password,
      bindPasswordEnv: entry.bindPasswordEnv || entry.bind_password_env,
      baseDn: searchBase,
      userSearchBase: entry.userSearchBase || entry.user_search_base || searchBase,
      groupSearchBase: entry.groupSearchBase || entry.group_search_base || searchBase,
      userFilter: entry.userFilter || entry.user_filter,
      userDomain: entry.userDomain || entry.user_domain,
      netbiosDomain: entry.netbiosDomain || entry.netbios_domain,
      emailDomain: entry.emailDomain || entry.email_domain,
      loginDomains,
      ...globalDefaults,
      authMode: entry.authMode || entry.auth_mode || globalDefaults.authMode,
      userDomain: entry.userDomain || entry.user_domain || process.env.LDAP_USER_DOMAIN,
      emailDomain:
        entry.emailDomain ||
        entry.email_domain ||
        process.env.LDAP_EMAIL_DOMAIN ||
        process.env.LDAP_USER_DOMAIN,
      defaultRole: entry.defaultRole || globalDefaults.defaultRole,
      useGroupRoleMapping:
        entry.useGroupRoleMapping != null
          ? entry.useGroupRoleMapping
          : globalDefaults.useGroupRoleMapping
    }
  };
};

const parseRoleMappingValue = (raw) => {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    const mapping = JSON.parse(String(raw));
    if (mapping && typeof mapping === 'object' && !Array.isArray(mapping)) {
      return mapping;
    }
  } catch (error) {
    logger.error('Invalid LDAP role mapping JSON', { error: error.message });
  }
  return {};
};

const parseRoleMappingFromEnv = () => parseRoleMappingValue(process.env.LDAP_ROLE_MAPPING);

const parseRolePriorityValue = (raw) => {
  if (raw && String(raw).trim()) {
    return String(raw)
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
  }
  return [
    'super_admin',
    'admin',
    'Admin',
    'SOC Manager',
    'L2 Analyst',
    'L1 Analyst',
    'user'
  ];
};

const parseRolePriorityFromEnv = () => parseRolePriorityValue(process.env.LDAP_ROLE_PRIORITY);

const bindPasswordEnvKeyForId = (providerId) =>
  `LDAP_BIND_PASSWORD_${String(providerId).toUpperCase().replace(/-/g, '_')}`;

const resolveBindPassword = (providerId, source = {}) => {
  if (source.bindPasswordEnv) {
    const fromEnv = process.env[String(source.bindPasswordEnv).trim()];
    if (fromEnv) return fromEnv;
  }
  if (source.bindPassword) return String(source.bindPassword);
  const keyed = process.env[bindPasswordEnvKeyForId(providerId)];
  if (keyed) return keyed;
  if (providerId === DEFAULT_PROVIDER_ID) {
    return process.env.LDAP_BIND_PASSWORD || process.env.LDAP_PASSWORD || '';
  }
  return '';
};

const buildConfigFromSource = (providerId, source = {}, defaults = {}) => {
  const bindDn = (source.bindDn || defaults.bindDn || '').trim();
  const bindUpn = (source.bindUpn || defaults.bindUpn || '').trim();
  const authMode = normalizeAuthMode(source.authMode ?? defaults.authMode);
  const userDomain = (source.userDomain || defaults.userDomain || '').trim();
  const netbiosDomain = (source.netbiosDomain || defaults.netbiosDomain || '').trim();

  return {
    id: providerId,
    name: (source.name || defaults.name || providerId).trim(),
    enabled: source.enabled !== false && defaults.enabled !== false,
    loginDomains: Array.isArray(source.loginDomains)
      ? source.loginDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
      : [],
    authMode,
    url: (source.url || defaults.url || '').trim(),
    bindDn,
    bindUpn,
    bindIdentity: bindUpn || bindDn,
    bindPassword: resolveBindPassword(providerId, source),
    userDomain,
    netbiosDomain,
    baseDn: (source.baseDn || defaults.baseDn || '').trim(),
    userSearchBase: (source.userSearchBase || defaults.userSearchBase || '').trim(),
    groupSearchBase: (source.groupSearchBase || defaults.groupSearchBase || '').trim(),
    userFilter: source.userFilter || defaults.userFilter || '(sAMAccountName={{username}})',
    groupFilter: source.groupFilter || defaults.groupFilter || '(objectClass=group)',
    userSyncFilter:
      source.userSyncFilter ||
      defaults.userSyncFilter ||
      '(&(objectClass=user)(objectCategory=person))',
    groupSyncFilter:
      source.groupSyncFilter ||
      source.groupFilter ||
      defaults.groupSyncFilter ||
      defaults.groupFilter ||
      '(objectClass=group)',
    timeoutMs: parsePositiveInt(
      source.timeoutMs ?? source.timeout ?? defaults.timeoutMs,
      5000
    ),
    tlsRejectUnauthorized: parseBoolean(
      source.tlsRejectUnauthorized ?? source.sslValidate ?? defaults.tlsRejectUnauthorized,
      true
    ),
    defaultRole: (source.defaultRole || defaults.defaultRole || 'user').trim(),
    useGroupRoleMapping: parseBoolean(
      source.useGroupRoleMapping ?? defaults.useGroupRoleMapping,
      false
    ),
    emailDomain: (
      source.emailDomain ||
      defaults.emailDomain ||
      userDomain ||
      ''
    ).trim(),
    roleMapping: parseRoleMappingValue(source.roleMapping ?? defaults.roleMapping),
    rolePriority: parseRolePriorityValue(source.rolePriority ?? defaults.rolePriority)
  };
};

const buildLegacyDefaultProvider = () => {
  if (!process.env.LDAP_URL || !String(process.env.LDAP_URL).trim()) {
    return null;
  }

  return buildConfigFromSource(
    DEFAULT_PROVIDER_ID,
    {
      name: process.env.LDAP_PROVIDER_NAME || 'Default LDAP',
      enabled: true,
      url: process.env.LDAP_URL,
      bindDn: process.env.LDAP_BIND_DN,
      bindUpn: process.env.LDAP_BIND_UPN,
      bindPasswordEnv: 'LDAP_BIND_PASSWORD',
      userDomain: process.env.LDAP_USER_DOMAIN,
      netbiosDomain: process.env.LDAP_NETBIOS_DOMAIN,
      baseDn: process.env.LDAP_BASE_DN,
      userSearchBase: process.env.LDAP_USER_SEARCH_BASE,
      groupSearchBase: process.env.LDAP_GROUP_SEARCH_BASE,
      userFilter: process.env.LDAP_USER_FILTER,
      groupFilter: process.env.LDAP_GROUP_FILTER,
      userSyncFilter: process.env.LDAP_USER_SYNC_FILTER,
      groupSyncFilter: process.env.LDAP_GROUP_SYNC_FILTER,
      authMode: process.env.LDAP_AUTH_MODE,
      timeoutMs: process.env.LDAP_TIMEOUT,
      tlsRejectUnauthorized: process.env.LDAP_SSL_VALIDATE,
      defaultRole: process.env.LDAP_DEFAULT_ROLE,
      useGroupRoleMapping: process.env.LDAP_USE_GROUP_ROLE_MAPPING,
      emailDomain: process.env.LDAP_EMAIL_DOMAIN || process.env.LDAP_USER_DOMAIN,
      roleMapping: process.env.LDAP_ROLE_MAPPING,
      rolePriority: process.env.LDAP_ROLE_PRIORITY,
      loginDomains: process.env.LDAP_LOGIN_DOMAINS
        ? String(process.env.LDAP_LOGIN_DOMAINS)
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean)
        : [
            process.env.LDAP_EMAIL_DOMAIN,
            process.env.LDAP_USER_DOMAIN
          ].filter(Boolean)
    },
    {
      roleMapping: parseRoleMappingFromEnv(),
      rolePriority: parseRolePriorityFromEnv()
    }
  );
};

const loadLdapProviders = () => {
  if (cachedProviders) return cachedProviders;

  const raw = process.env.LDAP_CONFIGS || process.env.LDAP_PROVIDERS;
  const map = new Map();

  if (raw && String(raw).trim()) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      logger.error('Invalid LDAP_CONFIGS JSON', { error: error.message });
      cachedProviders = map;
      return map;
    }

    if (!Array.isArray(parsed)) {
      logger.error('LDAP_CONFIGS must be a JSON array');
      cachedProviders = map;
      return map;
    }

    for (const entry of parsed) {
      const normalized = normalizeLdapConfigEntry(entry);
      if (!normalized) {
        logger.warn('Skipping LDAP config with invalid id/name', {
          id: entry?.id,
          name: entry?.name
        });
        continue;
      }
      const { providerId, source } = normalized;
      if (map.has(providerId)) {
        logger.warn('Duplicate LDAP provider id skipped', { providerId });
        continue;
      }
      map.set(providerId, buildConfigFromSource(providerId, source));
    }
  } else {
    const legacy = buildLegacyDefaultProvider();
    if (legacy) {
      map.set(DEFAULT_PROVIDER_ID, legacy);
    }
  }

  cachedProviders = map;
  return map;
};

const resetLdapConfigCache = () => {
  cachedProviders = null;
};

const listEnabledLdapProviders = () =>
  [...loadLdapProviders().values()].filter((p) => p.enabled);

const getLdapProviderIds = () => listEnabledLdapProviders().map((p) => p.id);

const getLdapProvider = (providerId) => {
  const id = normalizeProviderId(providerId);
  if (!id) return null;
  const provider = loadLdapProviders().get(id);
  if (!provider || !provider.enabled) return null;
  return provider;
};

/**
 * Resolve provider from explicit id or username/email domain (loginDomains).
 */
const resolveLdapProviderId = ({ providerId, username, email } = {}) => {
  const providers = listEnabledLdapProviders();
  if (!providers.length) return null;

  const explicit = normalizeProviderId(providerId);
  if (explicit) {
    return getLdapProvider(explicit) ? explicit : null;
  }

  if (providers.length === 1) {
    return providers[0].id;
  }

  const login = String(username || '').trim().toLowerCase();
  const mail = String(email || '').trim().toLowerCase();
  const domainFromLogin = login.includes('@') ? login.split('@').pop() : null;
  const domainFromEmail = mail.includes('@') ? mail.split('@').pop() : null;
  const candidates = [domainFromLogin, domainFromEmail].filter(Boolean);

  for (const domain of candidates) {
    const match = providers.find((p) => p.loginDomains.includes(domain));
    if (match) return match.id;
  }

  return null;
};

const getLdapConfig = (providerId) => {
  const resolvedId = resolveLdapProviderId({ providerId });
  if (!resolvedId) {
    const providers = listEnabledLdapProviders();
    if (providers.length > 1) {
      const err = new Error(
        'ldapProviderId is required when multiple LDAP providers are configured'
      );
      err.status = 400;
      err.code = 'LDAP_PROVIDER_REQUIRED';
      throw err;
    }
    return providers[0] || null;
  }
  return getLdapProvider(resolvedId);
};

const listLdapProvidersPublic = () =>
  listEnabledLdapProviders().map((p) => ({
    id: p.id,
    name: p.name,
    authMode: p.authMode,
    defaultRole: p.defaultRole,
    useGroupRoleMapping: p.useGroupRoleMapping,
    hasRoleMapping: Object.keys(p.roleMapping || {}).length > 0,
    loginDomains: p.loginDomains,
    url: p.url ? p.url.replace(/\/\/[^@]+@/, '//') : ''
  }));

/** Minimal list for login-page AD/LDAP dropdown (no secrets). */
const listLdapProvidersForDropdown = () =>
  listEnabledLdapProviders().map((p) => ({
    id: p.id,
    name: p.name,
    label: p.name,
    value: p.id,
    loginDomains: p.loginDomains || []
  }));

const buildUserBindIdentity = (username, cfg) => {
  const name = String(username || '').trim();
  if (!name) return null;
  if (name.includes('@')) return name;
  if (cfg.userDomain) return `${name}@${cfg.userDomain}`;
  if (cfg.netbiosDomain) return `${cfg.netbiosDomain}\\${name}`;
  return null;
};

const isLdapServiceConfigured = (providerId) => {
  const cfg = providerId ? getLdapProvider(providerId) : null;
  if (providerId) {
    return Boolean(cfg?.url && cfg?.bindIdentity && cfg?.bindPassword);
  }
  return listEnabledLdapProviders().some(
    (p) => p.url && p.bindIdentity && p.bindPassword
  );
};

const isProviderAuthConfigured = (cfg) => {
  if (!cfg?.url || !cfg.baseDn || !cfg.userSearchBase) return false;
  if (cfg.authMode === 'direct') {
    return Boolean(cfg.userDomain || cfg.netbiosDomain);
  }
  return Boolean(cfg.url && cfg.bindIdentity && cfg.bindPassword);
};

const isLdapAuthConfigured = (providerId) => {
  if (providerId) {
    const cfg = getLdapProvider(providerId);
    return isProviderAuthConfigured(cfg);
  }
  return listEnabledLdapProviders().some(isProviderAuthConfigured);
};

const isLdapConfigured = (providerId) => isLdapAuthConfigured(providerId);

const assertLdapAuthConfigured = (providerId) => {
  const cfg = getLdapConfig(providerId);
  if (!cfg) {
    const err = new Error(
      providerId
        ? `LDAP provider "${providerId}" is not configured or not enabled`
        : 'LDAP is not configured'
    );
    err.status = providerId ? 404 : 503;
    err.code = providerId ? 'LDAP_PROVIDER_NOT_FOUND' : 'LDAP_NOT_CONFIGURED';
    throw err;
  }

  const missing = [];
  const prefix = cfg.id === DEFAULT_PROVIDER_ID ? 'LDAP' : `LDAP provider "${cfg.id}"`;
  if (!cfg.url) missing.push(`${prefix}: url`);
  if (!cfg.baseDn) missing.push(`${prefix}: baseDn`);
  if (!cfg.userSearchBase) missing.push(`${prefix}: userSearchBase`);

  if (cfg.authMode === 'direct') {
    if (!cfg.userDomain && !cfg.netbiosDomain) {
      missing.push(`${prefix}: userDomain or netbiosDomain`);
    }
  } else if (!cfg.bindIdentity) {
    missing.push(`${prefix}: bindDn or bindUpn`);
  } else if (!cfg.bindPassword) {
    missing.push(`${prefix}: bind password (bindPasswordEnv or ${bindPasswordEnvKeyForId(cfg.id)})`);
  }

  if (missing.length) {
    const err = new Error(`LDAP is not fully configured. Missing: ${missing.join(', ')}`);
    err.status = 503;
    throw err;
  }
  return cfg;
};

const assertLdapConfigured = (providerId) => {
  const cfg = assertLdapAuthConfigured(providerId);
  if (!cfg.bindIdentity || !cfg.bindPassword) {
    const err = new Error(
      `LDAP sync for provider "${cfg.id}" requires service bind credentials`
    );
    err.status = 503;
    throw err;
  }
  return cfg;
};

module.exports = {
  DEFAULT_PROVIDER_ID,
  getLdapConfig,
  getLdapProvider,
  getLdapProviderIds,
  listLdapProvidersPublic,
  listLdapProvidersForDropdown,
  resolveLdapProviderId,
  buildUserBindIdentity,
  assertLdapConfigured,
  assertLdapAuthConfigured,
  isLdapConfigured,
  isLdapAuthConfigured,
  isLdapServiceConfigured,
  resetLdapConfigCache,
  bindPasswordEnvKeyForId
};
