function normalizeProductKey(raw) {
  if (raw == null) return null;
  if (typeof raw === 'object') return null;
  const value = String(raw).trim().toLowerCase();
  if (!value || value === '[object object]') return null;
  return value.replace(/[\s_-]+/g, '');
}

export function isAiSocProductName(productName) {
  return normalizeProductKey(productName) === 'aisoc';
}

/** Platform shell products bundled with roles; not counted as separate modules. */
const PLATFORM_PRODUCT_KEYS = new Set(['cybersio']);

export function readStoredUserProfile() {
  try {
    const raw = localStorage.getItem('user_profile');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Product keys from login profile (role assignments + top-level products). */
export function collectProfileProductKeys(userProfile) {
  const keys = new Set();
  if (!userProfile) return keys;

  (userProfile.role_assignments ?? []).forEach((assignment) => {
    if (assignment?.status && assignment.status !== 'active') return;
    (assignment?.role?.product ?? []).forEach((prod) => {
      const key = normalizeProductKey(prod?.value ?? prod?.label);
      if (key) keys.add(key);
    });
  });

  (userProfile.products ?? []).forEach((product) => {
    const raw = typeof product === 'string' ? product : product?.value ?? product?.label;
    const key = normalizeProductKey(raw);
    if (key) keys.add(key);
  });

  return keys;
}

/** Module product keys excluding platform shell entries (e.g. cybersio). */
export function collectModuleProductKeys(userProfile) {
  const keys = collectProfileProductKeys(userProfile);
  return new Set([...keys].filter((key) => !PLATFORM_PRODUCT_KEYS.has(key)));
}

/** True when login profile includes the AI SOC product in role assignments or products. */
export function userProfileHasAiSoc(userProfile) {
  return collectProfileProductKeys(userProfile).has('aisoc');
}

/** True when AI SOC is the only module product (cybersio platform entry is ignored). */
export function userProfileHasOnlyAiSoc(userProfile) {
  const keys = collectModuleProductKeys(userProfile);
  return keys.size === 1 && keys.has('aisoc');
}

export function getCyberSioLandingPath(aiSocOnlyMode) {
  return aiSocOnlyMode ? '/cybersio/ai-soc' : '/cybersio';
}

export function getCyberSioLandingPathFromProfile(userProfile) {
  return getCyberSioLandingPath(userProfileHasOnlyAiSoc(userProfile));
}
