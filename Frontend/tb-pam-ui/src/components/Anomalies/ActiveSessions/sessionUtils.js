export const formatDuration = (seconds) => {
  if (seconds == null || Number.isNaN(Number(seconds))) return '—'
  const total = Number(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m`
  return `${total}s`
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

export const formatProtocol = (protocol) => {
  if (!protocol) return '—'
  return String(protocol).replace(/_/g, ' ').toUpperCase()
}

export const formatStatusLabel = (status) => {
  if (!status) return '—'
  return String(status).charAt(0).toUpperCase() + String(status).slice(1)
}

/** Risk bands relative to API high_risk_threshold (default 50). */
export const getRiskLevel = (score, threshold = 50) => {
  const value = Number(score) || 0
  const t = Number(threshold) || 50
  if (value >= t + 15) return 'critical'
  if (value >= t) return 'high'
  if (value >= t * 0.5) return 'medium'
  return 'low'
}

export const riskLevelLabel = (level) => {
  switch (level) {
    case 'critical':
      return 'Critical'
    case 'high':
      return 'High'
    case 'medium':
      return 'Medium'
    default:
      return 'Low'
  }
}

export const riskScoreRingClass = (score, threshold = 50) => {
  const level = getRiskLevel(score, threshold)
  switch (level) {
    case 'critical':
      return 'text-red-600 border-red-500 bg-red-50 dark:text-red-400 dark:border-red-500 dark:bg-red-500/15'
    case 'high':
      return 'text-orange-600 border-orange-500 bg-orange-50 dark:text-orange-400 dark:border-orange-500 dark:bg-orange-500/15'
    case 'medium':
      return 'text-amber-600 border-amber-500 bg-amber-50 dark:text-amber-400 dark:border-amber-500 dark:bg-amber-500/15'
    default:
      return 'text-green-600 border-green-500 bg-green-50 dark:text-green-400 dark:border-green-500 dark:bg-green-500/15'
  }
}

export const riskBadgeClass = (level) => {
  switch (level) {
    case 'critical':
      return 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
    case 'high':
      return 'bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30'
    case 'medium':
      return 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    default:
      return 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30'
  }
}

export const statusBadgeClass = (status = '') => {
  const normalized = String(status).toLowerCase()
  if (normalized === 'active') {
    return 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30'
  }
  return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30'
}

export const protocolBadgeClass = () =>
  'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'

export const SESSION_STATUS_FILTER_ALL = 'all'

export const SESSION_STATUS_OPTIONS = [
  { value: SESSION_STATUS_FILTER_ALL, label: 'all' },
  { value: 'active', label: 'active' },
  { value: 'ended', label: 'ended' },
]
