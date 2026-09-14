const { query } = require('../database/db');
const logger = require('../utils/logger');

const parseJsonEnvObject = (raw, fallback = {}) => {
  if (raw == null || String(raw).trim() === '') return fallback;
  try {
    return JSON.parse(String(raw).trim());
  } catch (e) {
    logger.warn('Failed to parse JSON env value', { error: e.message });
    return fallback;
  }
};

const getEnvFallbackClientsMap = () =>
  parseJsonEnvObject(process.env.IAM_REALM_CLIENTS, {});

const getEnvFallbackDefaultRealm = () => {
  const fromList = String(process.env.IAM_REALMS || '')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean)[0];
  return fromList || process.env.IAM_REALM || 'master';
};

const getEnvFallbackRealmList = () => {
  const labels = parseJsonEnvObject(process.env.IAM_REALM_LABELS, {});
  const realmsRaw = process.env.IAM_REALMS || process.env.IAM_REALM || 'master';
  const realmNames = String(realmsRaw)
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  const realms = realmNames.map((realm) => ({
    realm,
    name: realm,
    id: realm,
    label: labels[realm] || realm
  }));

  return {
    success: true,
    realms,
    data: { realms }
  };
};

let cache = {
  loaded: false,
  lastRefreshedAt: 0,
  rows: [],
  clientsMap: {},
  labels: {},
  defaultRealm: 'master'
};

let refreshInFlight = null;

const getCacheTtlMs = () => {
  const parsed = parseInt(process.env.IAM_REALM_CACHE_TTL_MS, 10);
  if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  return 3000;
};

const isCacheStale = () => {
  const ttl = getCacheTtlMs();
  if (!cache.loaded) return true;
  if (ttl === 0) return true;
  return Date.now() - cache.lastRefreshedAt >= ttl;
};

const invalidateIamRealmCache = () => {
  cache.loaded = false;
  cache.lastRefreshedAt = 0;
};

const ensureIamRealmCacheFresh = async ({ force = false } = {}) => {
  if (!force && !isCacheStale()) {
    return cache;
  }

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = refreshIamRealmCache().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
};

const rowToClientConfig = (row) => ({
  clientId: row.client_id,
  clientSecret: row.client_secret,
  redirectUri: row.redirect_uri
});

