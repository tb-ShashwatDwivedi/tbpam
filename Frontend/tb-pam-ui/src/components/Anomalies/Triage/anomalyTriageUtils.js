import {
  getAnomalyTitle,
  severityBadgeClass,
  formatSeverityLabel,
  formatActionLabel,
} from '../Configuration/anomalyConfigConstants'

export const ANOMALY_STATUS_FILTER_ALL = 'all'
export const ANOMALY_SEVERITY_FILTER_ALL = 'all'

export const ANOMALY_STATUS_OPTIONS = [
  { value: ANOMALY_STATUS_FILTER_ALL, label: 'all' },
  { value: 'open', label: 'open' },
  { value: 'acknowledged', label: 'acknowledged' },
  { value: 'resolved', label: 'resolved' },
  { value: 'action_taken', label: 'action taken' },
]

export const ANOMALY_SEVERITY_OPTIONS = [
  { value: ANOMALY_SEVERITY_FILTER_ALL, label: 'all' },
  { value: 'critical', label: 'critical' },
  { value: 'high', label: 'high' },
  { value: 'medium', label: 'medium' },
  { value: 'low', label: 'low' },
]

export const ANOMALY_TYPE_ORDER = [
  'frequent_session_reconnects',
  'multiple_concurrent_sessions',
  'session_duration_exceeded',
  'unauthorized_server_access',
  'unusual_session_volume',
]

export const DETECTION_METHOD_BY_TYPE = {
  frequent_session_reconnects:
    'Count session reconnect events per user within a rolling time window and compare against the configured threshold.',
  multiple_concurrent_sessions:
    'Track active privileged sessions per user and flag when concurrent sessions exceed the allowed limit.',
  session_duration_exceeded:
    'Monitor active session duration and compare against the configured maximum baseline.',
  unauthorized_server_access:
    'Match connection targets against the user authorized server list and flag unauthorized access attempts.',
  unusual_session_volume:
    'Analyze session start rate per user within a time window and compare against historical baseline.',
}

export const formatAnomalyType = (type) => getAnomalyTitle(type)

export const formatStatusLabel = (status) => {
  if (!status) return '—'
  return String(status).replace(/_/g, ' ')
}

export const statusBadgeClass = (status = '') => {
  switch (status) {
    case 'open':
      return 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
    case 'acknowledged':
      return 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    case 'resolved':
      return 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30'
    case 'action_taken':
      return 'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30'
  }
}

export const formatTimeAgo = (dateStr) => {
  if (!dateStr) return '—'
  const diffMs = Date.now() - new Date(dateStr).getTime()
  const minutes = Math.floor(diffMs / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export const formatDetectedAt = (dateStr) => {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleString()
}

export const getMetadataSummary = (metadata = {}) => {
  const parts = []
  if (metadata.observed != null) parts.push(`observed ${metadata.observed}`)
  if (metadata.threshold != null) parts.push(`threshold ${metadata.threshold}`)
  if (metadata.time_window_minutes != null) {
    parts.push(`${metadata.time_window_minutes} min window`)
  }
  return parts.length ? parts.join(' · ') : '—'
}

export { severityBadgeClass, formatSeverityLabel, formatActionLabel }
