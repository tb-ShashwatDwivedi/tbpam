import { Link } from 'react-router-dom'
import { Clock, Monitor, ShieldAlert, TrendingUp, Zap } from 'lucide-react'
import { buildCoverageRows } from './overviewUtils'

const TYPE_ICONS = {
  frequent_session_reconnects: Zap,
  multiple_concurrent_sessions: Monitor,
  session_duration_exceeded: Clock,
  unauthorized_server_access: ShieldAlert,
  unusual_session_volume: TrendingUp,
}

export const DetectionCoverage = ({ byType, loading }) => {
  const rows = buildCoverageRows(byType || {})

  return (
    <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 h-full flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            Anomaly Detection Coverage
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Open hits by detector type
          </p>
        </div>
        <Link
          to="/pam/anomalies/configuration"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
        >
          Configure
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-12 rounded-lg bg-gray-50 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-slate-800">
          {rows.map((row) => {
            const Icon = TYPE_ICONS[row.type] || ShieldAlert
            return (
              <li key={row.type} className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <Icon size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                    {row.title}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    {row.fullTitle}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white tabular-nums">
                    {row.hits}
                  </p>
                  <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-gray-500">
                    hits
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
