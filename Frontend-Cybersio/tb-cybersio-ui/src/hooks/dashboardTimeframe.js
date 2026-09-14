/** Preset dashboard time windows (label + id used in APIs). */
export const DASHBOARD_TIMEFRAMES = [
  { id: '24h', label: 'Last 24 hours', interval: '24h' },
  { id: '7d', label: 'Last 7 days', interval: '7d' },
  { id: '30d', label: 'Last 30 days', interval: '30d' },
];

/**
 * @param {string} timeframeId - '24h' | '7d' | '30d'
 * @returns {{ start: Date, end: Date }}
 */
export function getTimeframeDateBounds(timeframeId) {
  const end = new Date();
  const start = new Date(end.getTime());
  switch (timeframeId) {
    case '24h':
      start.setTime(end.getTime() - 24 * 60 * 60 * 1000);
      break;
    case '7d':
      start.setDate(start.getDate() - 7);
      break;
    case '30d':
      start.setDate(start.getDate() - 30);
      break;
    default:
      start.setTime(end.getTime() - 24 * 60 * 60 * 1000);
  }
  return { start, end };
}

/**
 * Build query params for backends that expect an interval token only.
 * @param {string} timeframeId
 */
export function buildIntervalParams(timeframeId) {
  const tf = DASHBOARD_TIMEFRAMES.find((t) => t.id === timeframeId) ?? DASHBOARD_TIMEFRAMES[0];
  return { interval: tf.interval };
}

/**
 * Build query params for backends that expect explicit range.
 * Uses ISO strings (common for SIEM-style APIs).
 * @param {string} timeframeId
 */
export function buildDateRangeParams(timeframeId) {
  const { start, end } = getTimeframeDateBounds(timeframeId);
  return {
    date_from: start.toISOString(),
    date_to: end.toISOString(),
  };
}

/**
 * @typedef {'interval' | 'date_range'} DashboardParamMode
 * @param {string} timeframeId
 * @param {DashboardParamMode} mode
 */
export function buildDashboardParams(timeframeId, mode = 'interval') {
  if (mode === 'date_range') return buildDateRangeParams(timeframeId);
  return buildIntervalParams(timeframeId);
}

/**
 * @param {Date|string|number} d
 * @returns {string} YYYY-MM-DD (local calendar)
 */
export function formatDateOnly(d) {
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Date-only range for patch deploy chart API.
 * @param {string} timeframeId
 */
export function buildPatchChartDateRange(timeframeId) {
  const { start, end } = getTimeframeDateBounds(timeframeId);
  return {
    date_from: formatDateOnly(start),
    date_to: formatDateOnly(end),
  };
}
