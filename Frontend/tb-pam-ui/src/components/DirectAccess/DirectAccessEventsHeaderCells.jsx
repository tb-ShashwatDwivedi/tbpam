import { formatDirectAccessEventTime } from './directAccessFormatTime';
import { outcomeClass, outcomeLabel } from './directAccessOutcome';

const r = (cell) => cell?.row ?? cell;

export const DirectAccessEventsHeaderCells = (onView) => [
  {
    key: 'event_time',
    header: 'Event time',
    flex: 0.9,
    renderCell: (cell) => (
      <span className="whitespace-nowrap text-sm text-slate-600 dark:text-slate-400">
        {formatDirectAccessEventTime(r(cell))}
      </span>
    ),
  },
  {
    key: 'correlation_outcome',
    header: 'Outcome',
    flex: 0.75,
    renderCell: (cell) => {
      const o = r(cell)?.correlation_outcome;
      return <span className={`text-sm font-medium ${outcomeClass(o)}`}>{outcomeLabel(o)}</span>;
    },
  },
  {
    key: 'connection_name',
    header: 'Asset',
    flex: 0.75,
    renderCell: (cell) => {
      const row = r(cell);
      return row?.connection_name || row?.hostname || '—';
    },
  },
  {
    key: 'username',
    header: 'OS user',
    flex: 0.55,
    renderCell: (cell) => {
      const u = r(cell)?.username;
      return u ? String(u).replace(/\(uid=\d+\)/, '').trim() : '—';
    },
  },
  {
    key: 'source_client_ip',
    header: 'Source IP',
    flex: 0.65,
    renderCell: (cell) => (
      <span className="font-mono text-xs">{r(cell)?.source_client_ip || '—'}</span>
    ),
  },
  {
    key: 'auth_result',
    header: 'Auth',
    flex: 0.45,
    renderCell: (cell) => r(cell)?.auth_result || '—',
  },
  {
    key: 'view',
    header: '',
    flex: 0.4,
    renderCell: (cell) => {
      const row = r(cell);
      if (!row?.id) return null;
      return (
        <button
          type="button"
          className="text-xs text-sky-600 dark:text-sky-400 underline"
          onClick={(e) => {
            e.stopPropagation();
            onView?.(row);
          }}
        >
          View
        </button>
      );
    },
  },
];
