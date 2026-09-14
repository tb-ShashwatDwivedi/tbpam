import { getKpiById, KPI_DEFINITIONS } from './aiSocKpiData';

export const ENTITY_TYPE_LABELS = {
  user: 'Users',
  host: 'Hosts',
  process: 'Processes',
  source_ip: 'Source IPs',
};

function labelEntityType(type) {
  return ENTITY_TYPE_LABELS[type] || String(type || 'Category');
}

/** Root drill-down view + filters for each KPI card. */
export function getKpiDrillRoot(kpi) {
  if (!kpi?.id) return null;

  const roots = {
    'avg-rarity-score': {
      view: 'rarity-breakdown',
      title: kpi.title,
      subtitle: 'Breakdown by entity type',
    },
    'extremely-rare-events': {
      view: 'rarity-entities',
      title: kpi.title,
      filters: { min_score: 95 },
      subtitle: 'Entities with rarity score ≥ 95',
    },
    'rare-users': {
      view: 'rarity-entities',
      title: kpi.title,
      filters: { entity_type: 'user' },
    },
    'rare-hosts': {
      view: 'rarity-entities',
      title: kpi.title,
      filters: { entity_type: 'host' },
    },
    'rare-processes': {
      view: 'rarity-entities',
      title: kpi.title,
      filters: { entity_type: 'process' },
    },
    'rare-ips': {
      view: 'rarity-entities',
      title: kpi.title,
      filters: { entity_type: 'source_ip' },
    },
    'ai-confidence-score': {
      view: 'risk-breakdown',
      title: kpi.title,
      subtitle: 'Confidence breakdown by risk level',
    },
    'detection-efficiency': {
      view: 'anomaly-breakdown',
      title: kpi.title,
      subtitle: 'Anomalies by detector',
    },
    'detector-coverage': {
      view: 'detector-list',
      title: kpi.title,
      subtitle: 'Active vs inactive detectors',
    },
    'ai-confidence-score-detection': {
      view: 'anomaly-breakdown',
      title: 'AI Detection Performance',
      subtitle: 'Detector anomaly breakdown',
    },
    'top-risk-entities': {
      view: 'entity-risk-list',
      title: kpi.title,
    },
    'top-risk-hosts': {
      view: 'risk-entities',
      title: kpi.title,
      filters: { entity_type: 'host' },
    },
    'top-risk-users': {
      view: 'risk-entities',
      title: kpi.title,
      filters: { entity_type: 'user' },
    },
    'top-risk-processes': {
      view: 'risk-entities',
      title: kpi.title,
      filters: { entity_type: 'process' },
    },
    'host-baselines': {
      view: 'baseline-list',
      title: kpi.title,
      filters: { baseline_type: 'host' },
    },
    'ip-baselines': {
      view: 'baseline-list',
      title: kpi.title,
      filters: { baseline_type: 'ip' },
    },
    'process-baselines': {
      view: 'baseline-list',
      title: kpi.title,
      filters: { baseline_type: 'process' },
    },
    'total-anomalies': {
      view: 'anomaly-breakdown',
      title: kpi.title,
      subtitle: 'Anomalies grouped by detector',
    },
    'avg-anomaly-score': {
      view: 'anomaly-breakdown',
      title: kpi.title,
      subtitle: 'Average score by detector',
    },
    'high-confidence-anomalies': {
      view: 'anomaly-breakdown',
      title: kpi.title,
      filters: { high_confidence: 'true' },
      subtitle: 'High-confidence anomalies by detector',
    },
    'top-anomalous-users': {
      view: 'entity-risk-list',
      title: kpi.title,
      filters: { entity_type: 'user' },
    },
    'top-anomalous-hosts': {
      view: 'entity-risk-list',
      title: kpi.title,
      filters: { entity_type: 'host' },
    },
    'top-anomalous-processes': {
      view: 'entity-risk-list',
      title: kpi.title,
      filters: { entity_type: 'process' },
    },
    'unusual-login-attempt': {
      view: 'login-users',
      title: kpi.title,
      subtitle: 'Users with unusual login activity',
    },
    'open-incident': { clientView: 'incident-status', title: kpi.title },
    'resolved-incident-count': { clientView: 'incident-status', title: kpi.title },
    'resolution-rate': { clientView: 'incident-status', title: kpi.title },
    'incident-by-status': { clientView: 'incident-status', title: kpi.title },
    'incident-by-severity': { clientView: 'incident-severity', title: kpi.title },
    'incident-aging': { clientView: 'incident-aging', title: kpi.title },
    'incident-trend': { clientView: 'incident-trend', title: kpi.title },
    'incident-distribution': { clientView: 'incident-distribution', title: kpi.title },
    'autonomous-response-rate': { clientView: 'efficiency', title: kpi.title },
    'playbook-automation-success': { clientView: 'efficiency', title: kpi.title },
    'human-intervention-required': { clientView: 'efficiency', title: kpi.title },
    'ai-assisted-mttr': { clientView: 'efficiency', title: kpi.title },
  };

  return roots[kpi.id] || null;
}

