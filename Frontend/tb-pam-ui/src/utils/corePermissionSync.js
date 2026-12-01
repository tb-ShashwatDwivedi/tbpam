/** Only these IAM keys are pushed to Guacamole /systemPermissions. */
export const CORE_SYNC_KEYS = new Set([
  'tbpam.administer',
  'tbpam.administer.administer',
  'tbpam.administer.administrator',
  'tbpam.assets.create',
  'tbpam.asset.create',
]);

export const ADMINISTER_KEY = 'tbpam.administer';

export const filterCoreSyncKeys = (keys = []) =>
  keys.filter((key) => typeof key === 'string' && CORE_SYNC_KEYS.has(key));

export const isTbpamCoreCatalogKey = (code) =>
  typeof code === 'string' && (code.startsWith('tbpam.tbpamcore.') || code.startsWith('tbpam.system.'));

export const coreKeysFromPermissionSelection = (permissionIds = [], options = []) =>
  filterCoreSyncKeys(
    permissionIds
      .map((id) => options.find((row) => String(row.value) === String(id))?.code)
      .filter(Boolean),
  );

/** IAM save already succeeded — sync runs in the background; never surface errors in the UI. */
export const scheduleCorePermissionSync = (postApiData, syncPath, payload) => {
  if (!payload || (!payload.roleId && !payload.usernames?.length && !payload.userIds?.length)) return;
  postApiData(syncPath, payload).catch((error) => {
    console.warn('[core-sync]', error?.response?.data || error?.message || error);
  });
};

export const buildRoleCoreSyncPayload = (roleId, permissionIds, permissionOptions) => {
  const keys = coreKeysFromPermissionSelection(permissionIds, permissionOptions);
  return {
    roleId,
    permissionIds,
    mapFromRole: true,
    ...(keys.length ? { keys } : {}),
  };
};