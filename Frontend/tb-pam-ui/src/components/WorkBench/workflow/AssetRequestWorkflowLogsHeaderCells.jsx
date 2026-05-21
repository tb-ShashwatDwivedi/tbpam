import { Eye } from 'lucide-react';
import { statusLabel, statusBadgeClass, formatRequestDateTime } from '../../../utils/requestAccessUtils';

const actionLabel = (action) => {
  if (!action) return '—';
  return String(action).replace(/_/g, ' ');
};

export const AssetRequestWorkflowLogsHeaderCells = (onViewLog) => [
  {
    key: 'request_id',
    header: 'REQUEST ID',
    renderCell: ({ row }) => (
      <span className="font-medium text-gray-900 dark:text-white">#{row?.request_id ?? '—'}</span>
    ),
  },
  {
    key: 'asset_name',
    header: 'ASSET',
    renderCell: ({ row }) => (
      <div>
        <p className="font-medium text-gray-900 dark:text-white">{row?.asset_name || '—'}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">ID {row?.asset_id ?? '—'}</p>
      </div>
    ),
  },
  {
    key: 'action',
    header: 'ACTION',
    renderCell: ({ row }) => (
      <span className="capitalize text-gray-800 dark:text-gray-200">{actionLabel(row?.action)}</span>
    ),
  },
  {
    key: 'status_change',
    header: 'STATUS',
    renderCell: ({ row }) => {
      if (row?.previous_status != null) {
        return (
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <span className={`inline-flex rounded-full px-2 py-0.5 font-medium ${statusBadgeClass(row.previous_status)}`}>
              {statusLabel(row.previous_status)}
            </span>
            <span className="text-gray-400">→</span>
            <span className={`inline-flex rounded-full px-2 py-0.5 font-medium ${statusBadgeClass(row.new_status)}`}>
              {statusLabel(row.new_status)}
            </span>
          </div>
        );
      }
      return (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(row?.new_status)}`}>
          {statusLabel(row?.new_status)}
        </span>
      );
    },
  },
  {
    key: 'created_at',
    header: 'WHEN',
    renderCell: ({ row }) => (
      <span className="text-gray-600 dark:text-gray-400 whitespace-nowrap text-sm">
        {formatRequestDateTime(row?.created_at)}
      </span>
    ),
  },
  {
    key: 'actions',
    header: 'VIEW',
    renderCell: ({ row }) => (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onViewLog?.(row);
        }}
        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
        title="View details"
        aria-label="View workflow log details"
      >
        <Eye className="h-4 w-4" />
      </button>
    ),
  },
];
