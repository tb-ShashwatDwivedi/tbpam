const logger = require('../../utils/logger');
const { getStreamingClient } = require('../../database/db');
const repository = require('./iamRealmSettings.repository');

const NOTIFY_CHANNEL = 'iam_realm_settings_changed';

let cache = {
  realms: [],
  clientsMap: {},
  defaultRealm: 'master',
  version: 0,
  loadedAt: 0,
  source: 'env',
};

let refreshPromise = null;
let listenClient = null;
let listenStarted = false;

const getCacheTtlMs = () => {
  const raw = Number(process.env.IAM_REALM_CACHE_TTL_MS);
  return Number.isFinite(raw) && raw >= 0 ? raw : 5000;
};

const parseJsonEnvObject = (raw, fallback = {}) => {
  if (raw == null || String(raw).trim() === '') return fallback;
  try {
    return JSON.parse(String(raw).trim());
  } catch (e) {
    logger.warn('Failed to parse JSON env value for IAM realm settings', { error: e.message });
    return fallback;
  }
};

const buildCacheFromEnv = () => {
  const labels = parseJsonEnvObject(process.env.IAM_REALM_LABELS, {});
  const realmClients = parseJsonEnvObject(process.env.IAM_REALM_CLIENTS, {});
  const realmsRaw = process.env.IAM_REALMS || process.env.IAM_REALM || 'master';
  const realmNames = String(realmsRaw)
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  const clientsMap = {};
  const realms = realmNames.map((realm, index) => {
    const perRealm = realmClients[realm] || {};
    clientsMap[realm] = {
      clientId: perRealm.clientId || perRealm.client_id || process.env.IAM_CLIENT_ID || 'cybersio',
      clientSecret:
        perRealm.clientSecret ||
        perRealm.client_secret ||
        process.env.IAM_CLIENT_SECRET ||
        null,
      redirectUri: perRealm.redirectUri || perRealm.redirect_uri || process.env.IAM_REDIRECT_URI || null,
    };
    return {
      realm,
      name: realm,
      id: realm,
      label: labels[realm] || realm,
      sortOrder: index,
    };
  });

  return {
    realms,
    clientsMap,
    defaultRealm: realmNames[0] || process.env.IAM_REALM || 'master',
    version: Date.now(),
    loadedAt: Date.now(),
    source: 'env',
  };
};

const buildCacheFromRows = (rows) => {
  const clientsMap = {};
  const realms = rows.map((row) => {
    clientsMap[row.realm] = {
      clientId: row.clientId,
      clientSecret: row.clientSecret,
      redirectUri: row.redirectUri,
    };
    return {
      realm: row.realm,
      name: row.realm,
      id: row.id || row.realm,
      label: row.label,
      sortOrder: row.sortOrder ?? 0,
    };
  });

  return {
    realms,
    clientsMap,
    defaultRealm: realms[0]?.realm || process.env.IAM_REALM || 'master',
    version: Date.now(),
    loadedAt: Date.now(),
    source: 'database',
  };
};

const seedFromEnvIfEmpty = async () => {
  const count = await repository.countRealms();
  if (count > 0) return false;

  const labels = parseJsonEnvObject(process.env.IAM_REALM_LABELS, {});
  const realmClients = parseJsonEnvObject(process.env.IAM_REALM_CLIENTS, {});
  const realmsRaw = process.env.IAM_REALMS || process.env.IAM_REALM || '';
  const realmNames = String(realmsRaw)
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  if (realmNames.length === 0) return false;

  for (let i = 0; i < realmNames.length; i += 1) {
    const realm = realmNames[i];
    const perRealm = realmClients[realm] || {};
    const clientId =
      perRealm.clientId || perRealm.client_id || process.env.IAM_CLIENT_ID || 'cybersio';
    const clientSecret =
      perRealm.clientSecret ||
      perRealm.client_secret ||
      process.env.IAM_CLIENT_SECRET ||
      '';
    const redirectUri =
      perRealm.redirectUri ||
      perRealm.redirect_uri ||
      process.env.IAM_REDIRECT_URI ||
      '';

    if (!clientId || !clientSecret || !redirectUri) {
      logger.warn('Skipping IAM realm env seed — missing client config', { realm });
      continue;
    }

    await repository.insertRealm({
      realm,
      label: labels[realm] || realm,
      clientId,
      clientSecret,
      redirectUri,
      sortOrder: i,
    });
  }

  logger.info('Seeded IAM realm settings from environment variables', {
    realmCount: realmNames.length,
  });
  return true;
};