/** Next drill level when a row is clicked. */
export function getRowDrillNext(currentStep, row) {
  if (!row?.drillable && currentStep.clientView) return null;

  const { view, filters = {} } = currentStep;

  if (view === 'rarity-breakdown') {
    return {
      view: 'rarity-entities',
      title: labelEntityType(row.key),
      filters: { ...filters, entity_type: row.key },
      breadcrumb: labelEntityType(row.key),
    };
  }

  if (view === 'rarity-entities') {
    const entityValue = row.entityValue || row.key;
    const entityType = row.entityType || filters.entity_type;
    const reported = row.occurrences ?? row.count;
    return {
      view: 'rarity-occurrences',
      title: entityValue,
      subtitle:
        reported != null
          ? `All matching feature events · UEBA rarity count: ${reported}`
          : 'All matching feature events for this entity',
      filters: {
        ...filters,
        entity_type: entityType,
        entity_value: entityValue,
      },
      breadcrumb: entityValue,
    };
  }

  if (view === 'rarity-records') {
    const entityValue = row.entityValue || row.key;
    const entityType = row.entityType || filters.entity_type;
    const reported = row.occurrences ?? row.count;
    return {
      view: 'rarity-occurrences',
      title: entityValue,
      subtitle:
        reported != null
          ? `All matching feature events · UEBA rarity count: ${reported}`
          : 'All matching feature events for this entity',
      filters: {
        ...filters,
        entity_type: entityType,
        entity_value: entityValue,
      },
      breadcrumb: 'Occurrences',
    };
  }

  if (view === 'anomaly-breakdown') {
    return {
      view: 'anomaly-entities',
      title: row.detectorName || row.label,
      filters: {
        ...filters,
        detector_id: row.detectorId || row.key,
      },
      breadcrumb: row.detectorName || row.label,
    };
  }

  if (view === 'anomaly-entities') {
    return {
      view: 'anomaly-records',
      title: row.label || row.entityValue,
      filters: {
        ...filters,
        detector_id: filters.detector_id,
        entity_value: row.entityValue || row.key,
        entity_type: row.entityType || filters.entity_type,
      },
      breadcrumb: row.label || row.entityValue,
    };
  }

  if (view === 'risk-breakdown') {
    return {
      view: 'risk-entities',
      title: `${row.label} risk entities`,
      filters: { ...filters, risk_level: row.key },
      breadcrumb: String(row.label),
    };
  }

  if (view === 'risk-entities' || view === 'entity-risk-list') {
    return {
      view: 'risk-records',
      title: row.label || row.entityValue,
      filters: {
        entity_value: row.entityValue || row.key,
        entity_type: row.entityType || filters.entity_type,
      },
      breadcrumb: row.label || row.entityValue,
    };
  }

  if (view === 'baseline-list') {
    return {
      view: 'baseline-record',
      title: row.label || row.entityValue,
      filters: {
        ...filters,
        entity_value: row.entityValue || row.key,
      },
      breadcrumb: row.label || row.entityValue,
    };
  }

  if (view === 'detector-list') {
    return {
      view: 'anomaly-entities',
      title: row.detectorName || row.label,
      filters: { detector_id: row.detectorId || row.key },
      breadcrumb: row.detectorName || row.label,
    };
  }

  if (view === 'login-users') {
    return {
      view: 'login-records',
      title: row.label || row.key,
      filters: { username: row.key },
      breadcrumb: row.label || row.key,
    };
  }

  if (currentStep.clientView === 'incident-severity' && row.key) {
    return {
      clientView: 'incident-severity-detail',
      title: `${row.label} incidents`,
      filters: { severity: row.key },
      breadcrumb: row.label,
    };
  }

  if (currentStep.clientView === 'incident-aging' && row.key) {
    return {
      clientView: 'incident-aging-detail',
      title: `${row.label} bucket`,
      filters: { bucket: row.key },
      breadcrumb: row.label,
    };
  }

  return null;
}

export function buildKpiInsight(kpi) {
  const meta = getKpiById(kpi.id, KPI_DEFINITIONS);
  return {
    title: kpi.title,
    value: kpi.value,
    sub: kpi.sub,
    formula: meta?.formula ?? null,
    source: meta?.source ?? null,
  };
}

