import { getData } from "./fetchApi";
import { API } from "./main";

/** Unwrap `{ data, pagination }` envelopes so SIEM widgets see the inner payload. */
function unwrapSiemDashboardPayload(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  if (
    raw.result != null
    || raw.Top_10_Alert_level_evolution != null
    || raw.Top_10_MitreAttacks != null
    || raw.Top_5_Agents != null
    || raw.Alerts_evolution_Top_5_agents != null
    || raw.active != null
    || raw.eventCounts != null
  ) {
    return raw;
  }
  if (raw.data && typeof raw.data === 'object') {
    return unwrapSiemDashboardPayload(raw.data);
  }
  return raw;
}

export const threatHuntingDashboard = async (date_from, date_to) => {
    const raw = await getData(API.THREAT_HUNTING_DASHBOARD, {
        date_from,
        date_to,
    });
    // getData may keep the full envelope when pagination meta is present.
    // Threat Management widgets expect the inner dashboard payload.
    return unwrapSiemDashboardPayload(raw);
};

export const fetchSiemAgentsSummaryStatus = async () =>
  unwrapSiemDashboardPayload(await getData(API.SIEM_AGENTS_SUMMARY_STATUS, {}));

/** @param {'24h'|'7d'|'30d'|string} interval */
export const fetchSiemTopMitreAndAgents = async (interval = '24h') => {
  const path = API.SIEM_TOP_MITRE_AND_AGENTS(interval);
  return unwrapSiemDashboardPayload(await getData(path, {}));
};

/** @param {'24h'|'7d'|'30d'|string} interval */
export const fetchSiemFimEvents = async (interval = '24h') => {
  const path = API.SIEM_FIM_EVENTS(interval);
  return unwrapSiemDashboardPayload(await getData(path, {}));
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSiemMitreDashboard = async (date_from, date_to) => {
  const raw = await getData(API.SIEM_MITRE_ATTACK, { search: '', date_from, date_to });
  // getData keeps the full envelope when pagination is present ({ data, pagination }).
  // UI consumers expect the inner MITRE payload (Top_tactics, etc.).
  if (raw?.Top_tactics || raw?.Attacks_by_technique || raw?.Alert_evolution_over_time) {
    return raw;
  }
  if (raw?.data && typeof raw.data === 'object') {
    return raw.data;
  }
  return raw;
};

/** @param {'24h'|'7d'|'30d'|string} interval */
export const fetchSiemFreqRules = async (interval = '24h') => {
  const path = API.SIEM_FREQ_RULES(interval);
  const raw = await getData(path, {});
  if (raw?.agent_details) return raw;
  if (raw?.data?.agent_details) return raw.data;
  return raw;
};


export const fetchPatchDeployKpi = async (queryParams = {}) => {
  const params =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams)
      ? queryParams
      : {};
  const response = await getData(API.DEPLOY_KPI, params);
  return response;
};

/** @param {{ interval?: string }} queryParams */
export const fetchVaScannerDashboardSummary = (queryParams = {}) =>
  getData(API.GET_VA_DASHBOARD_STATS, queryParams);

/** @param {{ interval?: string }} queryParams */
export const fetchVaScannerTimeline = (queryParams = {}) =>
  getData(API.VA_DASHBOARD_TOTAL_SCANS, queryParams);

/** @param {{ interval?: string }} queryParams */
export const fetchVaCybersioScannerSummary = (queryParams = {}) =>
  getData(API.VA_CYBERSIO_SCANNER_SUMMARY, queryParams);

/** @param {{ interval?: string }} queryParams */
export const fetchVaTopVulnerableAssets = (queryParams = {}) =>
  getData(API.VA_TOP_VULNERABLE_ASSETS, queryParams);



export const fetchPatchDeployChart = async (date_from, date_to, chart = 'failed_deploy') => {
  const path = API.DEPLOY_CHART(date_from, date_to, chart);
  const response = await getData(path, {});
  return response;
};

