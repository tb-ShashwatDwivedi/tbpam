import { formatDirectAccessEventTime } from './directAccessFormatTime';
import { outcomeClass, outcomeLabel } from './directAccessOutcome';

const r = (cell) => cell?.row ?? cell;

/** Windows logon type label. auth_method already carries it (10 → rdp, 3 → network, …). */
const logonTypeLabel = (authMethod) => {
  const v = String(authMethod || '').trim();
  if (!v) return '—';
  const pretty = v.replace(/_/g, ' ');
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
};

/**
 * 4624 / 4625 derived from auth_result rather than by parsing raw_line: the list query truncates
 * raw_line to 128 chars, so a real JSON event never survives to be parsed in the table. The
 * parser maps 4624 → accepted and 4625 → failed, so this is exact. The detail modal does show
 * the full event.
 */
const eventIdOf = (row) => {
  if (row?.source_os && row.source_os !== 'windows') return null;
  if (row?.auth_result === 'accepted') return 4624;
  if (row?.auth_result === 'failed') return 4625;
  return null;
};

export const DirectAccessWindowsHeaderCells = (onView) => [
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
    flex: 0.7,
    renderCell: (cell) => {
      const u = r(cell)?.username;
      return u ? String(u) : '—';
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
    key: 'auth_method',
    header: 'Logon type',
    flex: 0.6,
    renderCell: (cell) => <span className="text-xs">{logonTypeLabel(r(cell)?.auth_method)}</span>,
  },
  {
    key: 'event_id',
    header: 'Event',
    flex: 0.35,
    renderCell: (cell) => {
      const id = eventIdOf(r(cell));
      return (
        <span className={`font-mono text-xs ${id === 4625 ? 'text-red-500' : 'text-slate-500'}`}>
          {id || '—'}
        </span>
      );
    },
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

export default DirectAccessWindowsHeaderCells;