import { Link, useNavigate } from 'react-router-dom'
import { Clock, Monitor, ShieldAlert, TrendingUp, Zap } from 'lucide-react'
import { formatSeverityLabel, severityBadgeClass } from '../Configuration/anomalyConfigConstants'
import { formatTimeAgo, getAnomalyShortTitle } from './overviewUtils'

const TYPE_ICONS = {
  frequent_session_reconnects: Zap,
  multiple_concurrent_sessions: Monitor,
  session_duration_exceeded: Clock,
  unauthorized_server_access: ShieldAlert,
  unusual_session_volume: TrendingUp,
}

const AnomalyRow = ({ anomaly, onOpen }) => {
  const Icon = TYPE_ICONS[anomaly.type] || ShieldAlert

  return (
    <button
      type="button"
      onClick={() => onOpen(anomaly)}
      className="w-full text-left flex items-start gap-3 px-1 py-3 border-b border-gray-100 dark:border-slate-800 last:border-0 hover:bg-gray-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 mt-0.5">
        <Icon size={15} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-gray-900 dark:text-white">
            {getAnomalyShortTitle(anomaly.type)}
          </span>
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${severityBadgeClass(anomaly.severity)}`}
          >
            {formatSeverityLabel(anomaly.severity)}
          </span>
        </div>
        <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 line-clamp-2">
          {anomaly.description || '—'}
        </p>
        <p className="mt-1.5 text-[11px] text-gray-400 dark:text-gray-500">
          {anomaly.username || '—'} · {formatTimeAgo(anomaly.detected_at)}
        </p>
      </div>
    </button>
  )
}

export const RecentAnomaliesPanel = ({ anomalies, loading }) => {
  const navigate = useNavigate()
  const list = Array.isArray(anomalies) ? anomalies : []

  return (
    <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 h-full flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-start gap-2 min-w-0">
          <Clock size={16} className="mt-0.5 text-gray-400 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
              Recent Anomalies
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Latest detections across all detectors
            </p>
          </div>
        </div>
        <Link
          to="/pam/anomalies/triage"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
        >
          Open triage
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2 mt-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 rounded-lg bg-gray-50 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
          No recent anomalies
        </p>
      ) : (
        <div className="mt-1 flex-1 overflow-y-auto max-h-[420px]">
          {list.map((anomaly) => (
            <AnomalyRow
              key={anomaly.id}
              anomaly={anomaly}
              onOpen={(row) => {
                if (row?.id) navigate(`/pam/anomalies/triage/${row.id}`)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