/** @param {string} startDate ISO datetime (UTC) @param {string} endDate ISO datetime (UTC) */
export const fetchSoarDashboardMttr = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_MTTR, { startDate, endDate });

export const fetchSoarPlaybookExecutionOverview = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_PLAYBOOK_OVERVIEW, { startDate, endDate });

export const fetchSoarResolutionRate = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_RESOLUTION_RATE, { startDate, endDate });

export const fetchSoarExecutionModeOverview = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_EXECUTION_MODE_OVERVIEW, { startDate, endDate });

export const fetchSoarIncidentsPerDay = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_INCIDENTS_PER_DAY, { startDate, endDate });

export const fetchSoarCaseOverview = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_CASE_OVERVIEW, { startDate, endDate });

export const fetchSoarIncidentSeverityCount = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_INCIDENT_SEVERITY_COUNT, { startDate, endDate });

const EMPTY_SEVERITY_COUNTS = Object.freeze({
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
});

const EMPTY_STATUS_COUNTS = Object.freeze({
  new: 0,
  open: 0,
  closed: 0,
});

function normalizeSeverityKey(value) {
  return String(value ?? '').trim().toLowerCase();
}

/** Normalize stats severity payload to `{ critical, high, medium, low }`. */
export function normalizeIncidentSeverityCounts(payload) {
  const counts = { ...EMPTY_SEVERITY_COUNTS };
  if (!payload || typeof payload !== 'object') return counts;

  const sevMap = payload.sev && typeof payload.sev === 'object' ? payload.sev : null;
  if (sevMap) {
    Object.entries(sevMap).forEach(([key, value]) => {
      const normalized = normalizeSeverityKey(key);
      if (normalized in counts) counts[normalized] = Number(value) || 0;
    });
    return counts;
  }

  const bySeverity = Array.isArray(payload.bySeverity) ? payload.bySeverity : null;
  if (bySeverity) {
    bySeverity.forEach((row) => {
      const normalized = normalizeSeverityKey(row?.severity);
      if (normalized in counts) counts[normalized] = Number(row?.count) || 0;
    });
  }

  return counts;
}

/** Normalize stats status payload to `{ new, open, closed }`. */
export function normalizeIncidentStatusCounts(payload) {
  const counts = { ...EMPTY_STATUS_COUNTS };
  if (!payload || typeof payload !== 'object') return counts;

  const statusMap = payload.status && typeof payload.status === 'object' && !Array.isArray(payload.status)
    ? payload.status
    : null;
  if (statusMap) {
    Object.entries(statusMap).forEach(([key, value]) => {
      const normalized = normalizeSeverityKey(key);
      if (normalized in counts) counts[normalized] = Number(value) || 0;
    });
    return counts;
  }

  const byStatus = Array.isArray(payload.byStatus) ? payload.byStatus : null;
  if (byStatus) {
    byStatus.forEach((row) => {
      const normalized = normalizeSeverityKey(row?.status);
      if (normalized in counts) counts[normalized] = Number(row?.count) || 0;
    });
  }

  return counts;
}

/** @param {string} [period='24h'] dashboard timeframe id */
export const fetchIncidentTrendByPeriod = async (period = '24h') => {
  const raw = await getData(API.INCIDENT_TREND_BY_PERIOD(period));
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.points)) return raw.points;
  if (Array.isArray(raw?.data?.points)) return raw.data.points;
  return [];
};

/** @param {string} [period='24h'] dashboard timeframe id
 *  @returns {Promise<{ critical: number, high: number, medium: number, low: number, status: { new: number, open: number, closed: number } }>}
 */
export const fetchIncidentStatsByPeriod = async (period = '24h') => {
  const raw = await getData(API.INCIDENT_STATS_BY_PERIOD(period));
  const payload =
    raw && (raw.sev || raw.bySeverity || raw.status || raw.byStatus)
      ? raw
      : (raw?.data ?? raw);
  return {
    ...normalizeIncidentSeverityCounts(payload),
    status: normalizeIncidentStatusCounts(payload),
  };
};

