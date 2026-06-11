import { Eye } from 'lucide-react';
import { statusLabel, statusBadgeClass, formatRequestDateTime } from '../../../utils/requestAccessUtils';

export const CommandLogsHeaderCells = (onViewLog) => [
  {
    key: 'id',
    header: 'REQUEST ID',
    renderCell: ({ row }) => (
      <span className="font-medium text-gray-900 dark:text-white">#{row?.id ?? '—'}</span>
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
    key: 'command',
    header: 'COMMAND',
    renderCell: ({ row }) => (
      <span className="font-mono text-sm text-gray-800 dark:text-gray-200">
        {row?.command || '—'}
      </span>
    ),
  },
  {
    key: 'username',
    header: 'REQUESTED BY',
    renderCell: ({ row }) => (
      <span className="text-gray-800 dark:text-gray-200">{row?.username || '—'}</span>
    ),
  },
  {
    key: 'status',
    header: 'STATUS',
    renderCell: ({ row }) => (
      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(row?.status)}`}>
        {statusLabel(row?.status)}
      </span>
    ),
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
    header: 'REVIEW',
    renderCell: ({ row }) => (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onViewLog?.(row);
        }}
        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
        title="Review request"
        aria-label="Review command request"
      >
        <Eye className="h-4 w-4" />
      </button>
    ),
  },
];
