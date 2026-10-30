import { Eye, Pencil, Trash2 } from 'lucide-react';
import { formatRequestDate } from '../../utils/requestAccessUtils';

const canShowDelete = (row, deleteAllStatuses) =>
  deleteAllStatuses ? Boolean(row?.id) : row?.status === 'pending';

export const RequestListHeaderCells = (
  statusLabel,
  statusBadgeClass,
  { showOwnerActions = false, onReview, onEdit, onDelete, deleteAllStatuses = false } = {}
) => [
    {
      key: 'id',
      header: 'REQUEST ID',
      renderCell: ({ row }) => (
        <button
          type="button"
          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
          onClick={(e) => {
            e.stopPropagation();
            onReview?.(row);
          }}
        >
          #{row?.id}
        </button>
      ),
    },
    {
      key: 'asset_name',
      header: 'ASSET',
      renderCell: ({ row }) => (
        <div>
          <p className="font-medium text-gray-900 dark:text-white">{row?.asset_name || '—'}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">ID: {row?.asset_id}</p>
        </div>
      ),
    },
    {
      key: 'username',
      header: 'USER',
      renderCell: ({ row }) => (
        <span className="text-sm text-gray-700 dark:text-gray-300">{row?.username || '—'}</span>
      ),
    },
    {
      key: 'description',
      header: 'JUSTIFICATION',
      renderCell: ({ row }) => (
        <p className="text-sm text-gray-700 dark:text-gray-300 max-w-xs truncate" title={row?.description}>
          {row?.description || '—'}
        </p>
      ),
    },
    {
      key: 'dates',
      header: 'ACCESS PERIOD',
      renderCell: ({ row }) => (
        <span className="text-sm text-gray-700 dark:text-gray-300">
          {formatRequestDate(row?.start_date)} — {formatRequestDate(row?.end_date)}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'PRIORITY',
      renderCell: ({ row }) => (
        <span className="capitalize text-sm text-gray-700 dark:text-gray-300">{row?.priority || '—'}</span>
      ),
    },
    {
      key: 'status',
      header: 'STATUS',
      renderCell: ({ row }) => (
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusBadgeClass(row?.effective_status ?? row?.status)}`}
        >
          {statusLabel(row?.effective_status ?? row?.status)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'ACTION',
      renderCell: ({ row }) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-sm text-blue-600 dark:text-blue-400 hover:underline"
            onClick={(e) => {
              e.stopPropagation();
              onReview?.(row);
            }}
          >
            <Eye className="h-4 w-4" />
            View
          </button>
          {/* {showOwnerActions && (
            <>
              <button
                type="button"
                className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                title="Edit request"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(row);
                }}
              >
                <Pencil className="h-4 w-4" />
              </button>
            </>
          )} */}
          {(onEdit || onDelete) && canShowDelete(row, deleteAllStatuses) && (
            <>
              {onEdit && (
                <button
                  type="button"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                  title="Edit request"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(row);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  title="Cancel request"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(row);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </>
          )}

        </div>
      ),
    },
  ];
