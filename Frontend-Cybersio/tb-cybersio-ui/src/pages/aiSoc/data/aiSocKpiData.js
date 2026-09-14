function formatEfficiencyPercent(rate) {
  if (rate == null || Number.isNaN(Number(rate))) return '—';
  return `${Number(rate).toFixed(1)}%`;
}

function formatMttrMinutes(minutes) {
  if (minutes == null || Number.isNaN(Number(minutes))) return '—';
  const value = Number(minutes);
  if (value < 60) {
    return Number.isInteger(value) ? `${value}m` : `${value.toFixed(1)}m`;
  }
  const hours = Math.floor(value / 60);
  const mins = Math.round(value % 60);
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatEfficiencySub(loading, hasData, text) {
  if (loading) return '…';
  if (!hasData) return '—';
  return text;
}

export function buildEfficiencySummaryCards(metrics, loading = false) {
  const placeholder = '…';
  const data = metrics || {};
  const autonomous = data.autonomous_response_rate;
  const playbook = data.playbook_automation_success_rate;
  const human = data.human_intervention_required ?? data.human_intervention;
  const mttr = data.ai_assisted_mttr;

  return [
    {
      id: 'autonomous-response-rate',
      title: 'Autonomous Response Rate',
      value: loading ? placeholder : formatEfficiencyPercent(autonomous?.rate),
      sub: formatEfficiencySub(
        loading,
        autonomous != null,
        `${autonomous?.automatic_incidents ?? 0} / ${autonomous?.total_incidents ?? 0} incidents`,
      ),
      icon: 'zap',
    accent: 'emerald',
  },
  {
      id: 'playbook-automation-success',
      title: 'Playbook Automation Success Rate',
      value: loading ? placeholder : formatEfficiencyPercent(playbook?.rate),
      sub: formatEfficiencySub(
        loading,
        playbook != null,
        `${playbook?.successful_runs ?? 0} / ${playbook?.total_runs ?? 0} runs`,
      ),
    icon: 'activity',
    accent: 'emerald',
  },
  {
      id: 'human-intervention-required',
      title: 'Human Intervention Required',
      value: loading ? placeholder : formatEfficiencyPercent(human?.rate),
      sub: formatEfficiencySub(
        loading,
        human != null,
        `${human?.manual_incidents ?? 0} / ${human?.total_incidents ?? 0} incidents`,
      ),
      icon: 'shield',
    accent: 'amber',
  },
    {
      id: 'ai-assisted-mttr',
      title: 'MTTR (minutes)',
      value: loading ? placeholder : formatMttrMinutes(mttr?.mttr_minutes),
      sub: formatEfficiencySub(
        loading,
        mttr != null,
        `${mttr?.resolved_incidents ?? 0} resolved incidents`,
      ),
      icon: 'clock',
      accent: 'sky',
    },
  ];
}

export function buildUebaKpis(uebaMetrics = {}, loading = false) {
  const placeholder = '…';
  const avg = uebaMetrics.rarity?.avgRarity;
  const rarityTotalHits = uebaMetrics.rarity?.totalHits;
  const rareCount = uebaMetrics.rareEvents?.count;

  const clickableCard = (id, title, data, subLabel) => ({
    id,
    title,
    value: loading ? placeholder : String(data?.count ?? '—'),
    sub: loading ? '…' : `click for ${subLabel}`,
    showTrend: false,
    clickable: true,
  });

  return [
    {
      id: 'avg-rarity-score',
      title: 'Average Rarity Score',
      value: loading ? placeholder : (avg != null ? Number(avg).toFixed(2) : '—'),
      sub: loading ? '…' : `click for breakdown · ${rarityTotalHits ?? 0} events`,
      showTrend: false,
      clickable: true,
    },
   
    clickableCard(
      'extremely-rare-events',
      'Extremely Rare Events',
      uebaMetrics.extremelyRare,
      'details',
    ),
    clickableCard('rare-users', 'Rare Users', uebaMetrics.rareUsers, 'user details'),
    clickableCard('rare-hosts', 'Rare Hosts', uebaMetrics.rareHosts, 'host details'),
    clickableCard('rare-processes', 'Rare Processes', uebaMetrics.rareProcesses, 'process details'),
    clickableCard('rare-ips', 'Rare IPs', uebaMetrics.rareIPs, 'IP details'),
  ];
}

export function buildDetectionKpis(detectionMetrics = {}, loading = false) {
  const placeholder = '…';
  const confidence = detectionMetrics.confidence;
  const efficiency = detectionMetrics.efficiency;
  const coverage = detectionMetrics.coverage;

  return [
    {
      id: 'ai-confidence-score',
      title: 'AI Confidence Score',
      value: loading
        ? placeholder
        : (confidence?.avgConfidence != null
          ? `${Number(confidence.avgConfidence).toFixed(1)}%`
          : '—'),
      sub: formatEfficiencySub(
        loading,
        confidence?.avgConfidence != null,
        `${confidence?.totalHits ?? 0} events · click for breakdown`,
      ),
      showTrend: false,
      clickable: true,
    },
    {
      id: 'detection-efficiency',
      title: 'Detection Efficiency',
      value: loading
        ? placeholder
        : (efficiency?.efficiency != null ? Number(efficiency.efficiency).toFixed(2) : '—'),
      sub: formatEfficiencySub(
        loading,
        efficiency?.efficiency != null,
        `${efficiency?.incidentCount ?? 0} high-conf / ${efficiency?.anomalyCount ?? 0} anomalies · click`,
      ),
      showTrend: false,
      clickable: true,
    },
    {
      id: 'detector-coverage',
      title: 'Detector Coverage',
      value: loading
        ? placeholder
        : (coverage?.coverage != null ? `${Number(coverage.coverage).toFixed(0)}%` : '—'),
      sub: formatEfficiencySub(
        loading,
        coverage?.coverage != null,
        `${coverage?.activeDetectors ?? 0} / ${coverage?.totalDetectors ?? 0} active · click for list`,
      ),
      showTrend: false,
      clickable: true,
    },
   
  ];
}

export const RISK_DISTRIBUTION_TIERS = [
  { key: 'critical', label: 'Critical', barClass: 'bg-rose-500', dotClass: 'bg-rose-500' },
  { key: 'high', label: 'High', barClass: 'bg-orange-500', dotClass: 'bg-orange-500' },
  { key: 'medium', label: 'Medium', barClass: 'bg-amber-500', dotClass: 'bg-amber-500' },
  { key: 'low', label: 'Low', barClass: 'bg-emerald-500', dotClass: 'bg-emerald-500' },
  { key: 'informational', label: 'Informational', barClass: 'bg-sky-500', dotClass: 'bg-sky-500' },
];

export function buildRiskKpis(riskMetrics = {}, loading = false) {
  const placeholder = '…';

  return [
    {
      id: 'top-risk-entities',
      title: 'Top Risk Entities',
      value: loading ? placeholder : String(riskMetrics.entities?.count ?? '—'),
      sub: loading ? '…' : 'click for entity details',
      showTrend: false,
      detailType: 'entities',
      clickable: true,
    },
    {
      id: 'top-risk-hosts',
      title: 'Top Risk Hosts',
      value: loading ? placeholder : String(riskMetrics.hosts?.count ?? '—'),
      sub: loading ? '…' : 'click for host breakdown',
      showTrend: false,
      detailType: 'buckets',
      clickable: true,
    },
    {
      id: 'top-risk-users',
      title: 'Top Risk Users',
      value: loading ? placeholder : String(riskMetrics.users?.count ?? '—'),
      sub: loading ? '…' : 'click for user breakdown',
      showTrend: false,
      detailType: 'buckets',
      clickable: true,
    },
    {
      id: 'top-risk-processes',
      title: 'Top Risk Processes',
      value: loading ? placeholder : String(riskMetrics.processes?.count ?? '—'),
      sub: loading ? '…' : 'click for process breakdown',
      showTrend: false,
      detailType: 'buckets',
      bucketLabel: 'process',
      clickable: true,
    },
  ];
}

export function buildBaselineAnomalyKpis(metrics = {}, loading = false) {
  const placeholder = '…';

  const clickableInsightCard = (id, title, data, sub) => ({
    id,
    title,
    value: loading ? placeholder : (data?.count != null ? String(data.count) : '—'),
    sub: loading ? '…' : sub,
    showTrend: false,
    clickable: true,
  });

  const clickableBucketCard = (id, title, data, subLabel, bucketLabel) => ({
    id,
    title,
    value: loading ? placeholder : String(data?.count ?? '—'),
    sub: loading ? '…' : `click for ${subLabel}`,
    showTrend: false,
    clickable: true,
    bucketLabel,
  });

  return [
    clickableInsightCard('host-baselines', 'Host Baselines', metrics.hostBaselines, 'click for host list'),
    clickableInsightCard('ip-baselines', 'IP Baselines', metrics.ipBaselines, 'click for IP list'),
    clickableInsightCard(
      'process-baselines',
      'Process Baselines',
      metrics.processBaselines,
      'click for process list',
    ),
    clickableInsightCard(
      'total-anomalies',
      'Total Anomalies Detected',
      metrics.totalAnomalies,
      'click for detector breakdown',
    ),
    {
      id: 'avg-anomaly-score',
      title: 'Average Anomaly Score',
      value: loading
        ? placeholder
        : (metrics.avgAnomalyScore?.avgScore != null
          ? Number(metrics.avgAnomalyScore.avgScore).toFixed(2)
          : '—'),
      sub: loading ? '…' : 'click for detector breakdown',
      showTrend: false,
      clickable: true,
    },
    clickableInsightCard(
      'high-confidence-anomalies',
      'High Confidence Anomalies',
      metrics.highConfidenceAnomalies,
      'click for breakdown',
    ),
    clickableBucketCard(
      'top-anomalous-users',
      'Top Anomalous Users',
      metrics.topAnomalousUsers,
      'user breakdown',
    ),
    clickableBucketCard(
      'top-anomalous-hosts',
      'Top Anomalous Hosts',
      metrics.topAnomalousHosts,
      'host breakdown',
    ),
    clickableBucketCard(
      'top-anomalous-processes',
      'Top Anomalous Processes',
      metrics.topAnomalousProcesses,
      'process breakdown',
      'process',
    ),
    clickableBucketCard(
      'unusual-login-attempt',
      'Unusual Login Attempt',
      metrics.loginAttempts,
      'login breakdown',
      'login',
    ),
  ];
}

export const INCIDENT_AGING_BUCKETS = [
  { key: '0_5_hours', label: '30 min' },
  { key: '1_hour', label: '1 hour' },
  { key: '3_hours', label: '3 hours' },
  { key: '6_hours', label: '6 hours' },
  { key: '6_plus_hours', label: '6+ hours' },
];

export const INCIDENT_SEVERITY_LEVELS = [
  { key: 'critical', label: 'Critical', barClass: 'bg-rose-500', dotClass: 'bg-rose-500' },
  { key: 'high', label: 'High', barClass: 'bg-orange-500', dotClass: 'bg-orange-500' },
  { key: 'medium', label: 'Medium', barClass: 'bg-amber-500', dotClass: 'bg-amber-500' },
  { key: 'low', label: 'Low', barClass: 'bg-emerald-500', dotClass: 'bg-emerald-500' },
];

export const INCIDENT_STATUS_LEVELS = [
  { key: 'new', label: 'New', barClass: 'bg-sky-500', dotClass: 'bg-sky-500' },
  { key: 'open', label: 'Open', barClass: 'bg-amber-500', dotClass: 'bg-amber-500' },
  { key: 'closed', label: 'Closed', barClass: 'bg-emerald-500', dotClass: 'bg-emerald-500' },
];

/** Incident metrics KPIs — backed by incidentsMetrics API. */
export const INCIDENT_KPI_DEFINITIONS = [
  { id: 'open-incident', title: 'Open Incidents' },
  { id: 'resolved-incident-count', title: 'Resolved Incidents' },
  { id: 'resolution-rate', title: 'Resolution Rate' },
 

];

export function buildIncidentKpis(incidents, loading = false) {
  const kpis = buildMergedKpis(INCIDENT_KPI_DEFINITIONS, { incidents, loading });
  const total = incidents?.resolution_rate?.total_incidents ?? 0;
  const resolved = incidents?.resolution_rate?.resolved_incidents ?? incidents?.resolved_incidents ?? 0;
  const topAnalyst = incidents?.incident_distribution?.[0];
  const trendLatest = incidents?.incident_trend?.at(-1)?.incidents ?? 0;

  const subs = {
    'open-incident': loading ? '…' : 'unresolved',
    'resolved-incident-count': loading ? '…' : `of ${total} total`,
    'resolution-rate': loading ? '…' : `${resolved} / ${total} resolved`,
    'incident-trend': loading ? '…' : `${trendLatest} incidents (latest)`,
    'incident-aging': loading ? '…' : 'open by age bucket',
    'incident-by-status': loading ? '…' : 'resolved / unresolved',
    'incident-by-severity': loading ? '…' : 'critical / high / med / low',
    'incident-distribution': loading ? '…' : topAnalyst ? `top: ${topAnalyst.analyst_name}` : '—',
  };

  return kpis.map((kpi) => ({
    ...kpi,
    sub: subs[kpi.id],
    clickable: true,
  }));
}

/** KPI metadata only — values come from APIs via buildMergedKpis(). */
export const KPI_DEFINITIONS = [
  { id: 'incident-aging', title: 'Incident Aging Analysis', source: 'tbSOAR', formula: 'Open incidents grouped by age bucket' },
  { id: 'incident-trend', title: 'Incident Trend', source: 'tbSOAR', formula: 'period_over_period(incident_count)' },
  { id: 'resolution-rate', title: 'Resolution Rate', source: 'tbSOAR', formula: 'resolved_incidents / total_incidents * 100' },
  { id: 'resolved-incident-count', title: 'Resolved Incident (Count)', source: 'tbSOAR', formula: 'COUNT(incidents WHERE status IN (Resolved, Close))' },
  { id: 'incident-distribution', title: 'Incident Distribution', source: 'tbSOAR', formula: 'incidents per analyst' },
  { id: 'autonomous-response-rate', title: 'Autonomous Response Rate', source: 'tbSOAR', formula: 'auto_responses / total_incidents * 100' },
  { id: 'playbook-automation-success', title: 'Playbook Automation Success Rate', source: 'tbSOAR', formula: 'successful_playbooks / total_playbooks * 100' },
  { id: 'human-intervention-required', title: 'Human Intervention Required', source: 'tbSOAR', formula: 'human_interventions / total_incidents * 100' },
  { id: 'ai-assisted-mttr', title: 'AI-assisted MTTR', source: 'tbSOAR + Astra AI', formula: 'AVG(resolve_time - detection_time) with AI assist' },
  { id: 'open-incident', title: 'Open Incident', source: 'tbSOAR', formula: 'COUNT(incidents WHERE status IN (Open, In Case, Pending))' },
  { id: 'incident-by-status', title: 'Incident by Status', source: 'tbSOAR', formula: 'Resolved+Close vs Open+In Case+Pending' },
  { id: 'incident-by-severity', title: 'Incident by Severity', source: 'tbSOAR', formula: 'COUNT by severity: Critical / High / Medium / Low' },
  { id: 'avg-rarity-score', title: 'Average Rarity Score', source: 'tbUEBA / Astra AI', formula: 'AVG(rarity_score)' },
  { id: 'rare-events-count', title: 'Rare Events Count', source: 'tbUEBA / Astra AI', formula: 'COUNT(events WHERE rarity_score > threshold)' },
  { id: 'extremely-rare-events', title: 'Extremely Rare Events', source: 'tbUEBA / Astra AI', formula: 'COUNT(events WHERE rarity_score > extreme_threshold)' },
  { id: 'rare-users', title: 'Rare Users', source: 'tbUEBA', formula: 'COUNT(DISTINCT users WHERE rarity_score > threshold)' },
  { id: 'rare-hosts', title: 'Rare Hosts', source: 'tbUEBA', formula: 'COUNT(DISTINCT hosts WHERE rarity_score > threshold)' },
  { id: 'rare-processes', title: 'Rare Processes', source: 'tbUEBA', formula: 'COUNT(DISTINCT processes WHERE rarity_score > threshold)' },
  { id: 'rare-ips', title: 'Rare IPs', source: 'tbUEBA', formula: 'COUNT(DISTINCT ips WHERE rarity_score > threshold)' },
  { id: 'host-baselines', title: 'Host Baselines', source: 'tbUEBA', formula: 'COUNT(learned host baselines)' },
  { id: 'ip-baselines', title: 'IP Baselines', source: 'tbUEBA', formula: 'COUNT(learned IP baselines)' },
  { id: 'process-baselines', title: 'Process Baselines', source: 'tbUEBA', formula: 'COUNT(learned process baselines)' },
  { id: 'total-anomalies-detected', title: 'Total Anomalies Detected', source: 'tbUEBA / Astra AI', formula: 'SUM(anomalies) over period' },
  { id: 'avg-anomaly-score', title: 'Average Anomaly Score', source: 'tbUEBA / Astra AI', formula: 'AVG(anomaly_score)' },
  { id: 'high-confidence-anomalies', title: 'High Confidence Anomalies', source: 'tbUEBA / Astra AI', formula: 'COUNT(anomalies WHERE confidence > threshold)' },
  { id: 'top-anomalous-users', title: 'Top Anomalous Users', source: 'tbUEBA', formula: 'TOP N users by anomaly score' },
  { id: 'top-anomalous-hosts', title: 'Top Anomalous Hosts', source: 'tbUEBA', formula: 'TOP N hosts by anomaly score' },
  { id: 'top-anomalous-processes', title: 'Top Anomalous Processes', source: 'tbUEBA', formula: 'TOP N processes by anomaly score' },
  { id: 'unusual-login-attempt', title: 'Unusual Login Attempt', source: 'tbUEBA', formula: 'COUNT(users with unusual login attempts)' },
  { id: 'risk-distribution', title: 'Risk Distribution', source: 'Astra AI', formula: 'Distribution of entities by risk tier' },
  { id: 'top-risk-users', title: 'Top Risk Users', source: 'tbUEBA + Astra AI', formula: 'TOP N users by risk score' },
  { id: 'top-risk-hosts', title: 'Top Risk Hosts', source: 'tbUEBA + Astra AI', formula: 'TOP N hosts by risk score' },
  { id: 'top-risk-processes', title: 'Top Risk Processes', source: 'tbUEBA + Astra AI', formula: 'TOP N processes by risk score' },
  { id: 'top-risk-entities', title: 'Top Risk Entities', source: 'Astra AI', formula: 'TOP N entities by composite risk score' },
  { id: 'detector-performance', title: 'Detector Performance', source: 'tbSIEM', formula: 'true_positives / (true_positives + false_negatives) * 100' },
  { id: 'detector-coverage', title: 'Detector Coverage', source: 'tbSIEM + Astra AI', formula: 'detected_threats / total_threats * 100' },
  { id: 'ai-confidence-score', title: 'AI Confidence Score', source: 'Astra AI', formula: 'AVG(model_confidence)' },
  { id: 'detection-efficiency', title: 'Detection Efficiency', source: 'tbSIEM + Astra AI', formula: 'true_positives / total_alerts * 100' },
  { id: 'top-tactics', title: 'Top Tactics', source: 'tbSIEM', formula: 'TOP N MITRE tactics by match count' },
  { id: 'top-7-rules-match', title: 'Top 7 Rules Match', source: 'tbSIEM', formula: 'SUM(matches) for top 7 detection rules' },
  { id: 'sca-status', title: 'SCA Status', source: 'tbSIEM', formula: 'compliant_checks / total_sca_checks * 100' },
];

export const NAV_TABS = [
  { id: 'all', label: 'All KPIs', count: KPI_DEFINITIONS.length },
];

export const KPI_CATEGORIES = [];

function calcIncidentTrend(trendRows) {
  if (!Array.isArray(trendRows) || trendRows.length === 0) {
    return { value: '0', numericValue: 0, trendDirection: 'up', trendPositive: true };
  }
  if (trendRows.length === 1) {
    const count = Number(trendRows[0]?.incidents) || 0;
    return { value: String(count), numericValue: count, trendDirection: 'up', trendPositive: false };
  }
  const prev = Number(trendRows[trendRows.length - 2]?.incidents) || 0;
  const last = Number(trendRows[trendRows.length - 1]?.incidents) || 0;
  const pct = prev === 0 ? (last > 0 ? 100 : 0) : ((last - prev) / prev) * 100;
  const rounded = Math.abs(pct);
  return {
    value: `${pct >= 0 ? '+' : '-'}${rounded.toFixed(1)}%`,
    numericValue: rounded,
    trendDirection: pct >= 0 ? 'up' : 'down',
    trendPositive: pct <= 0,
    trend: rounded,
    showTrend: true,
  };
}

function sumAgingBuckets(aging) {
  if (!aging || typeof aging !== 'object') return 0;
  return INCIDENT_AGING_BUCKETS.reduce(
    (sum, bucket) => sum + (Number(aging[bucket.key]) || 0),
    0,
  );
}

function emptyKpiValue(loading) {
  return {
    value: loading ? '…' : '—',
    numericValue: 0,
    showTrend: false,
  };
}

/**
 * Build KPI cards from definitions + live incident & efficiency API data.
 */
export function buildMergedKpis(definitions, { incidents, efficiency, loading = false } = {}) {
  const placeholder = '…';
  const valueResolvers = {
    'incident-aging': () => {
      const total = sumAgingBuckets(incidents?.incident_aging);
      return {
        value: loading ? placeholder : String(total),
        numericValue: total,
        showTrend: false,
      };
    },
    'incident-trend': () => {
      const trend = calcIncidentTrend(incidents?.incident_trend);
      return {
        value: loading ? placeholder : trend.value,
        numericValue: trend.numericValue,
        trendDirection: trend.trendDirection,
        trendPositive: trend.trendPositive,
        trend: trend.trend ?? 0,
        showTrend: trend.showTrend !== false,
      };
    },
    'resolution-rate': () => ({
      value: loading ? placeholder : formatEfficiencyPercent(incidents?.resolution_rate?.resolution_rate),
      numericValue: Number(incidents?.resolution_rate?.resolution_rate) || 0,
      showTrend: false,
    }),
    'resolved-incident-count': () => ({
      value: loading ? placeholder : String(incidents?.resolved_incidents ?? 0),
      numericValue: Number(incidents?.resolved_incidents) || 0,
      showTrend: false,
    }),
    'incident-distribution': () => {
      const top = incidents?.incident_distribution?.[0];
      const count = top?.incident_count ?? 0;
      return {
        value: loading ? placeholder : String(count),
        numericValue: Number(count) || 0,
        showTrend: false,
      };
    },
    'open-incident': () => ({
      value: loading ? placeholder : String(incidents?.incident_by_status?.unresolved ?? 0),
      numericValue: Number(incidents?.incident_by_status?.unresolved) || 0,
      showTrend: false,
    }),
    'incident-by-status': () => {
      const resolved = incidents?.incident_by_status?.resolved ?? 0;
      const unresolved = incidents?.incident_by_status?.unresolved ?? 0;
      return {
        value: loading ? placeholder : `${resolved} / ${unresolved}`,
        numericValue: Number(resolved) || 0,
        showTrend: false,
      };
    },
    'incident-by-severity': () => {
      const sev = incidents?.incident_by_severity ?? {};
      const critical = sev.critical ?? 0;
      const high = sev.high ?? 0;
      const medium = sev.medium ?? 0;
      const low = sev.low ?? 0;
      return {
        value: loading ? placeholder : `${critical} / ${high} / ${medium} / ${low}`,
        numericValue: critical + high + medium + low,
        showTrend: false,
      };
    },
    'autonomous-response-rate': () => ({
      value: loading ? placeholder : formatEfficiencyPercent(efficiency?.autonomous_response_rate?.rate),
      numericValue: Number(efficiency?.autonomous_response_rate?.rate) || 0,
      showTrend: false,
    }),
    'playbook-automation-success': () => ({
      value: loading ? placeholder : formatEfficiencyPercent(efficiency?.playbook_automation_success_rate?.rate),
      numericValue: Number(efficiency?.playbook_automation_success_rate?.rate) || 0,
      showTrend: false,
    }),
    'human-intervention-required': () => {
      const human =
        efficiency?.human_intervention_required ?? efficiency?.human_intervention;
      return {
        value: loading ? placeholder : formatEfficiencyPercent(human?.rate),
        numericValue: Number(human?.rate) || 0,
        showTrend: false,
      };
    },
    'ai-assisted-mttr': () => ({
      value: loading ? placeholder : formatMttrMinutes(efficiency?.ai_assisted_mttr?.mttr_minutes),
      numericValue: Number(efficiency?.ai_assisted_mttr?.mttr_minutes) || 0,
      showTrend: false,
    }),
  };

  return definitions.map((definition) => {
    const resolve = valueResolvers[definition.id];
    const values = resolve ? resolve() : emptyKpiValue(loading);
    return {
      ...definition,
      ...values,
      sparkColor: '#0d9488',
      categoryId: null,
      categoryTitle: null,
    };
  });
}

export function groupKpisByCategory(kpis, categoryMeta = {}) {
  const groups = new Map();

  kpis.forEach((item) => {
    if (!item.categoryId) return;
    if (!groups.has(item.categoryId)) {
      groups.set(item.categoryId, {
        id: item.categoryId,
        title: item.categoryTitle ?? item.categoryId,
        kpis: [],
        ...categoryMeta[item.categoryId],
      });
    }
    groups.get(item.categoryId).kpis.push(item);
  });

  return Array.from(groups.values());
}

export function getKpiById(kpiId, definitions = KPI_DEFINITIONS) {
  return definitions.find((k) => k.id === kpiId) ?? null;
}
