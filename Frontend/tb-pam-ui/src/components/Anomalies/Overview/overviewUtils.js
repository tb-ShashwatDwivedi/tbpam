import { ANOMALY_TYPE_META } from '../Configuration/anomalyConfigConstants'
import { formatTimeAgo } from '../Triage/anomalyTriageUtils'

export const ANOMALY_TYPE_ORDER = [
  'frequent_session_reconnects',
  'multiple_concurrent_sessions',
  'session_duration_exceeded',
  'unauthorized_server_access',
  'unusual_session_volume',
]

export const ANOMALY_TYPE_SHORT = {
  frequent_session_reconnects: 'Frequent Reconnects',
  multiple_concurrent_sessions: 'Concurrent Sessions',
  session_duration_exceeded: 'Session Duration',
  unauthorized_server_access: 'Unauthorized Access',
  unusual_session_volume: 'Unusual Volume',
}

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low']

export const SEVERITY_COLORS = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#22d3ee',
}

export const getAnomalyShortTitle = (type) =>
  ANOMALY_TYPE_SHORT[type] || ANOMALY_TYPE_META[type]?.title || type

export const formatHourLabel = (iso) => {
  if (!iso) return ''
  const date = new Date(iso)
  const h = date.getHours()
  return `${h === 0 ? 24 : h}h`
}

export const formatSessionTooltipTime = (iso) => {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export const buildSessionChartRows = (sessions = []) =>
  (Array.isArray(sessions) ? sessions : []).map((item) => ({
    hour: item.hour,
    label: formatHourLabel(item.hour),
    tooltip: formatSessionTooltipTime(item.hour),
    count: Number(item.count) || 0,
  }))

export const buildSeverityChartData = (bySeverity = {}) => {
  const rows = SEVERITY_ORDER.map((key) => ({
    key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    value: Number(bySeverity[key]) || 0,
    color: SEVERITY_COLORS[key],
  })).filter((row) => row.value > 0)

  const total = rows.reduce((sum, row) => sum + row.value, 0)
  return { rows, total }
}

export const buildCoverageRows = (byType = {}) =>
  ANOMALY_TYPE_ORDER.map((type) => ({
    type,
    title: getAnomalyShortTitle(type),
    fullTitle: ANOMALY_TYPE_META[type]?.title || type,
    hits: Number(byType[type]) || 0,
  }))

export const riskStatusLabel = (risk) => {
  const value = Number(risk) || 0
  if (value >= 75) return { label: 'elevated', tone: 'danger' }
  if (value >= 40) return { label: 'moderate', tone: 'warning' }
  return { label: 'normal', tone: 'success' }
}

export const computePostureScore = (kpis = {}) => {
  const critical = Number(kpis.critical_anomalies) || 0
  const open = Number(kpis.open_anomalies) || 0
  const mfa = Number(kpis.mfa_coverage_pct) || 0
  const risk = Number(kpis.avg_session_risk) || 0

  const openPenalty = Math.min(open, 100) * 0.15
  const criticalPenalty = critical * 8
  const riskPenalty = Math.min(risk, 100) * 0.2
  const mfaBonus = mfa * 0.1

  const raw = 100 - openPenalty - criticalPenalty - riskPenalty + mfaBonus
  return Math.min(100, Math.max(0, Math.round(raw)))
}

export const postureStatusFromScore = (score) => {
  if (score >= 75) return { label: 'Healthy', tone: 'success' }
  if (score >= 50) return { label: 'At risk', tone: 'warning' }
  return { label: 'Critical', tone: 'danger' }
}

export { formatTimeAgo }
