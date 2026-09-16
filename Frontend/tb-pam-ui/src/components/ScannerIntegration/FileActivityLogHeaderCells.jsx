import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatLogTimestamp, getActionMeta, getScanResultMeta } from './fileActivityLogConstants';

const StatusBadge = ({ dotClass, badgeClass, label }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeClass}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
    {label}
  </span>
);

export const FileActivityLogHeaderCells = () => [
  {
    key: 'timestamp',
    header: 'Timestamp',
    flex: 0.7,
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
    flex: 0.8,
    renderCell: (row) => {
      const inbound = row?.row?.direction === 'inbound';
      return (
        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
          {inbound ? (
            <ArrowDown className="h-3.5 w-3.5 text-blue-500" />
          ) : (
            <ArrowUp className="h-3.5 w-3.5 text-violet-500" />
          )}
          {inbound ? 'Inbound' : 'Outbound'}
        </span>
      );
    },
  },
  {
    key: 'scanner',
    header: 'Scanner',
    flex: 1.1,
    renderCell: (row) => (
      <span className="truncate" title={row?.row?.scanner}>
        {row?.row?.scanner || '-'}
      </span>
    ),
  },
  {
    key: 'scanResult',
    header: 'Result',
    flex: 0.9,
    renderCell: (row) => {
      const meta = getScanResultMeta(row?.row?.scanResult);
      return <StatusBadge {...meta} label={meta.label} />;
    },
  },
  {
    key: 'action',
    header: 'Action',
    flex: 0.8,
    renderCell: (row) => {
      const meta = getActionMeta(row?.row?.action);
      return (
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}>
          {meta.label}
        </span>
      );
    },
  },
];
