import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  formatDecisionReason,
  formatLogTimestamp,
  getScanResultMeta,
  getFileReviewStatusLabel,
  getScanStatusMeta,
  isPendingAdminReview,
  isTransferCancelledByUser,
} from './fileActivityLogConstants';

export const FileReviewHeaderCells = (onReview) => [
  {
    key: 'timestamp',
    header: 'Submitted',
    flex: 0.8,
    renderCell: (row) => (
      <span className="whitespace-nowrap text-slate-600 dark:text-slate-400">
        {formatLogTimestamp(row?.row?.timestamp)}
      </span>
    ),
  },
  {
    key: 'fileName',
    header: 'File',
    flex: 1.2,
    renderCell: (row) => (
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-900 dark:text-white">
          {row?.row?.fileName || '-'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {row?.row?.fileSize || '-'}
          {row?.row?.sandboxScore != null ? ` · score ${row.row.sandboxScore}` : ''}
        </p>
      </div>
    ),
  },
  {
    key: 'user',
    header: 'User',
    flex: 0.8,
    renderCell: (row) => <span>{row?.row?.user || '-'}</span>,
  },
  {
    key: 'source',
    header: 'Source',
    flex: 1,
    renderCell: (row) => (
      <span className="truncate" title={row?.row?.source}>
        {row?.row?.source || '-'}
      </span>
    ),
  },
  {
    key: 'destination',
    header: 'Destination',
    flex: 1,
    renderCell: (row) => (
      <span className="truncate" title={row?.row?.destination}>
        {row?.row?.destination || '-'}
      </span>
    ),
  },
  {
    key: 'direction',
    header: 'Direction',
    flex: 0.7,
    renderCell: (row) => {
      const direction = row?.row?.direction;
      const inbound = direction === 'inbound';
      const outbound = direction === 'outbound';
      return (
        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
          {inbound ? <ArrowDown className="h-3.5 w-3.5 text-blue-500" /> : null}
          {outbound ? <ArrowUp className="h-3.5 w-3.5 text-violet-500" /> : null}
          {inbound ? 'Inbound' : outbound ? 'Outbound' : 'Unknown'}
        </span>
      );
    },
  },
  {
    key: 'scanResult',
    header: 'Result',
    flex: 0.9,
    renderCell: (row) => {
      const meta = getScanResultMeta(row?.row?.scanResult);
      const detail = row?.row?.threat || formatDecisionReason(row?.row?.reason);
      return (
        <div className="min-w-0">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}>
            {meta.label}
          </span>
          {detail ? (
            <p className="mt-1 max-w-[180px] truncate text-xs text-slate-500" title={detail}>
              {detail}
            </p>
          ) : null}
        </div>
      );
    },
  },
  {
    key: 'scanStatus',
    header: 'Status',
    flex: 0.8,
    renderCell: (row) => {
      const label = getFileReviewStatusLabel(row?.row);
      const meta = isTransferCancelledByUser(row?.row)
        ? {
          label,
          badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        }
        : getScanStatusMeta(row?.row?.scanStatus);
      return (
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}>
          {label}
        </span>
      );
    },
  },
  {
    key: 'review',
    header: 'Review',
    flex: 0.6,
    renderCell: (row) => (
      isPendingAdminReview(row?.row) ? (
        <button
          type="button"
          className="btn btn-primary px-2 py-1 text-xs"
          onClick={() => onReview?.(row?.row)}
        >
          Review
        </button>
      ) : (
        <span className="text-xs text-slate-500">
          {isTransferCancelledByUser(row?.row)
            ? 'Cancelled by user'
            : row?.row?.scanStatus === 'expired' || row?.row?.transferStatus === 'expired'
              ? 'Session closed'
              : (row?.row?.reviewedBy || '—')}
        </span>
      )
    ),
  },
];
