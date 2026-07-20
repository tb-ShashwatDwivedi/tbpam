import { Power } from 'lucide-react'
import {
  formatDuration,
  formatProtocol,
  formatStatusLabel,
  formatTimeAgo,
  getRiskLevel,
  protocolBadgeClass,
  riskBadgeClass,
  riskLevelLabel,
  riskScoreRingClass,
  statusBadgeClass,
} from './sessionUtils'

const RiskGauge = ({ score, threshold }) => (
  <div
    className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-bold ${riskScoreRingClass(score, threshold)}`}
    title={`Risk score: ${score ?? '—'} (threshold: ${threshold})`}
  >
    {score ?? '—'}
  </div>
)

export const ActiveSessionsHeaderCells = (onTerminate, riskThreshold = 50) => [
  {
    key: 'risk_score',
    header: 'RISK',
    flex: 0.4,
    renderCell: ({ row }) => (
      <RiskGauge score={row?.risk_score} threshold={riskThreshold} />
    ),
  },
  {
    key: 'user',
    header: 'USER',
    flex: 0.8,
    renderCell: ({ row }) => (
      <div className="py-1 min-w-0">
        <p className="font-medium text-gray-900 dark:text-white truncate">
          {row?.username || '—'}
        </p>
        {(row?.reconnect_count ?? 0) > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
            {row.reconnect_count} reconnect{row.reconnect_count === 1 ? '' : 's'}
          </p>
        )}
      </div>
    ),
  },
  {
    key: 'server',
    header: 'SERVER',
    flex: 1,
    renderCell: ({ row }) => (
      <div className="py-1 min-w-0">
        <p className="text-sm text-gray-900 dark:text-white truncate">
          {row?.server_name || '—'}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
          {row?.source_ip || '—'}
          {row?.source_device ? ` · ${row.source_device}` : ''}
        </p>
      </div>
    ),
  },
  {
    key: 'protocol',
    header: 'PROTOCOL',
    flex: 0.6,
    renderCell: ({ row }) => (
      <span
        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${protocolBadgeClass()}`}
      >
        {formatProtocol(row?.protocol)}
      </span>
    ),
  },
  {
    key: 'duration',
    header: 'DURATION',
    flex: 0.6,
    renderCell: ({ row }) => (
      <div className="py-1">
        <p className="text-sm text-gray-900 dark:text-white whitespace-nowrap">
          {formatDuration(row?.duration_seconds)}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap mt-0.5">
          {formatTimeAgo(row?.started_at)}
        </p>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'STATUS',
    flex: 0.6,
    renderCell: ({ row }) => {
      const riskLevel = getRiskLevel(row?.risk_score, riskThreshold)
      return (
        <div className="flex flex-col gap-1 py-1">
          <span
            className={`inline-flex w-fit rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${statusBadgeClass(row?.status)}`}
          >
            {formatStatusLabel(row?.status)}
          </span>
          <span
            className={`inline-flex w-fit rounded-full border px-2.5 py-0.5 text-xs font-medium ${riskBadgeClass(riskLevel)}`}
          >
            {riskLevelLabel(riskLevel)}
          </span>
        </div>
      )
    },
  },
  {
    key: 'actions',
    header: 'ACTION',
    flex: 0.5,
    renderCell: ({ row }) => {
      const isActive = String(row?.status || '').toLowerCase() === 'active'
      const isHighRisk = (Number(row?.risk_score) || 0) >= riskThreshold
      const canTerminate = isActive && isHighRisk
      const disabledReason = !isActive
        ? 'Session is not active'
        : `Available only for high-risk sessions (risk ≥ ${riskThreshold})`
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onTerminate?.(row)
          }}
          disabled={!canTerminate}
          title={canTerminate ? 'Terminate this session' : disabledReason}
          className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-red-600"
        >
          <Power size={12} />
          Terminate
        </button>
      )
    },
  },
]
