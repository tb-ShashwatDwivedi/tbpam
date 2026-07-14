export const formatTimeAgo = (dateStr) => {
  if (!dateStr) return '—'
  const diffMs = Date.now() - new Date(dateStr).getTime()
  if (Number.isNaN(diffMs)) return '—'
  const minutes = Math.floor(diffMs / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export const formatDuration = (seconds) => {
  if (seconds == null || Number.isNaN(Number(seconds))) return '—'
  const total = Number(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m`
  return `${total}s`
}

export const getInitials = (displayName, username) => {
  const source = (displayName || username || '?').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export const formatClearance = (level) => {
  if (level == null || level === '') return '—'
  return `L${level}`
}

export const formatRole = (role) => {
  if (!role) return '—'
  return String(role)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export const formatStatusLabel = (status) => {
  if (!status) return '—'
  return String(status).charAt(0).toUpperCase() + String(status).slice(1)
}

export const userStatusBadgeClass = (status = '') => {
  const normalized = String(status).toLowerCase()
  if (normalized === 'active') {
    return 'text-green-600 dark:text-green-400'
  }
  if (normalized === 'suspended') {
    return 'text-amber-600 dark:text-amber-400'
  }
  return 'text-slate-500 dark:text-slate-400'
}

export const userStatusPillClass = (status = '') => {
  const normalized = String(status).toLowerCase()
  if (normalized === 'active') {
    return 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30'
  }
  if (normalized === 'suspended') {
    return 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
  }
  return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30'
}

export const sessionStatusClass = (status = '') => {
  const normalized = String(status).toLowerCase()
  if (normalized === 'active') {
    return 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30'
  }
  if (normalized === 'terminated' || normalized === 'completed') {
    return 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
  }
  return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30'
}

export const severityBadgeClass = (severity = '') => {
  switch (String(severity).toLowerCase()) {
    case 'critical':
      return 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
    case 'high':
      return 'bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30'
    case 'medium':
      return 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    default:
      return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30'
  }
}

export const formatAnomalyType = (type) => {
  if (!type) return '—'
  return String(type).replace(/_/g, ' ')
}

export const formatProtocol = (protocol) => {
  if (!protocol) return '—'
  return String(protocol).replace(/_/g, ' ').toUpperCase()
}

export const countOpenAnomalies = (anomalies = []) =>
  (Array.isArray(anomalies) ? anomalies : []).filter(
    (a) => String(a?.status || '').toLowerCase() === 'open'
  ).length

export const countLiveSessions = (sessions = []) =>
  (Array.isArray(sessions) ? sessions : []).filter(
    (s) => String(s?.status || '').toLowerCase() === 'active'
  ).length

export const PAGE_SIZE = 10
