/** Shared formatting + field builders for AI SOC drill-down rows. */

export function formatProcessLabel(key) {
  const normalized = String(key || '').replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || key;
}

export function formatTimestamp(value, { withSeconds = false, withMs = false } = {}) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  if (!withMs) {
    return date.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
    });
  }

  const month = date.toLocaleString([], { month: 'short' });
  const day = date.getDate();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hourStr = String(hours).padStart(2, '0');

  return `${month} ${day}, ${hourStr}:${minutes}:${seconds}.${ms} ${ampm}`;
}

export function formatRowLabel(row) {
  const label = row.label || row.key || '';
  if (row.entityType === 'process' || String(label).includes('\\')) {
    return formatProcessLabel(label);
  }
  return label;
}

export function getRowMetric(row, view) {
  if (view === 'rarity-breakdown') {
    return {
      label: 'Avg Score',
      value: row.avgScore != null ? Number(row.avgScore).toFixed(2) : '—',
    };
  }

  if (view === 'rarity-occurrences') {
    if (row.isRaritySummary) {
      return {
        label: 'Rarity',
        value: row.rarityScore != null ? Number(row.rarityScore).toFixed(2) : '—',
      };
    }
    return {
      label: 'Severity',
      value: row.severity != null ? row.severity : row.eventCategory || '—',
    };
  }

  if (view?.includes('rarity')) {
    return {
      label: 'Rarity',
      value: row.rarityScore != null ? Number(row.rarityScore).toFixed(2) : '—',
    };
  }

  if (view === 'baseline-record') {
    return {
      label: 'Event count',
      value: row.event_count != null ? Number(row.event_count ?? 0) : '—',
    };
  }

  if (view === 'risk-breakdown') {
    return {
      label: 'Avg Score',
      value: row.avgScore != null ? Number(row.avgScore).toFixed(2) : '—',
    };
  }

  if (view?.includes('risk')) {
    const score = row.riskScore ?? row.maxRisk;
    return {
      label: 'Risk',
      value: score != null ? Number(score).toFixed(2) : '—',
    };
  }

  if (view?.includes('anomaly')) {
    return {
      label: 'Score',
      value:
        row.anomalyScore != null
          ? Number(row.anomalyScore).toFixed(2)
          : row.avgScore != null
            ? Number(row.avgScore).toFixed(2)
            : '—',
    };
  }

  if (view === 'login-users') {
    return {
      label: 'Attempts',
      value: row.count ?? row.docCount ?? '—',
    };
  }

  if (view === 'detector-list') {
    return {
      label: row.active ? 'Active' : 'Inactive',
      value: row.count ?? 0,
    };
  }

  if (view === 'baseline-list' || view === 'baseline-record') {
    return {
      label: 'Events',
      value: row.eventCount ?? row.count ?? '—',
    };
  }

  return {
    label: 'Count',
    value: row.count ?? row.docCount ?? row.occurrences ?? '—',
  };
}

const LONG_VALUE_LABELS = new Set(['Process', 'Command', 'Message', 'Latest event']);

/** Labels shown as compact chips on entity list rows (not the full grid). */
const ENTITY_CHIP_LABELS = new Set([
  'Historical avg',
  'Occurrences',
  'Anomalies',
  'Domain',
  'Risk level',
  'Confidence',
  'Detector',
  'Feature',
  'Status',
]);

export function isLongDetailValue(label) {
  return LONG_VALUE_LABELS.has(label);
}

/**
 * Build labeled detail fields for a drill-down row.
 * @param {object} row
 * @param {string} [view]
 * @param {{ omitType?: boolean }} [options]
 */