const refreshCacheFromDb = async ({ force = false } = {}) => {
  if (!force && refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const rows = await repository.listAllRealms({ includeInactive: false });
      if (rows.length > 0) {
        cache = buildCacheFromRows(rows);
      } else {
        cache = buildCacheFromEnv();
      }
      return cache;
    } catch (error) {
      logger.error('Failed to refresh IAM realm settings cache from database', {
        error: error.message,
      });
      cache = buildCacheFromEnv();
      return cache;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

const ensureCacheFresh = async () => {
  const ttl = getCacheTtlMs();
  if (ttl === 0 || Date.now() - cache.loadedAt >= ttl) {
    await refreshCacheFromDb();
  }
};

const invalidateAndRefresh = async () => {
  cache.loadedAt = 0;
  await refreshCacheFromDb({ force: true });
  try {
    await repository.notifyRealmSettingsChanged();
  } catch (error) {
    logger.warn('Failed to NOTIFY iam_realm_settings_changed', { error: error.message });
  }
};

const startListenForChanges = async () => {
  if (listenStarted) return;
  listenStarted = true;

  try {
    listenClient = await getStreamingClient();
    await listenClient.query(`LISTEN ${NOTIFY_CHANNEL}`);
    listenClient.on('notification', async (msg) => {
      if (msg.channel !== NOTIFY_CHANNEL) return;
      logger.info('IAM realm settings change detected via NOTIFY — refreshing cache');
      cache.loadedAt = 0;
      await refreshCacheFromDb({ force: true });
    });
    listenClient.on('error', (error) => {
      logger.error('IAM realm settings LISTEN client error', { error: error.message });
    });
    logger.info('IAM realm settings real-time listener started', { channel: NOTIFY_CHANNEL });
  } catch (error) {
    listenStarted = false;
    logger.warn('IAM realm settings LISTEN unavailable; using TTL cache only', {
      error: error.message,
    });
  }
};

const initialize = async () => {
  await repository.migrateLegacyEncryptedSecrets();
  await seedFromEnvIfEmpty();
  await refreshCacheFromDb({ force: true });
  await startListenForChanges();
};

const getIamRealmClientsMap = () => cache.clientsMap;

const getDefaultIamRealm = () => cache.defaultRealm;

const toPublicRealm = (realm) => ({
  id: realm.id,
  realm: realm.realm,
  name: realm.name,
  label: realm.label,
  sortOrder: realm.sortOrder ?? 0,
});

const listKeycloakRealmsForSelection = () => ({
  success: true,
  realms: cache.realms.map(toPublicRealm),
  data: { realms: cache.realms.map(toPublicRealm) },
  meta: {
    source: cache.source,
    version: cache.version,
    updatedAt: new Date(cache.loadedAt).toISOString(),
  },
});

const listPublicRealms = async () => {
  await ensureCacheFresh();
  const realms = cache.realms.map(toPublicRealm);
  return {
    success: true,
    realms,
    data: { realms },
    meta: getCacheMeta(),
  };
};

const getCacheMeta = () => ({
  source: cache.source,
  version: cache.version,
  updatedAt: new Date(cache.loadedAt).toISOString(),
  realmCount: cache.realms.length,
});

const toAdminResponse = (realmConfig) => ({
  id: realmConfig.id,
  realm: realmConfig.realm,
  realm_name: realmConfig.realm_name,
  label: realmConfig.label,
  clientId: realmConfig.clientId,
  client_id: realmConfig.client_id,
  clientSecret: realmConfig.clientSecret,
  client_secret: realmConfig.client_secret,
  redirectUri: realmConfig.redirectUri,
  redirect_uri: realmConfig.redirect_uri,
  isActive: realmConfig.isActive,
  is_active: realmConfig.is_active,
  sortOrder: realmConfig.sortOrder,
  sort_order: realmConfig.sort_order,
  createdAt: realmConfig.createdAt,
  created_at: realmConfig.created_at,
  updatedAt: realmConfig.updatedAt,
  updated_at: realmConfig.updated_at,
});

const listAdminRealms = async () => {
  const rows = await repository.listAllRealms({ includeInactive: true });
  return {
    success: true,
    realms: rows.map((row) => toAdminResponse(row)),
    meta: getCacheMeta(),
  };
};

const getAdminRealm = async (realmName) => {
  const row = await repository.getRealmByName(realmName, { includeInactive: true });
  if (!row) {
    const error = new Error('Realm not found');
    error.status = 404;
    throw error;
  }
  return {
    success: true,
    realm: toAdminResponse(row),
    meta: getCacheMeta(),
  };
};

const createRealm = async (payload) => {
  const realm = String(payload.realm || payload.realmName || '').trim();
  if (!realm) {
    const error = new Error('realm is required');
    error.status = 400;
    throw error;
  }

  const existing = await repository.getRealmByName(realm, { includeInactive: true });
  if (existing) {
    const error = new Error(`Realm "${realm}" already exists`);
    error.status = 409;
    throw error;
  }

  const clientId = payload.clientId || payload.client_id;
  const clientSecret = payload.clientSecret || payload.client_secret;
  const redirectUri = payload.redirectUri || payload.redirect_uri;
  if (!clientId || !clientSecret || !redirectUri) {
    const error = new Error('clientId, clientSecret, and redirectUri are required');
    error.status = 400;
    throw error;
  }

  const created = await repository.insertRealm({
    realm,
    label: payload.label || payload.displayLabel || realm,
    clientId,
    clientSecret,
    redirectUri,
    isActive: payload.isActive ?? payload.is_active ?? true,
    sortOrder: payload.sortOrder ?? payload.sort_order ?? cache.realms.length,
  });

  await invalidateAndRefresh();
  return {
    success: true,
    message: 'IAM realm created successfully',
    realm: toAdminResponse(created),
    meta: getCacheMeta(),
  };
};

const updateRealm = async (realmName, payload) => {
  const updated = await repository.updateRealm(realmName, payload);
  if (!updated) {
    const error = new Error('Realm not found');
    error.status = 404;
    throw error;
  }
  await invalidateAndRefresh();
  return {
    success: true,
    message: 'IAM realm updated successfully',
    realm: toAdminResponse(updated),
    meta: getCacheMeta(),
  };
};

const deleteRealm = async (realmName) => {
  const deleted = await repository.deleteRealm(realmName);
  if (!deleted) {
    const error = new Error('Realm not found');
    error.status = 404;
    throw error;
  }
  await invalidateAndRefresh();
  return {
    success: true,
    message: 'IAM realm deleted successfully',
    realm: deleted,
  };
};

const parseBulkPayload = (body = {}) => {
  const realmsRaw =
    body.IAM_REALMS ||
    body.realms ||
    body.iamRealms ||
    '';
  const labels =
    body.IAM_REALM_LABELS ||
    body.labels ||
    body.iamRealmLabels ||
    {};
  const clients =
    body.IAM_REALM_CLIENTS ||
    body.clients ||
    body.iamRealmClients ||
    {};

  const realmNames = String(realmsRaw)
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  return { realmNames, labels, clients };
};

const syncRealmsFromBulk = async (body) => {
  const { realmNames, labels, clients } = parseBulkPayload(body);
  if (realmNames.length === 0) {
    const error = new Error('realms (or IAM_REALMS) is required');
    error.status = 400;
    throw error;
  }

  const results = [];
  for (let i = 0; i < realmNames.length; i += 1) {
    const realm = realmNames[i];
    const perRealm = clients[realm] || {};
    const clientId = perRealm.clientId || perRealm.client_id;
    const clientSecret = perRealm.clientSecret || perRealm.client_secret;
    const redirectUri = perRealm.redirectUri || perRealm.redirect_uri;
    const label = labels[realm] || realm;

    if (!clientId || !clientSecret || !redirectUri) {
      const error = new Error(`Missing client config for realm "${realm}"`);
      error.status = 400;
      throw error;
    }

    const existing = await repository.getRealmByName(realm, { includeInactive: true });
    if (existing) {
      const updated = await repository.updateRealm(realm, {
        label,
        clientId,
        clientSecret,
        redirectUri,
        isActive: true,
        sortOrder: i,
      });
      results.push({ realm, action: 'updated', data: toAdminResponse(updated) });
    } else {
      const created = await repository.insertRealm({
        realm,
        label,
        clientId,
        clientSecret,
        redirectUri,
        sortOrder: i,
      });
      results.push({ realm, action: 'created', data: toAdminResponse(created) });
    }
  }

  await invalidateAndRefresh();
  return {
    success: true,
    message: 'Realms synced from bulk payload',
    results,
    meta: getCacheMeta(),
  };
};

module.exports = {
  initialize,
  ensureCacheFresh,
  refreshCacheFromDb,
  getIamRealmClientsMap,
  getDefaultIamRealm,
  listKeycloakRealmsForSelection,
  listPublicRealms,
  getCacheMeta,
  listAdminRealms,
  getAdminRealm,
  createRealm,
  updateRealm,
  deleteRealm,
  syncRealmsFromBulk,
};