const formatRealmRow = (row) => ({
  id: row.id,
  realm: row.realm_name,
  realmName: row.realm_name,
  label: row.label,
  clientId: row.client_id,
  clientSecret: row.client_secret,
  redirectUri: row.redirect_uri,
  isActive: row.is_active !== false,
  sortOrder: row.sort_order ?? 0,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const formatPublicRealmRow = (row) => ({
  id: row.id,
  realm: row.realm_name,
  realmName: row.realm_name,
  label: row.label,
  sortOrder: row.sort_order ?? 0,
  isActive: row.is_active !== false
});

const rebuildCacheFromRows = (rows) => {
  const activeRows = rows.filter((row) => row.is_active !== false);
  cache.rows = activeRows;
  cache.clientsMap = {};
  cache.labels = {};

  for (const row of activeRows) {
    cache.clientsMap[row.realm_name] = rowToClientConfig(row);
    cache.labels[row.realm_name] = row.label || row.realm_name;
  }

  const sorted = [...activeRows].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.realm_name.localeCompare(b.realm_name)
  );
  cache.defaultRealm = sorted[0]?.realm_name || getEnvFallbackDefaultRealm();
  cache.loaded = true;
  cache.lastRefreshedAt = Date.now();
};

const seedFromEnvIfEmpty = async () => {
  const countResult = await query('SELECT COUNT(*)::int AS count FROM iam_realm_settings');
  if (countResult.rows[0].count > 0) return 0;

  const labels = parseJsonEnvObject(process.env.IAM_REALM_LABELS, {});
  const clients = getEnvFallbackClientsMap();
  const realmsRaw = process.env.IAM_REALMS || process.env.IAM_REALM || '';
  const realmNames = String(realmsRaw)
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  if (realmNames.length === 0 && Object.keys(clients).length > 0) {
    realmNames.push(...Object.keys(clients));
  }
  if (realmNames.length === 0) {
    return 0;
  }

  let inserted = 0;
  for (let i = 0; i < realmNames.length; i += 1) {
    const realmName = realmNames[i];
    const perRealm = clients[realmName] || {};
    const clientId =
      perRealm.clientId ||
      perRealm.client_id ||
      process.env.IAM_CLIENT_ID ||
      'cybersio';
    const clientSecret =
      perRealm.clientSecret ||
      perRealm.client_secret ||
      process.env.IAM_CLIENT_SECRET ||
      null;
    const redirectUri =
      perRealm.redirectUri ||
      perRealm.redirect_uri ||
      process.env.IAM_REDIRECT_URI ||
      null;

    if (!clientSecret || !redirectUri) {
      logger.warn('Skipping IAM realm env seed — missing clientSecret or redirectUri', {
        realm: realmName
      });
      continue;
    }

    await query(
      `INSERT INTO iam_realm_settings (realm_name, label, client_id, client_secret, redirect_uri, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (realm_name) DO NOTHING`,
      [realmName, labels[realmName] || realmName, clientId, clientSecret, redirectUri, i]
    );
    inserted += 1;
  }

  if (inserted > 0) {
    logger.info('Seeded IAM realm settings from environment', { count: inserted });
  }

  return inserted;
};

const refreshIamRealmCache = async () => {
  await seedFromEnvIfEmpty();
  const result = await query(
    `SELECT *
     FROM iam_realm_settings
     WHERE is_active = true
     ORDER BY sort_order ASC, realm_name ASC`
  );
  rebuildCacheFromRows(result.rows);
  return cache;
};

const initializeIamRealmSettings = async () => {
  await refreshIamRealmCache();
  logger.info('IAM realm settings cache loaded', {
    realmCount: cache.rows.length,
    defaultRealm: cache.defaultRealm,
    source: cache.rows.length > 0 ? 'database' : 'environment-fallback'
  });
};

const getIamRealmClientsMap = () => {
  if (cache.loaded && Object.keys(cache.clientsMap).length > 0) {
    return cache.clientsMap;
  }
  return getEnvFallbackClientsMap();
};

const getDefaultIamRealm = () => {
  if (cache.loaded && cache.rows.length > 0) {
    return cache.defaultRealm;
  }
  return getEnvFallbackDefaultRealm();
};

const listKeycloakRealmsForSelection = async ({ forceRefresh = true } = {}) => {
  await ensureIamRealmCacheFresh({ force: forceRefresh });

  if (cache.loaded && cache.rows.length > 0) {
    const realms = cache.rows.map((row) => ({
      realm: row.realm_name,
      name: row.realm_name,
      id: row.realm_name,
      label: row.label || row.realm_name
    }));
    return {
      success: true,
      realms,
      data: { realms }
    };
  }
  return getEnvFallbackRealmList();
};

const normalizeCreatePayload = (body = {}) => {
  const realmName = String(body.realm || body.realmName || body.realm_name || '').trim();
  const label = String(body.label || body.name || realmName).trim();
  const clientId = String(body.clientId || body.client_id || '').trim();
  const clientSecret = String(body.clientSecret || body.client_secret || '').trim();
  const redirectUri = String(body.redirectUri || body.redirect_uri || '').trim();
  const sortOrder = Number.isFinite(Number(body.sortOrder ?? body.sort_order))
    ? Number(body.sortOrder ?? body.sort_order)
    : cache.rows.length;
  const isActive = body.isActive ?? body.is_active;
  const active = isActive === undefined ? true : Boolean(isActive);

  if (!realmName) {
    const err = new Error('realm is required');
    err.status = 400;
    throw err;
  }
  if (!label) {
    const err = new Error('label is required');
    err.status = 400;
    throw err;
  }
  if (!clientId) {
    const err = new Error('clientId is required');
    err.status = 400;
    throw err;
  }
  if (!clientSecret) {
    const err = new Error('clientSecret is required');
    err.status = 400;
    throw err;
  }
  if (!redirectUri) {
    const err = new Error('redirectUri is required');
    err.status = 400;
    throw err;
  }

  return {
    realmName,
    label,
    clientId,
    clientSecret,
    redirectUri,
    sortOrder,
    isActive: active
  };
};

const listAllRealmSettings = async ({ includeInactive = false } = {}) => {
  const sql = includeInactive
    ? `SELECT * FROM iam_realm_settings ORDER BY sort_order ASC, realm_name ASC`
    : `SELECT * FROM iam_realm_settings WHERE is_active = true ORDER BY sort_order ASC, realm_name ASC`;
  const result = await query(sql);
  return {
    success: true,
    realms: result.rows.map(formatRealmRow),
    data: { realms: result.rows.map(formatRealmRow) }
  };
};

const listPublicRealmSettings = async () => {
  await ensureIamRealmCacheFresh();

  if (cache.loaded && cache.rows.length > 0) {
    const realms = [...cache.rows]
      .sort(
        (a, b) =>
          (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
          a.realm_name.localeCompare(b.realm_name)
      )
      .map(formatPublicRealmRow);

    return {
      success: true,
      realms,
      data: { realms }
    };
  }

  const fallback = getEnvFallbackRealmList();
  const realms = fallback.realms.map((realm, index) => ({
    id: realm.realm,
    realm: realm.realm,
    realmName: realm.realm,
    label: realm.label,
    sortOrder: index,
    isActive: true
  }));

  return {
    success: true,
    realms,
    data: { realms }
  };
};

const getRealmSettingByName = async (realmName) => {
  const normalized = String(realmName || '').trim();
  if (!normalized) {
    const err = new Error('realm is required');
    err.status = 400;
    throw err;
  }

  const result = await query(
    'SELECT * FROM iam_realm_settings WHERE realm_name = $1',
    [normalized]
  );
  if (result.rows.length === 0) {
    const err = new Error('IAM realm setting not found');
    err.status = 404;
    throw err;
  }

  const realm = formatRealmRow(result.rows[0]);
  return { success: true, realm, data: { realm } };
};

const createRealmSetting = async (body) => {
  const payload = normalizeCreatePayload(body);

  const existing = await query(
    'SELECT realm_name FROM iam_realm_settings WHERE realm_name = $1',
    [payload.realmName]
  );
  if (existing.rows.length > 0) {
    const err = new Error('IAM realm already exists');
    err.status = 409;
    throw err;
  }

  const result = await query(
    `INSERT INTO iam_realm_settings
      (realm_name, label, client_id, client_secret, redirect_uri, sort_order, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      payload.realmName,
      payload.label,
      payload.clientId,
      payload.clientSecret,
      payload.redirectUri,
      payload.sortOrder,
      payload.isActive
    ]
  );

  await refreshIamRealmCache();
  const realm = formatRealmRow(result.rows[0]);
  logger.info('IAM realm setting created', { realm: payload.realmName });
  return {
    success: true,
    message: 'IAM realm created successfully',
    realm,
    data: { realm }
  };
};

const updateRealmSetting = async (realmName, body = {}) => {
  const normalized = String(realmName || '').trim();
  if (!normalized) {
    const err = new Error('realm is required');
    err.status = 400;
    throw err;
  }

  const current = await query(
    'SELECT * FROM iam_realm_settings WHERE realm_name = $1',
    [normalized]
  );
  if (current.rows.length === 0) {
    const err = new Error('IAM realm setting not found');
    err.status = 404;
    throw err;
  }

  const row = current.rows[0];
  const label = body.label !== undefined ? String(body.label).trim() : row.label;
  const clientId =
    body.clientId !== undefined || body.client_id !== undefined
      ? String(body.clientId || body.client_id).trim()
      : row.client_id;
  const clientSecret =
    body.clientSecret !== undefined || body.client_secret !== undefined
      ? String(body.clientSecret || body.client_secret).trim()
      : row.client_secret;
  const redirectUri =
    body.redirectUri !== undefined || body.redirect_uri !== undefined
      ? String(body.redirectUri || body.redirect_uri).trim()
      : row.redirect_uri;
  const sortOrder =
    body.sortOrder !== undefined || body.sort_order !== undefined
      ? Number(body.sortOrder ?? body.sort_order)
      : row.sort_order;
  const isActive =
    body.isActive !== undefined || body.is_active !== undefined
      ? Boolean(body.isActive ?? body.is_active)
      : row.is_active;

  const result = await query(
    `UPDATE iam_realm_settings
     SET label = $2,
         client_id = $3,
         client_secret = $4,
         redirect_uri = $5,
         sort_order = $6,
         is_active = $7,
         updated_at = CURRENT_TIMESTAMP
     WHERE realm_name = $1
     RETURNING *`,
    [normalized, label, clientId, clientSecret, redirectUri, sortOrder, isActive]
  );

  await refreshIamRealmCache();
  const realm = formatRealmRow(result.rows[0]);
  logger.info('IAM realm setting updated', { realm: normalized });
  return {
    success: true,
    message: 'IAM realm updated successfully',
    realm,
    data: { realm }
  };
};

const deleteRealmSetting = async (realmName) => {
  const normalized = String(realmName || '').trim();
  if (!normalized) {
    const err = new Error('realm is required');
    err.status = 400;
    throw err;
  }

  const result = await query(
    'DELETE FROM iam_realm_settings WHERE realm_name = $1 RETURNING realm_name',
    [normalized]
  );
  if (result.rows.length === 0) {
    const err = new Error('IAM realm setting not found');
    err.status = 404;
    throw err;
  }

  await refreshIamRealmCache();
  logger.info('IAM realm setting deleted', { realm: normalized });
  return {
    success: true,
    message: 'IAM realm deleted successfully',
    realm: normalized
  };
};

module.exports = {
  initializeIamRealmSettings,
  refreshIamRealmCache,
  ensureIamRealmCacheFresh,
  invalidateIamRealmCache,
  getIamRealmClientsMap,
  getDefaultIamRealm,
  listKeycloakRealmsForSelection,
  listAllRealmSettings,
  listPublicRealmSettings,
  getRealmSettingByName,
  createRealmSetting,
  updateRealmSetting,
  deleteRealmSetting
};
