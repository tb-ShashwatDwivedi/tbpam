import { Clock, Monitor, ShieldAlert, TrendingUp, Zap } from 'lucide-react'
import { ANOMALY_TYPE_ORDER } from './anomalyTriageUtils'
import { ANOMALY_TYPE_META } from '../Configuration/anomalyConfigConstants'

const TYPE_ICONS = {
  frequent_session_reconnects: Zap,
  multiple_concurrent_sessions: Monitor,
  session_duration_exceeded: Clock,
  unauthorized_server_access: ShieldAlert,
  unusual_session_volume: TrendingUp,
}

const TypeStatCard = ({ type, count , countOpen}) => {
  const meta = ANOMALY_TYPE_META[type] || { title: type }
  const Icon = TYPE_ICONS[type] || ShieldAlert
  const isClear = !count

  return (
    <div className="flex min-w-[200px] flex-1 max-w-[240px] flex-col rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          <Icon size={16} />
        </div>
        <span
          className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            isClear
              ? 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30'
              : 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
          }`}
        >
          {isClear ? 'clear' : `${countOpen} open`}
        </span>
      </div>
      <p className="text-sm font-medium text-gray-900 dark:text-white leading-snug line-clamp-2">
        {meta.title}
      </p>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{count} total</p>
    </div>
  )
}

export const AnomalyStatsCards = ({ stats, loading }) => {
  const byType = stats?.by_type || {}
  const byStatusOpenAndType = stats?.by_status_open_and_type || {}
  if (loading) {
    return (
      <div className="flex flex-wrap gap-3 mb-6">
        {ANOMALY_TYPE_ORDER.map((type) => (
          <div
            key={type}
            className="h-28 min-w-[200px] flex-1 max-w-[240px] rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 animate-pulse"
          />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap gap-3 mb-6">
      {ANOMALY_TYPE_ORDER.map((type) => (
        <TypeStatCard key={type} type={type} count={byType[type] ?? 0} countOpen={byStatusOpenAndType[type] ?? 0} />
      ))}
    </div>
  )
}
