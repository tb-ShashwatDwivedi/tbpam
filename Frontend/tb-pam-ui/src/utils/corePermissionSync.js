/** Only these IAM keys are pushed to Guacamole /systemPermissions. */
export const CORE_SYNC_KEYS = new Set([
  'tbpam.administer',
  'tbpam.administer.administer',
  'tbpam.assets.create',
  'tbpam.asset.create',
]);

export const ADMINISTER_KEY = 'tbpam.administer';

export const filterCoreSyncKeys = (keys = []) =>
  keys.filter((key) => typeof key === 'string' && CORE_SYNC_KEYS.has(key));

export const isTbpamCoreCatalogKey = (code) =>
  typeof code === 'string' && (code.startsWith('tbpam.tbpamcore.') || code.startsWith('tbpam.system.'));