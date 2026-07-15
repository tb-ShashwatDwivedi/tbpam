import { Gauge, Monitor, ShieldAlert, Users } from 'lucide-react'
import { riskStatusLabel } from './overviewUtils'

const toneClass = {
  danger: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-400',
  success: 'text-emerald-600 dark:text-emerald-400',
  muted: 'text-gray-500 dark:text-gray-400',
}

const KpiCard = ({ label, value, icon: Icon, subtitle, subtitleTone = 'muted', accent }) => (
  <div className="flex min-w-[150px] flex-1 max-w-[340px] items-center gap-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5">
    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accent.bg}`}>
      <Icon size={16} className={accent.icon} />
    </div>
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 truncate">
        {label}
      </p>
      <p className={`text-xl font-bold tabular-nums leading-tight ${accent.value}`}>
        {value}
      </p>
      {subtitle ? (
        <p className={`text-[11px] font-medium truncate ${toneClass[subtitleTone] || toneClass.muted}`}>
          {subtitle}
        </p>
      ) : null}
    </div>
  </div>
)

export const OverviewKpiCards = ({ kpis, loading }) => {
  if (loading) {
    return (
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[68px] min-w-[150px] flex-1 max-w-[220px] rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 animate-pulse"
          />
        ))}
      </div>
    )
  }

  const activeSessions = Number(kpis?.active_sessions) || 0
  const openAnomalies = Number(kpis?.open_anomalies) || 0
  const critical = Number(kpis?.critical_anomalies) || 0
  const avgRisk = Number(kpis?.avg_session_risk) || 0
  const mfaPct = Number(kpis?.mfa_coverage_pct) || 0
  const activeUsers = Number(kpis?.active_users) || 0
  const totalUsers = Number(kpis?.total_users) || 0
  const riskMeta = riskStatusLabel(avgRisk)

  return (
    <div className="flex flex-wrap gap-2">
      <KpiCard
        label="Active Sessions"
        value={activeSessions}
        icon={Monitor}
        subtitle={activeSessions === 0 ? 'none live' : `${activeSessions} live`}
        subtitleTone={activeSessions > 0 ? 'warning' : 'muted'}
        accent={{
          bg: 'bg-blue-500/10',
          icon: 'text-blue-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
      <KpiCard
        label="Open Anomalies"
        value={openAnomalies}
        icon={ShieldAlert}
        subtitle={`${critical} critical`}
        subtitleTone={critical > 0 ? 'danger' : 'success'}
        accent={{
          bg: 'bg-red-500/10',
          icon: 'text-red-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
      <KpiCard
        label="Avg Session Risk"
        value={avgRisk}
        icon={Gauge}
        subtitle={riskMeta.label}
        subtitleTone={riskMeta.tone}
        accent={{
          bg: 'bg-amber-500/10',
          icon: 'text-amber-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
      <KpiCard
        label="MFA Coverage"
        value={`${mfaPct}%`}
        icon={Users}
        subtitle={
          totalUsers > 0
            ? `${activeUsers}/${totalUsers} users`
            : `${activeUsers} users`
        }
        subtitleTone={mfaPct >= 70 ? 'success' : 'muted'}
        accent={{
          bg: 'bg-violet-500/10',
          icon: 'text-violet-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
    </div>
  )
}