/** @param {string} [period='24h'] dashboard timeframe id
 *  @returns {Promise<{ period: string, new: number, open: number, closed: number, resolved: number, unresolved: number }|null>}
 */
export const fetchIncidentStatusMixByPeriod = async (period = '24h') => {
  const raw = await getData(API.INCIDENT_STATUS_MIX_BY_PERIOD(period));
  const payload = raw?.period != null || raw?.open != null ? raw : (raw?.data ?? raw);
  if (!payload || typeof payload !== 'object') return null;
  return {
    period: payload.period ?? period,
    new: Number(payload.new) || 0,
    open: Number(payload.open) || 0,
    closed: Number(payload.closed) || 0,
    resolved: Number(payload.resolved ?? payload.closed) || 0,
    unresolved: Number(payload.unresolved) || 0,
  };
};

const EMPTY_AGING_COUNTS = Object.freeze({
  '0_5_hours': 0,
  '1_hour': 0,
  '3_hours': 0,
  '6_hours': 0,
  '6_plus_hours': 0,
});

/** Normalize aging payload to bucket count map. */
export function normalizeIncidentAgingCounts(payload) {
  const counts = { ...EMPTY_AGING_COUNTS };
  if (!payload || typeof payload !== 'object') return counts;

  const aging =
    payload.aging && typeof payload.aging === 'object'
      ? payload.aging
      : payload;

  Object.keys(counts).forEach((key) => {
    counts[key] = Number(aging?.[key]) || 0;
  });
  return counts;
}

/** @param {string} [period='24h'] dashboard timeframe id */
export const fetchIncidentAgingByPeriod = async (period = '24h') => {
  const raw = await getData(API.INCIDENT_AGING_BY_PERIOD(period));
  const payload = raw?.aging ? raw : (raw?.data ?? raw);
  return normalizeIncidentAgingCounts(payload);
};

/** Unwrap `{ success, data: { ... } }` or return metrics object as-is. */
function unwrapSocApiPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (
    raw.autonomous_response_rate != null
    || raw.human_intervention_required != null
    || raw.human_intervention != null
    || raw.incident_aging != null
  ) {
    return raw;
  }
  if (raw.data && typeof raw.data === 'object') {
    return unwrapSocApiPayload(raw.data);
  }
  return raw;
}

/** @param {string} startDate ISO datetime (UTC) @param {string} endDate ISO datetime (UTC) */
export const fetchSocAiEfficiencyMetrics = async (startDate, endDate) => {
  const raw = await getData(API.AI_SOC_EFFICIENCY_METRICS, { startDate, endDate });
  const data = unwrapSocApiPayload(raw);
  if (!data) return null;
  return {
    ...data,
    human_intervention_required:
      data.human_intervention_required ?? data.human_intervention,
  };
};

/** @param {string} startDate ISO datetime (UTC) @param {string} endDate ISO datetime (UTC) */
export const fetchSocAiIncidentsMetrics = async (startDate, endDate) => {
  const raw = await getData(API.AI_SOC_INCIDENTS_METRICS, { startDate, endDate });
  return unwrapSocApiPayload(raw);
};

export const AI_SOC_PAGE_LIMIT = 20;

function unwrapElasticsearchAggPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.aggregations) return raw;
  if (raw.hits) return raw;
  if (raw.data?.aggregations || raw.data?.hits) return raw.data;
  if (raw.data && typeof raw.data === 'object') return unwrapElasticsearchAggPayload(raw.data);
  return raw;
}

function extractPagination(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.pagination && typeof raw.pagination === 'object') return raw.pagination;
  if (raw.data?.pagination && typeof raw.data.pagination === 'object') return raw.data.pagination;
  // Some gateways flatten pagination onto the envelope
  if (raw.total != null && (raw.page != null || raw.totalPages != null)) {
    return {
      page: raw.page,
      limit: raw.limit,
      total: raw.total,
      totalPages: raw.totalPages,
    };
  }
  return null;
}

