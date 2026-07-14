import { Loader, Mail, Server } from 'lucide-react'
import {
  countOpenAnomalies,
  formatAnomalyType,
  formatClearance,
  formatProtocol,
  formatRole,
  formatStatusLabel,
  formatTimeAgo,
  sessionStatusClass,
  severityBadgeClass,
  userStatusPillClass,
} from './privilegedUserUtils'

const MetaItem = ({ label, value }) => (
  <div>
    <p className="text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-0.5">
      {label}
    </p>
    <p className="text-sm font-medium text-gray-900 dark:text-white">{value}</p>
  </div>
)

export const PrivilegedUserDetail = ({ user, loading, error }) => {
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <Loader className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-6">
        <p className="text-sm text-red-600 dark:text-red-300 text-center">{error}</p>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-6">
        <p className="text-sm text-gray-400 dark:text-gray-500 text-center">
          Select a privileged account to view details
        </p>
      </div>
    )
  }

  const servers = Array.isArray(user.assigned_servers) ? user.assigned_servers : []
  const sessions = Array.isArray(user.sessions) ? user.sessions : []
  const anomalies = Array.isArray(user.anomalies) ? user.anomalies : []
  const openAnomalies = countOpenAnomalies(anomalies)

  return (
    <div className="h-full overflow-y-auto rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900">
      <div className="p-5 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white truncate">
              {user.display_name || user.username || '—'}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              {user.username || '—'}
              {user.role ? ` · ${formatRole(user.role)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              {formatClearance(user.clearance_level)}
            </span>
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${userStatusPillClass(user.status)}`}
            >
              {formatStatusLabel(user.status)}
            </span>
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                user.mfa_enabled
                  ? 'border-green-300 bg-green-50 text-green-700 dark:border-green-500/30 dark:bg-green-500/15 dark:text-green-300'
                  : 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-400'
              }`}
            >
              {user.mfa_enabled ? 'MFA on' : 'MFA off'}
            </span>
          </div>
        </div>

        {/* Meta row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-lg border border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800/40 p-4">
          <MetaItem label="Role" value={formatRole(user.role)} />
          <MetaItem label="Clearance" value={`Level ${user.clearance_level ?? '—'}`} />
          <MetaItem label="Last Login" value={formatTimeAgo(user.last_login_at)} />
          <MetaItem label="Open Anomalies" value={openAnomalies} />
        </div>

        {user.email && (
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <Mail size={14} className="shrink-0" />
            <span className="truncate">{user.email}</span>
          </div>
        )}

        {/* Server Access */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Server Access ({servers.length})
            </h3>
          </div>
          {servers.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 py-4 text-center rounded-lg border border-dashed border-gray-200 dark:border-slate-700">
              No servers assigned
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {servers.map((server) => (
                <div
                  key={server.id || server.server_id}
                  className="flex items-start gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-2.5"
                >
                  <Server size={14} className="text-gray-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                      {server.hostname || `Server ${server.server_id}` || '—'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      ID {server.server_id ?? '—'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Sessions */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">
            Recent Sessions ({sessions.length})
          </h3>
          {sessions.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 py-4 text-center rounded-lg border border-dashed border-gray-200 dark:border-slate-700">
              No recent sessions
            </p>
          ) : (
            <div className="rounded-lg border border-gray-200 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-800 overflow-hidden">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                      {formatProtocol(session.protocol)}{' '}
                      {session.server_name || '—'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {formatTimeAgo(session.started_at)}
                      {session.source_ip ? ` · ${session.source_ip}` : ''}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${sessionStatusClass(session.status)}`}
                  >
                    {formatStatusLabel(session.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Anomalies */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">
            Anomalies ({anomalies.length})
          </h3>
          {anomalies.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 py-4 text-center rounded-lg border border-dashed border-gray-200 dark:border-slate-700">
              No anomalies for this user
            </p>
          ) : (
            <div className="rounded-lg border border-gray-200 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-800 overflow-hidden">
              {anomalies.map((anomaly) => (
                <div key={anomaly.id} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <p className="text-sm font-medium text-gray-900 dark:text-white capitalize">
                      {formatAnomalyType(anomaly.type)}
                    </p>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${severityBadgeClass(anomaly.severity)}`}
                    >
                      {anomaly.severity || '—'}
                    </span>
                    <span className="inline-flex rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-400">
                      {formatStatusLabel(anomaly.status)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                    {anomaly.description || '—'}
                  </p>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                    Detected {formatTimeAgo(anomaly.detected_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