function mapIncidentRows(items, { drillable = true } = {}) {
  return (items || []).map((item) => ({
    id: item.key,
    key: item.key,
    label: item.label,
    count: item.count,
    docCount: item.count,
    drillable,
  }));
}

/** Client-side drill data from already-loaded dashboard metrics (tbSOAR / sidebar). */
export function buildClientDrillData(step, context = {}) {
  const { incidents, efficiency, incidentAging, incidentByStatus, incidentBySeverity } = context;

  if (step.clientView === 'incident-status') {
    const resolved = incidents?.incident_by_status?.resolved ?? 0;
    const unresolved = incidents?.incident_by_status?.unresolved ?? 0;
    return {
      rows: mapIncidentRows([
        { key: 'resolved', label: 'Resolved', count: resolved },
        { key: 'unresolved', label: 'Unresolved', count: unresolved },
      ], { drillable: false }),
      total: resolved + unresolved,
    };
  }

  if (step.clientView === 'incident-severity') {
    const sev = incidents?.incident_by_severity ?? incidentBySeverity ?? {};
    const levels = [
      { key: 'critical', label: 'Critical', count: sev.critical ?? 0 },
      { key: 'high', label: 'High', count: sev.high ?? 0 },
      { key: 'medium', label: 'Medium', count: sev.medium ?? 0 },
      { key: 'low', label: 'Low', count: sev.low ?? 0 },
    ];
    return { rows: mapIncidentRows(levels), total: levels.reduce((s, l) => s + l.count, 0) };
  }

  if (step.clientView === 'incident-severity-detail') {
    const severity = step.filters?.severity;
    return {
      insight: {
        title: `${severity} incidents`,
        sub: 'Incident detail requires tbSOAR integration for individual records.',
      },
      rows: [],
      total: incidents?.incident_by_severity?.[severity] ?? 0,
    };
  }

  if (step.clientView === 'incident-aging') {
    const aging = incidents?.incident_aging ?? incidentAging ?? {};
    const buckets = [
      { key: '0_5_hours', label: '30 min', count: aging['0_5_hours'] ?? 0 },
      { key: '1_hour', label: '1 hour', count: aging['1_hour'] ?? 0 },
      { key: '3_hours', label: '3 hours', count: aging['3_hours'] ?? 0 },
      { key: '6_hours', label: '6 hours', count: aging['6_hours'] ?? 0 },
      { key: '6_plus_hours', label: '6+ hours', count: aging['6_plus_hours'] ?? 0 },
    ];
    return { rows: mapIncidentRows(buckets), total: buckets.reduce((s, b) => s + b.count, 0) };
  }

  if (step.clientView === 'incident-aging-detail') {
    const bucket = step.filters?.bucket;
    const aging = incidents?.incident_aging ?? incidentAging ?? {};
    return {
      insight: {
        title: step.title,
        sub: 'Individual incident records are served by tbSOAR, not OpenSearch.',
      },
      rows: [],
      total: aging[bucket] ?? 0,
    };
  }

  if (step.clientView === 'incident-trend') {
    const trend = incidents?.incident_trend ?? [];
    return {
      rows: trend.map((row, index) => ({
        id: `trend-${index}`,
        key: row.period ?? String(index),
        label: row.period ?? `Period ${index + 1}`,
        count: row.incidents ?? 0,
        docCount: row.incidents ?? 0,
        drillable: false,
      })),
      total: trend.length,
    };
  }

  if (step.clientView === 'incident-distribution') {
    const distribution = incidents?.incident_distribution ?? [];
    return {
      rows: distribution.map((row, index) => ({
        id: `analyst-${index}`,
        key: row.analyst_name ?? String(index),
        label: row.analyst_name ?? 'Unknown',
        count: row.incident_count ?? 0,
        docCount: row.incident_count ?? 0,
        drillable: false,
      })),
      total: distribution.length,
    };
  }

  if (step.clientView === 'efficiency') {
    const human = efficiency?.human_intervention_required ?? efficiency?.human_intervention;
    return {
      insight: buildKpiInsight({ id: step.title, title: step.title }),
      rows: mapIncidentRows([
        {
          key: 'autonomous',
          label: 'Autonomous response rate',
          count: efficiency?.autonomous_response_rate?.rate ?? 0,
        },
        {
          key: 'playbook',
          label: 'Playbook success rate',
          count: efficiency?.playbook_automation_success_rate?.rate ?? 0,
        },
        {
          key: 'human',
          label: 'Human intervention rate',
          count: human?.rate ?? 0,
        },
        {
          key: 'mttr',
          label: 'AI-assisted MTTR (minutes)',
          count: efficiency?.ai_assisted_mttr?.mttr_minutes ?? 0,
        },
      ], { drillable: false }),
      total: 4,
    };
  }

  return { rows: [], total: 0 };
}