function normalizePagination(pagination, fallbackTotal = 0) {
  const page = Number(pagination?.page) || 1;
  const limit = Number(pagination?.limit) || AI_SOC_PAGE_LIMIT;
  const total =
    pagination?.total != null ? Number(pagination.total) || 0 : Number(fallbackTotal) || 0;
  const totalPages =
    pagination?.totalPages != null
      ? Number(pagination.totalPages) || 1
      : Math.max(1, Math.ceil(total / Math.max(limit, 1)));
  return { page, limit, total, totalPages };
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiAverageRarityScore = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_AVERAGE_RARITY_SCORE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    avgRarity: data.aggregations?.avg_rarity?.value ?? null,
    totalHits: data.hits?.total?.value ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiRareEventsCount = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_RARE_EVENTS_COUNT, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    count: data.aggregations?.count?.value ?? null,
    totalHits: data.hits?.total?.value ?? null,
  };
};

async function fetchSocAiRarityHits(
  apiPath,
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) {
  const raw = await getData(apiPath, { date_from, date_to, page, limit });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const items = (data.hits?.hits || []).map((hit) => ({
    id: hit._id,
    entityValue: hit._source?.entity_value ?? '',
    entityType: hit._source?.entity_type ?? hit._source?.event_type ?? '',
    rarityScore: hit._source?.rarity_score ?? null,
    occurrences: hit._source?.occurrences ?? null,
    historicalAverage: hit._source?.historical_average ?? null,
  }));
  const pagination = normalizePagination(extractPagination(raw), items.length);
  return {
    count: pagination.total,
    items,
    pagination,
  };
}

export const fetchSocAiExtremelyRareEvents = (date_from, date_to, options) =>
  fetchSocAiRarityHits(API.AI_SOC_EXTREMELY_RARE_EVENTS, date_from, date_to, options);

export const fetchSocAiRareUsers = (date_from, date_to, options) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_USERS, date_from, date_to, options);

export const fetchSocAiRareHosts = (date_from, date_to, options) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_HOSTS, date_from, date_to, options);

export const fetchSocAiRareProcesses = (date_from, date_to, options) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_PROCESSES, date_from, date_to, options);

export const fetchSocAiRareIPs = (date_from, date_to, options) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_IPS, date_from, date_to, options);

function unwrapAiSocDataPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (
    raw.incident_count != null
    || raw.active_detectors != null
    || raw.coverage != null
    || raw.aggregations != null
  ) {
    return raw;
  }
  if (raw.data && typeof raw.data === 'object') return unwrapAiSocDataPayload(raw.data);
  return raw;
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiAIConfidenceScore = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_AI_CONFIDENCE_SCORE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    avgConfidence: data.aggregations?.avg_confidence?.value ?? null,
    totalHits: data.hits?.total?.value ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiDetectionEfficiency = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_DETECTION_EFFICIENCY, { date_from, date_to });
  const data = unwrapAiSocDataPayload(raw);
  if (!data) return null;
  return {
    efficiency: data.efficiency ?? null,
    incidentCount: data.incident_count ?? null,
    anomalyCount: data.anomaly_count ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiDetectorCoverage = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_DETECTOR_COVERAGE, { date_from, date_to });
  const data = unwrapAiSocDataPayload(raw);
  if (!data) return null;
  return {
    activeDetectors: data.active_detectors ?? null,
    totalDetectors: data.total_detectors ?? null,
    coverage: data.coverage ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiDetectorPerformance = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_DETECTOR_PERFORMANCE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = data.aggregations?.detectors?.buckets ?? [];
  return {
    detectors: buckets.map((bucket) => ({
      key: bucket.key,
      docCount: Number(bucket.doc_count) || 0,
      avgScore: bucket.avg_score?.value ?? null,
    })),
    totalHits: data.hits?.total?.value ?? null,
  };
};

