import { Activity, AlertTriangle, Monitor, Radio } from 'lucide-react'

const StatCard = ({ label, value, icon: Icon, accent }) => (
  <div className="flex min-w-[180px] flex-1 items-center gap-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${accent.bg}`}
    >
      <Icon size={18} className={accent.icon} />
    </div>
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </p>
      <p className={`text-2xl font-bold ${accent.value}`}>{value ?? '—'}</p>
    </div>
  </div>
)

export const SessionStatsCards = ({ stats, loading }) => {
  if (loading) {
    return (
      <div className="flex flex-wrap gap-3 mb-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-20 min-w-[180px] flex-1 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 animate-pulse"
          />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap gap-3 mb-6">
      <StatCard
        label="Active Sessions"
        value={stats?.active_sessions ?? 0}
        icon={Monitor}
        accent={{
          bg: 'bg-blue-500/10',
          icon: 'text-blue-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
      <StatCard
        label="High-Risk Sessions"
        value={stats?.high_risk_sessions ?? 0}
        icon={AlertTriangle}
        accent={{
          bg: 'bg-red-500/10',
          icon: 'text-red-500',
          value: 'text-red-600 dark:text-red-400',
        }}
      />
      <StatCard
        label="Avg Risk Score"
        value={stats?.avg_risk_score ?? 0}
        icon={Activity}
        accent={{
          bg: 'bg-amber-500/10',
          icon: 'text-amber-500',
          value: 'text-amber-600 dark:text-amber-400',
        }}
      />
      <StatCard
        label="Protocols"
        value={stats?.protocols ?? 0}
        icon={Radio}
        accent={{
          bg: 'bg-cyan-500/10',
          icon: 'text-cyan-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
    </div>
  )
}
