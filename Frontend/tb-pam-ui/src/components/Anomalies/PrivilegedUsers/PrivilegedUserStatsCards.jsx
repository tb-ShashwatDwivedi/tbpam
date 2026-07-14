import { KeyRound, Shield, ShieldCheck, Users } from 'lucide-react'

const StatCard = ({ label, value, icon: Icon, accent }) => (
  <div className="flex min-w-[160px] flex-1 items-center gap-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${accent.bg}`}>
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

export const PrivilegedUserStatsCards = ({ stats, loading }) => {
  if (loading) {
    return (
      <div className="flex flex-wrap gap-3 mb-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-20 min-w-[160px] flex-1 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 animate-pulse"
          />
        ))}
      </div>
    )
  }

  const total = stats?.total_accounts ?? 0
  const mfa = stats?.mfa_enabled ?? 0
  const threshold = stats?.clearance_threshold ?? 4

  return (
    <div className="flex flex-wrap gap-3 mb-6">
      <StatCard
        label="Total Accounts"
        value={total}
        icon={Users}
        accent={{
          bg: 'bg-blue-500/10',
          icon: 'text-blue-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
      <StatCard
        label="Active"
        value={stats?.active_accounts ?? 0}
        icon={ShieldCheck}
        accent={{
          bg: 'bg-green-500/10',
          icon: 'text-green-500',
          value: 'text-green-600 dark:text-green-400',
        }}
      />
      <StatCard
        label="MFA Enabled"
        value={`${mfa}/${total}`}
        icon={KeyRound}
        accent={{
          bg: 'bg-violet-500/10',
          icon: 'text-violet-500',
          value: 'text-gray-900 dark:text-white',
        }}
      />
      <StatCard
        label={`L${threshold}+ Clearance`}
        value={stats?.l4_plus_clearance ?? 0}
        icon={Shield}
        accent={{
          bg: 'bg-amber-500/10',
          icon: 'text-amber-500',
          value: 'text-amber-600 dark:text-amber-400',
        }}
      />
    </div>
  )
}