function mapAggBuckets(buckets = []) {
  return buckets.map((bucket) => {
    const occurrences = Number(bucket.occurrences ?? bucket.doc_count) || 0;
    return {
      key: bucket.key,
      docCount: occurrences,
      occurrences,
      maxRisk: bucket.max_risk?.value ?? null,
    };
  });
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskEntities = async (
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_ENTITIES, { date_from, date_to, page, limit });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const entities = (data.hits?.hits || []).map((hit) => ({
    entityValue: hit._source?.entity_value ?? '',
    entityType: hit._source?.entity_type ?? '',
    riskLevel: hit._source?.risk_level ?? '',
    riskScore: hit._source?.risk_score ?? null,
  }));
  const pagination = normalizePagination(extractPagination(raw), entities.length);
  return {
    count: pagination.total,
    entities,
    pagination,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskHosts = async (
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_HOSTS, { date_from, date_to, page, limit });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapAggBuckets(data.aggregations?.hosts?.buckets);
  const pagination = normalizePagination(extractPagination(raw), buckets.length);
  return {
    count: pagination.total,
    buckets,
    pagination,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskUsers = async (
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_USERS, { date_from, date_to, page, limit });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapAggBuckets(data.aggregations?.users?.buckets);
  const pagination = normalizePagination(extractPagination(raw), buckets.length);
  return {
    count: pagination.total,
    buckets,
    pagination,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskProcesses = async (
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_PROCESSES, { date_from, date_to, page, limit });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapAggBuckets(data.aggregations?.processes?.buckets);
  const pagination = normalizePagination(extractPagination(raw), buckets.length);
  return {
    count: pagination.total,
    buckets,
    pagination,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiRiskDistribution = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_RISK_DISTRIBUTION, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const tiers = (data.aggregations?.risk_distribution?.buckets ?? []).map((bucket) => ({
    key: bucket.key,
    count: Number(bucket.doc_count) || 0,
  }));
  return {
    count: tiers.reduce((sum, tier) => sum + tier.count, 0),
    tiers,
  };
};

async function fetchSocAiCountMetric(apiPath, date_from, date_to) {
  const raw = await getData(apiPath, { date_from, date_to });
  const data = unwrapAiSocDataPayload(raw);
  if (!data || data.count == null) return null;
  return { count: data.count };
}

function mapSimpleAggBuckets(buckets = []) {
  return buckets.map((bucket) => {
    const occurrences = Number(bucket.occurrences ?? bucket.doc_count) || 0;
    return {
      key: bucket.key,
      docCount: occurrences,
      occurrences,
    };
  });
}

async function fetchSocAiTopAnomalyBuckets(
  apiPath,
  bucketsKey,
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) {
  const raw = await getData(apiPath, { date_from, date_to, page, limit });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapSimpleAggBuckets(data.aggregations?.[bucketsKey]?.buckets);
  const pagination = normalizePagination(extractPagination(raw), buckets.length);
  return {
    count: pagination.total,
    buckets,
    pagination,
  };
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiHostBaselines = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_HOST_BASELINES, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiIPBaselines = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_IP_BASELINES, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiProcessBaselines = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_PROCESS_BASELINES, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTotalAnomaliesDetected = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_TOTAL_ANOMALIES_DETECTED, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiAverageAnomalyScore = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_AVERAGE_ANOMALY_SCORE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    avgScore: data.aggregations?.avg_anomaly_score?.value ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiHighConfidenceAnomalies = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_HIGH_CONFIDENCE_ANOMALIES, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopAnomalousUsers = (date_from, date_to, options) =>
  fetchSocAiTopAnomalyBuckets(
    API.AI_SOC_TOP_ANOMALOUS_USERS,
    'top_users',
    date_from,
    date_to,
    options,
  );

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopAnomalousHosts = (date_from, date_to, options) =>
  fetchSocAiTopAnomalyBuckets(
    API.AI_SOC_TOP_ANOMALOUS_HOSTS,
    'top_hosts',
    date_from,
    date_to,
    options,
  );

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopAnomalousProcesses = (date_from, date_to, options) =>
  fetchSocAiTopAnomalyBuckets(
    API.AI_SOC_TOP_ANOMALOUS_PROCESSES,
    'top_processes',
    date_from,
    date_to,
    options,
  );

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiLoginAttempts = async (
  date_from,
  date_to,
  { page = 1, limit = AI_SOC_PAGE_LIMIT } = {},
) => {
  const raw = await getData(API.AI_SOC_LOGIN_ATTEMPTS, { date_from, date_to, page, limit });
  if (!raw || typeof raw !== 'object') return null;

  // Current shape: { success, data: { users, unique_users, total_attempts }, pagination }
  // getData may return the full envelope (when pagination exists) or just data.
  const payload = raw.data && Array.isArray(raw.data.users) ? raw.data : raw;
  const users = Array.isArray(payload?.users) ? payload.users : null;

  if (users) {
    const buckets = users.map((user) => {
      const occurrences = Number(user.total_attempts) || 0;
      return {
        key: user.username ?? '',
        docCount: occurrences,
        occurrences,
        failedAttempts: Number(user.failed_attempts) || 0,
        successfulAttempts: Number(user.successful_attempts) || 0,
        latestLogin: user.last_seen || null,
      };
    });
    const uniqueUsers = payload.unique_users;
    const totalAttempts =
      payload.total_attempts != null ? Number(payload.total_attempts) || 0 : null;
    const pagination = normalizePagination(
      extractPagination(raw),
      uniqueUsers != null ? uniqueUsers : buckets.length,
    );
    return {
      // Card value: total login attempts (not unique user count).
      count: totalAttempts ?? pagination.total,
      buckets,
      pagination,
      totalAttempts,
      uniqueUsers: uniqueUsers ?? null,
    };
  }

  // Legacy ES aggregation shape: aggregations.users.buckets
  const data = unwrapElasticsearchAggPayload(raw);
  const aggBuckets = data?.aggregations?.users?.buckets;
  if (Array.isArray(aggBuckets)) {
    const buckets = aggBuckets.map((bucket) => {
      const occurrences = Number(bucket.doc_count) || 0;
      return {
        key: bucket.key,
        docCount: occurrences,
        occurrences,
        failedAttempts: Number(bucket.failed_attempts?.doc_count) || 0,
        successfulAttempts: Number(bucket.successful_attempts?.doc_count) || 0,
        latestLogin: bucket.latest_login?.value_as_string || null,
      };
    });
    const uniqueUsers = data.aggregations?.unique_users?.value;
    const totalAttemptsRaw = data.aggregations?.total_attempts?.value;
    const totalAttempts =
      totalAttemptsRaw != null ? Number(totalAttemptsRaw) || 0 : null;
    const pagination = normalizePagination(
      extractPagination(raw),
      uniqueUsers != null ? uniqueUsers : buckets.length,
    );
    return {
      count: totalAttempts ?? pagination.total,
      buckets,
      pagination,
      totalAttempts,
      uniqueUsers: uniqueUsers ?? null,
    };
  }

  return null;
};

/** Paginated drill-down for AI SOC KPI cards. */
export const fetchSocAiDrillDown = async (
  date_from,
  date_to,
  { view, page = 1, limit = AI_SOC_PAGE_LIMIT, ...filters } = {},
) => {
  const raw = await getData(API.AI_SOC_DRILL_DOWN, {
    date_from,
    date_to,
    view,
    page,
    limit,
    ...filters,
  });

  if (!raw || typeof raw !== 'object') return null;

  const payload = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  const pagination = normalizePagination(extractPagination(raw), payload.total ?? rows.length);

  return {
    view: payload.view ?? view,
    rows,
    total: payload.total ?? pagination.total,
    pagination: payload.pagination ?? pagination,
    message: payload.message ?? null,
    tiers: payload.tiers ?? null,
    outsideTimeframe: Boolean(payload.outsideTimeframe),
    summaryOnly: Boolean(payload.summaryOnly),
  };
};

/** Entity lists grouped by risk tier for hover details on Risk Distribution. */
export const fetchSocAiRiskDistributionDetails = (date_from, date_to) =>
  fetchSocAiDrillDown(date_from, date_to, { view: 'risk-distribution-details', page: 1, limit: 1 });

export const fetchUebaHighRiskUsersCount = (date_from, date_to) =>
  getData(API.UEBA_HIGH_RISK_USERS_COUNT, { date_from, date_to });

export const fetchUebaAnomalyTrend = (date_from, date_to) =>
  getData(API.UEBA_ANOMALY_TREND, { date_from, date_to });

export const fetchUebaTotalAnomalies = (date_from, date_to) =>
  getData(API.UEBA_TOTAL_ANOMALIES, { date_from, date_to });

export const fetchUebaBaselineAnomalyCategoryDistribution = (date_from, date_to) =>
  getData(API.UEBA_BASELINE_ANOMALY_CATEGORY_DISTRIBUTION, { date_from, date_to });

export const IAM_DASHBOARD_REALM = 'master';
export const IAM_ADMIN_USERS_LIMIT = 500;

export const fetchIamRealmUsersCount = () => getData(API.IAM_REALM_USERS_COUNT, {});

export const fetchIamAdminUsers = (
  realm = IAM_DASHBOARD_REALM,
  limit = IAM_ADMIN_USERS_LIMIT,
) => getData(API.IAM_ADMIN_USERS, { realm, limit });

export const fetchIamFailedLoginsByPeriod = (
  realm = IAM_DASHBOARD_REALM,
  period = '24h',
) => getData(API.IAM_FAILED_LOGINS_BY_PERIOD, { realm, period });

export const fetchPamKpiGraphs = () => getData(API.PAM_KPI_GRAPHS, {});

export const fetchPamKpis = () => getData(API.PAM_KPIS, {});

export const fetchNacClusters = () => getData(API.NAC_CLUSTER, {});

/** Cluster rows with status "up" (case-insensitive). */
export function getUpClusterIps(clusters) {
  if (!Array.isArray(clusters)) return [];
  return clusters
    .filter((c) => String(c?.status ?? '').toLowerCase() === 'up')
    .map((c) => String(c?.ip ?? '').trim())
    .filter(Boolean);
}

/** Prefer selected "up" node; otherwise first up node (for node SSE). */
export function getPrimaryClusterIp(clusters) {
  if (!Array.isArray(clusters)) return null;
  const up = clusters.filter((c) => String(c?.status ?? '').toLowerCase() === 'up');
  const selected = up.find((c) => c?.selected);
  const ip = (selected ?? up[0])?.ip;
  return ip ? String(ip).trim() : null;
}

function categoryCount(categories, name) {
  if (!Array.isArray(categories)) return 0;
  const match = categories.find((row) => {
    const cat = row?.category_name;
    if (name == null) return cat == null || cat === '';
    return String(cat).toLowerCase() === String(name).toLowerCase();
  });
  return Number(match?.count) || 0;
}

/** Normalize dashboard_status SSE payload (tb-nac-ui Status.jsx). */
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

/** Cluster list for NAC default dashboard; live metrics come from dashboard_status SSE. */
export async function fetchNacDashboardData() {
  const nodeErrors = [];
  try {
    const clustersRaw = await fetchNacClusters();
    const clusters = Array.isArray(clustersRaw) ? clustersRaw : [];
    const upIps = getUpClusterIps(clusters);
    const primaryIp = getPrimaryClusterIp(clusters);
    return { clusters, upIps, primaryIp, nodeErrors };
  } catch (reason) {
    nodeErrors.push({
      ip: 'cluster',
      message:
        reason?.response?.data?.message ||
        reason?.message ||
        String(reason || 'Request failed'),
    });
    return { clusters: [], upIps: [], primaryIp: null, nodeErrors };
  }
}