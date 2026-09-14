/**
 * Live license utilization by product_id.
 *
 * UI rows (labels, max values) come from licenseProductFields.js per product_id.
 * Live "current" values are merged via capacityOverrides keyed by license field names
 * (e.g. max_enterprise_users, max_enterprise_entities).
 *
 * - SIEM (1) / SYSLOG (2): EPS SSE in LicensePanel (unchanged).
 * - NAC (7): SSE dashboard_status.
 * - Tool REST: PRODUCT_LIVE_REST — one or more endpoints per product.
 * - Fallback: GET /api/v1/license/utilization/:productId
 */

export const LICENSE_UTILIZATION_REST_PATH = '/api/v1/license/utilization';

export const LIVE_UTILIZATION_REST_POLL_MS = 180000;

/** Products monitored via dedicated EPS SSE streams. */
export const PRODUCTS_USING_EPS_SSE = new Set([1, 2]);

/** SSE sources keyed by product_id. */
export const PRODUCT_LIVE_SSE = {
  7: {
    ssePath: '/v1/tbnac/dashboard_status',
    extract: (metrics) => ({
      max_enterprise_entities: metrics.totalNodes,
    }),
  },
};

/**
 * REST sources keyed by product_id.
 * Value is one source or an array when a product needs multiple APIs.
 *
 * Each source:
 *   restPath — gateway path
 *   extract(body) — returns { [licenseFieldKey]: currentNumber }
 *
 * licenseFieldKey must match PRODUCT_CAPACITY_FIELDS[].key in licenseProductFields.js
 */
export const PRODUCT_LIVE_REST = {
  6: [
    {
      restPath: '/v1/tbiam/users/total-count',
      extract: (body) => ({
        max_enterprise_users: Number(body?.data?.totalUsers) || 0,
        max_enterprise_applications: Number(body?.data?.totalApplications) || 0,
      }),
    },
  ],
  9: [
    {
      restPath: '/v1/tbpam/current_Assets',
      extract: (body) => ({
        max_devices: Number(body?.data?.current_asset) || 0,
      }),
    },
  ],
  8: [
    {
      restPath: '/v1/tbpatch/hosts/status-kpi',
      extract: (body) => ({
        max_enterprise_entities: Number(body?.data?.total_assets) || 0,
      }),
    },
  ],

  
  /**
   * tbUEBA example — two UI rows, two REST APIs (uncomment when endpoints exist):
   *
   * 3: [
   *   {
   *     restPath: '/tbueba/api/v1/users/count',
   *     extract: (body) => ({
   *       max_enterprise_users: Number(body?.data?.total_users) || 0,
   *     }),
   *   },
   *   {
   *     restPath: '/tbueba/api/v1/entities/count',
   *     extract: (body) => ({
   *       max_enterprise_entities: Number(body?.data?.total_entities) || 0,
   *     }),
   *   },
   * ],
   *
   * Single API returning both fields:
   *
   * 3: [
   *   {
   *     restPath: '/tbueba/api/v1/license-kpi',
   *     extract: (body) => ({
   *       max_enterprise_users: Number(body?.data?.monitored_users) || 0,
   *       max_enterprise_entities: Number(body?.data?.monitored_entities) || 0,
   *     }),
   *   },
   * ],
   */
};

function normalizeRestSources(config) {
  if (!config) return [];
  return Array.isArray(config) ? config : [config];
}

export function getProductRestSources(productId) {
  return normalizeRestSources(PRODUCT_LIVE_REST[Number(productId)]);
}

export function getLicensedProductIds(licenses = []) {
  return new Set(
    licenses
      .map((lic) => Number(lic?.product_id))
      .filter((id) => Number.isFinite(id))
  );
}

export function hasLicensedProduct(licenses = [], productId) {
  const id = Number(productId);
  return licenses.some((lic) => Number(lic?.product_id) === id);
}

export function usesLiveSse(productId) {
  return PRODUCT_LIVE_SSE[Number(productId)] != null;
}

export function usesToolLiveRest(productId) {
  return getProductRestSources(productId).length > 0;
}

