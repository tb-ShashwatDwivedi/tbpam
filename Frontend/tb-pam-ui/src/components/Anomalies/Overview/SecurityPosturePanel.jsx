import { Activity, Clock, Monitor, Shield, ShieldAlert, Users } from 'lucide-react'
import {
  computePostureScore,
  postureStatusFromScore,
} from './overviewUtils'

const toneText = {
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  danger: 'text-red-600 dark:text-red-400',
}

const toneBar = {
  success: 'bg-cyan-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
}

const PostureRow = ({ icon: Icon, label, value }) => (
  <div className="flex items-center justify-between gap-3 py-2.5 border-b border-gray-100 dark:border-slate-800 last:border-0">
    <span className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 min-w-0">
      <Icon size={15} className="shrink-0 text-gray-400" />
      <span className="truncate">{label}</span>
    </span>
    <span className="text-sm font-medium text-gray-900 dark:text-white tabular-nums shrink-0">
      {value}
    </span>
  </div>
)

export const SecurityPosturePanel = ({ kpis, loading }) => {
  const activeUsers = Number(kpis?.active_users) || 0
  const totalUsers = Number(kpis?.total_users) || 0
  const servers = Number(kpis?.total_servers) || 0
  const live = Number(kpis?.active_sessions) || 0
  const open = Number(kpis?.open_anomalies) || 0
  const critical = Number(kpis?.critical_anomalies) || 0
  const score = computePostureScore(kpis || {})
  const status = postureStatusFromScore(score)

  return (
    <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 h-full flex flex-col">
      <div className="flex items-start gap-2 mb-3">
        <Shield size={16} className="mt-0.5 text-gray-400 shrink-0" />
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            Security Posture
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            tbPAM control summary
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2 flex-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-9 rounded-lg bg-gray-50 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="flex-1">
            <PostureRow
              icon={Users}
              label="Privileged users"
              value={
                totalUsers > 0
                  ? `${activeUsers}/${totalUsers} active`
                  : `${activeUsers} active`
              }
            />
            <PostureRow icon={Monitor} label="Monitored servers" value={servers} />
            <PostureRow icon={Activity} label="Live sessions" value={live} />
            <PostureRow icon={ShieldAlert} label="Open anomalies" value={open} />
            <PostureRow
              icon={Clock}
              label="Critical anomalies"
              value={critical}
            />
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm text-gray-600 dark:text-gray-300">
                Overall posture
              </span>
              <span className={`text-sm font-semibold ${toneText[status.tone]}`}>
                {status.label}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${toneBar[status.tone]}`}
                style={{ width: `${score}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Posture score {score}/100
              {critical > 0
                ? ` — ${critical} critical anomalies require attention.`
                : open > 0
                  ? ` — ${open} open anomalies require review.`
                  : ' — no critical issues.'}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