export function buildDrillDetailFields(row, view, { omitType = false } = {}) {
  const lines = [];

  if (row.timestamp) {
    lines.push({
      label: 'Time',
      value: formatTimestamp(row.timestamp, { withSeconds: true, withMs: true }),
    });
  }

  if (!omitType && row.entityType) {
    lines.push({
      label: 'Type',
      value: row.accountType || row.entityType,
    });
  }

  if (row.linkedHost) {
    lines.push({ label: 'Computer / host', value: row.linkedHost });
  }

  if (row.userDomain) {
    lines.push({ label: 'Domain', value: row.userDomain });
  }

  if (row.sampleEvent) {
    lines.push({
      label: 'Latest event',
      value: row.sampleEventCode
        ? `${row.sampleEvent} (${row.sampleEventCode})`
        : row.sampleEvent,
    });
  }

  if (row.detectorName) {
    lines.push({ label: 'Detector', value: row.detectorName });
  }

  if (row.riskLevel) {
    lines.push({ label: 'Risk level', value: row.riskLevel });
  }

  if (row.confidence != null) {
    lines.push({ label: 'Confidence', value: Number(row.confidence).toFixed(1) });
  }

  if (row.confidenceScore != null) {
    lines.push({ label: 'Confidence', value: Number(row.confidenceScore).toFixed(1) });
  }

  if (row.featureName) {
    lines.push({
      label: 'Feature',
      value: `${row.featureName}: ${row.featureValue ?? '—'}`,
    });
  }

  if (row.authStatus) {
    lines.push({ label: 'Status', value: row.authStatus });
  }

  if (row.hostName) {
    lines.push({ label: 'Host', value: row.hostName });
  }

  if (row.hostIp) {
    lines.push({ label: 'Host IP', value: row.hostIp });
  }

  if (row.username) {
    lines.push({ label: 'User', value: row.username });
  }

  if (row.processPath) {
    lines.push({ label: 'Process', value: row.processPath });
  }

  if (row.processCommand && row.processCommand !== row.processPath) {
    lines.push({ label: 'Command', value: row.processCommand });
  }

  if (row.sourceIp) {
    lines.push({ label: 'Source IP', value: row.sourceIp });
  }

  if (row.eventCategory) {
    lines.push({ label: 'Category', value: row.eventCategory });
  }

  if (row.eventAction) {
    lines.push({ label: 'Action', value: row.eventAction });
  }

  if (row.eventCode) {
    lines.push({ label: 'Event code', value: row.eventCode });
  }

  if (row.ruleId) {
    lines.push({ label: 'Rule', value: row.ruleId });
  }

  if (row.sourceType) {
    lines.push({ label: 'Source', value: row.sourceType });
  }

  if (row.message) {
    lines.push({ label: 'Message', value: row.message });
  }

  if (row.anomalyCount != null && view === 'entity-risk-list') {
    lines.push({ label: 'Anomalies', value: row.anomalyCount });
  }

  if (row.historicalAverage != null) {
    lines.push({ label: 'Historical avg', value: row.historicalAverage });
  }

  if (row.occurrences != null && view?.includes('rarity')) {
    lines.push({ label: 'Occurrences', value: row.occurrences });
  }

  if (row.firstSeen) {
    lines.push({
      label: 'First seen',
      value: formatTimestamp(row.firstSeen) || row.firstSeen,
    });
  }

  if (row.lastSeen || row.last_seen) {
    lines.push({
      label: 'Last seen',
      value:
        formatTimestamp(row.lastSeen) ||
        formatTimestamp(row.last_seen) ||
        row.lastSeen ||
        row.last_seen,
    });
  }

  return lines;
}

/** Compact meta chips for entity list rows. */
export function buildEntityMetaChips(row, view) {
  return buildDrillDetailFields(row, view, { omitType: true }).filter((line) =>
    ENTITY_CHIP_LABELS.has(line.label),
  );
}

export function isDrillLeafView(view, currentStep) {
  return (
    view?.endsWith('-records') ||
    view === 'rarity-occurrences' ||
    view === 'baseline-record' ||
    Boolean(currentStep?.insight)
  );
}