export function usesRestUtilizationPolling(productId) {
  const id = Number(productId);
  if (PRODUCTS_USING_EPS_SSE.has(id)) return false;
  if (usesLiveSse(id)) return false;
  if (usesToolLiveRest(id)) return false;
  return true;
}

export function getRestUtilizationProductIds(licenses = []) {
  return [...getLicensedProductIds(licenses)].filter(usesRestUtilizationPolling);
}

/** Flat poll targets: { productId, restPath, extract } */
export function getToolLiveRestPollTargets(licenses = []) {
  const licensed = getLicensedProductIds(licenses);
  const targets = [];

  licensed.forEach((productId) => {
    getProductRestSources(productId).forEach((source) => {
      if (!source?.restPath || typeof source.extract !== 'function') return;
      targets.push({
        productId,
        restPath: source.restPath,
        extract: source.extract,
      });
    });
  });

  return targets;
}

export function buildUtilizationRestUrl(baseUrl, productId) {
  const root = String(baseUrl || '').replace(/\/$/, '');
  return `${root}${LICENSE_UTILIZATION_REST_PATH}/${Number(productId)}`;
}

export function buildToolLiveRestUrl(baseUrl, restPath) {
  const root = String(baseUrl || '').replace(/\/$/, '');
  return `${root}${restPath}`;
}

const categoryCount = (categories, name) => {
  if (!Array.isArray(categories)) return 0;
  const match = categories.find((row) => {
    const cat = row?.category_name;
    if (name == null) return cat == null || cat === '';
    return String(cat).toLowerCase() === String(name).toLowerCase();
  });
  return Number(match?.count) || 0;
};

/** Normalize tbNAC dashboard_status SSE payload. */
export function parseNacDashboardStatusPayload(parsed) {
  const payload = parsed?.data ?? parsed;
  if (!payload || typeof payload !== 'object') {
    return {
      totalNodes: 0,
      totalSwitches: 0,
      healthyNodes: 0,
      quarantinedNodes: 0,
      guestNodes: 0,
      pieSeries: [],
    };
  }

  const categories = Array.isArray(payload.categories) ? payload.categories : [];
  const pieSeries = categories
    .map((row) => {
      const name =
        row?.category_name == null || row?.category_name === ''
          ? 'Unassigned'
          : String(row.category_name);
      return { name, value: Number(row?.count) || 0 };
    })
    .filter((row) => row.value > 0);

  return {
    totalNodes: Number(payload.total_nodes) || 0,
    totalSwitches: Number(payload.total_switches) || 0,
    healthyNodes: categoryCount(categories, 'Healthy'),
    quarantinedNodes: categoryCount(categories, 'Quarantine'),
    guestNodes: categoryCount(categories, 'guest'),
    pieSeries,
  };
}

export function parseLiveSsePayload(productId, parsed) {
  switch (Number(productId)) {
    case 7:
      return parseNacDashboardStatusPayload(parsed);
    default:
      return null;
  }
}

/** Merge partial overrides into stored live metrics for a product. */
export function mergeLiveCapacityOverrides(existing = {}, partial = {}) {
  const prev = existing?.capacityOverrides && typeof existing.capacityOverrides === 'object'
    ? existing.capacityOverrides
    : {};
  return {
    ...existing,
    capacityOverrides: {
      ...prev,
      ...partial,
    },
  };
}

/**
 * Map live metrics → license capacity field keys shown in the UI.
 * REST polls store { capacityOverrides: { max_enterprise_users: 5, ... } }.
 * SSE stores parsed metrics; PRODUCT_LIVE_SSE.extract maps them.
 */
export function getLiveCapacityOverrides(productId, metrics) {
  if (!metrics) return {};

  if (metrics.capacityOverrides && typeof metrics.capacityOverrides === 'object') {
    return metrics.capacityOverrides;
  }

  const sseConfig = PRODUCT_LIVE_SSE[Number(productId)];
  if (sseConfig?.extract && typeof sseConfig.extract === 'function') {
    const extracted = sseConfig.extract(metrics);
    if (extracted && typeof extracted === 'object') {
      return extracted;
    }
  }

  return {};
}
