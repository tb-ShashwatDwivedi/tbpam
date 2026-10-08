const r = (cell) => cell?.row ?? cell;

const formatType = (t) => String(t || '').replace(/_/g, ' ');

export const DirectAccessFindingsHeaderCells = () => [
  {
    key: 'detected_at',
    header: 'Detected',
    flex: 0.9,
    renderCell: (cell) => {
      const t = r(cell)?.detected_at;
      return (
        <span className="whitespace-nowrap text-sm text-slate-600 dark:text-slate-400">
          {t ? new Date(t).toLocaleString() : '—'}
        </span>
      );
    },
  },
  {
    key: 'finding_type',
    header: 'Type',
    flex: 0.8,
    renderCell: (cell) => formatType(r(cell)?.finding_type),
  },
  {
    key: 'severity',
    header: 'Severity',
    flex: 0.5,
    renderCell: (cell) => r(cell)?.severity || '—',
  },
  {
    key: 'connection_name',
    header: 'Asset',
    flex: 0.8,
    renderCell: (cell) => {
      const row = r(cell);
      return row?.connection_name || row?.hostname || '—';
    },
  },
  {
    key: 'username',
    header: 'OS user',
    flex: 0.6,
    renderCell: (cell) => r(cell)?.username || '—',
  },
  {
    key: 'source_client_ip',
    header: 'Source IP',
    flex: 0.7,
    renderCell: (cell) => (
      <span className="font-mono text-xs">{r(cell)?.source_client_ip || '—'}</span>
    ),
  },
  {
    key: 'reason_code',
    header: 'Reason',
    flex: 1,
    renderCell: (cell) => r(cell)?.reason_code || '—',
  },
  {
    key: 'status',
    header: 'Status',
    flex: 0.5,
    renderCell: (cell) => r(cell)?.status || '—',
  },
];
