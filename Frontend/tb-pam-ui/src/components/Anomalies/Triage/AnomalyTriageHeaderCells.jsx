import { ChevronRight } from 'lucide-react'
import {
  formatAnomalyType,
  formatStatusLabel,
  formatSeverityLabel,
  formatTimeAgo,
  statusBadgeClass,
  severityBadgeClass,
} from './anomalyTriageUtils'

export const AnomalyTriageHeaderCells = (onView) => [
  {
    key: 'type',
    header: 'ANOMALY',
    flex: 1.5,
    renderCell: ({ row }) => (
      <div className="min-w-0 py-1">
        <p className="font-medium text-gray-900 dark:text-white truncate">
          {formatAnomalyType(row?.type)}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5" title={row?.description}>
          {row?.description || '—'}
        </p>
      </div>
    ),
  },
  {
    key: 'username',
    header: 'USER',
    flex: 0.7,
    renderCell: ({ row }) => (
      <span className="text-sm text-gray-700 dark:text-gray-300">
        {row?.username || '—'}
      </span>
    ),
  },
  {
    key: 'severity',
    header: 'SEVERITY',
    flex: 0.6,
    renderCell: ({ row }) => (
      <span
        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${severityBadgeClass(row?.severity)}`}
      >
        {formatSeverityLabel(row?.severity)}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'STATUS',
    flex: 0.7,
    renderCell: ({ row }) => (
      <span
        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${statusBadgeClass(row?.status)}`}
      >
        {formatStatusLabel(row?.status)}
      </span>
    ),
  },
  {
    key: 'detected_at',
    header: 'DETECTED',
    flex: 0.6,
    renderCell: ({ row }) => (
      <span className="text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">
        {formatTimeAgo(row?.detected_at)}
      </span>
    ),
  },
  {
    key: 'actions',
    header: 'ACTIONS',
    flex: 0.3,
    renderCell: ({ row }) => (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onView?.(row)
        }}
        className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
        aria-label="View anomaly details"
      >
        <ChevronRight size={18} />
      </button>
    ),
  },
]
