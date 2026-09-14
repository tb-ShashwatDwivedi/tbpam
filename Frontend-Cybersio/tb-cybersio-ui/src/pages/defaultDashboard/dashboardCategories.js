import TbSoarDashboard from './modules/TbSoarDashboard';
import TbSiemDashboard from './modules/TbSiemDashboard';
import TbUebaDashboard from './modules/TbUebaDashboard';
import TbIamDashboard from './modules/TbIamDashboard';
import TbPamDashboard from './modules/TbPamDashboard';
import TbNacDashboard from './modules/TbNacDashboard';
import TbVaDashboard from './modules/TbVaDashboard';
import TbPatchManagerDashboard from './modules/TbPatchManagerDashboard';

/** Aligns with shared-lib Header.jsx categoryOptions */
export const CATEGORY_LABELS = {
  Threat: 'Threat Management',
  Identity: 'Identity Management',
  Risk: 'Risk Management',
};

export const CATEGORY_ORDER = ['Threat', 'Identity', 'Risk'];

/** Dashboard module id → RBAC product key (role.role.product[].value). */
export const DASHBOARD_MODULE_PRODUCT = {
  siem: 'tbsiem',
  ueba: 'tbueba',
  soar: 'tbsoar',
  nac: 'tbnac',
  iam: 'tbiam',
  pam: 'tbpam',
  va: 'tbva',
  patchmanager: 'tbpatchmanager',
};

const PRODUCT_KEY_ALIASES = {
  tbsyslog: 'tbsiem',
  tbpatch: 'tbpatchmanager',
  tbpatchmanager: 'tbpatchmanager',
};

/** Module ids that accept multiple RBAC product keys (same dashboard). */
const DASHBOARD_MODULE_ACCEPTED_KEYS = {
  siem: ['tbsiem', 'tbsyslog'],
  patchmanager: ['tbpatchmanager', 'tbpatch'],
  va: ['tbva'],
};

function normalizeProductKey(raw) {
  if (raw == null) return null;
  if (typeof raw === 'object') return null;
  const value = String(raw).trim().toLowerCase();
  if (!value || value === '[object object]') return null;
  return PRODUCT_KEY_ALIASES[value] ?? value;
}

/**
 * Product keys from userProfile.role_assignments (same source as Header category nav).
 * @param {object|null|undefined} userProfile
 * @returns {Set<string>}
 */
export function collectUserProductKeys(userProfile) {
  const keys = new Set();

  const assignments = userProfile?.role_assignments;
  if (Array.isArray(assignments)) {
    assignments.forEach((assignment) => {
      const products = assignment?.role?.product;
      if (!Array.isArray(products)) return;
      products.forEach((prod) => {
        const key = normalizeProductKey(prod?.value ?? prod?.label);
        if (key) keys.add(key);
      });
    });
  }

  const topProducts = userProfile?.products;
  if (Array.isArray(topProducts)) {
    topProducts.forEach((p) => {
      const key = normalizeProductKey(
        typeof p === 'string' ? p : p?.value ?? p?.label,
      );
      if (key) keys.add(key);
    });
  }

  return keys;
}

export const DASHBOARD_MODULES_BY_CATEGORY = {
  Threat: [
    { id: 'siem', Component: TbSiemDashboard },
    { id: 'ueba', Component: TbUebaDashboard },
    { id: 'soar', Component: TbSoarDashboard },
  ],
  Identity: [
    { id: 'nac', Component: TbNacDashboard },
    { id: 'iam', Component: TbIamDashboard },
    { id: 'pam', Component: TbPamDashboard },
  ],
  Risk: [
    { id: 'va', Component: TbVaDashboard },
    { id: 'patchmanager', Component: TbPatchManagerDashboard },
  ],
};
  
/**
 * @param {object|null|undefined} userProfile
 * @returns {Record<string, Array<{ id: string, Component: import('react').ComponentType }>>}
 */
export function filterDashboardModulesByUserProfile(userProfile) {
  const allowed = collectUserProductKeys(userProfile);
  const filtered = {};

  CATEGORY_ORDER.forEach((category) => {
    const modules = DASHBOARD_MODULES_BY_CATEGORY[category] ?? [];
    
    const visible = modules.filter(({ id }) => {
      const productKey = DASHBOARD_MODULE_PRODUCT[id];
      if (!productKey) return false;
      const acceptedKeys = DASHBOARD_MODULE_ACCEPTED_KEYS[id] ?? [productKey];
      return acceptedKeys.some((key) => allowed.has(key));
    });
   
    if (visible.length > 0) {
      filtered[category] = visible;
    }
  });

  return filtered;
}
