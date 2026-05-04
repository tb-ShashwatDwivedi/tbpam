import { Eye } from "lucide-react"

const formatLocalDateTime = (isoString) => {
  if (!isoString) return "-";
  return new Date(isoString).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, // explicitly use browser's detected timezone
  });
};

export const ScriptHistoryHeaderCells = (onViewClick) => {
  return [
    {
      key: 'script_name',
      header: 'Script Name',
      flex: 1.5,
      renderCell: (row) => (
        <div className="flex flex-col">
          <span className="font-medium text-gray-800 dark:text-gray-100 whitespace-normal">
            {row?.row?.script_name || "-"}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-normal">
            {row?.row?.description || ""}
          </span>
        </div>
      )
    },
    {
      key: 'type',
      header: 'Type',
      flex: 0.8,
      renderCell: (row) => <span className="whitespace-normal">{row?.row?.type || "-"}</span>
    },
    {
      key: 'tags',
      header: 'Tags',
      flex: 1.5,
      renderCell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row?.row?.tags?.length
            ? row.row.tags.map(tag => (
              <span key={tag} className="px-1.5 py-0.5 text-xs rounded bg-gray-300 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                {tag}
              </span>
            ))
            : <span className="text-black dark:text-white text-2xl">-</span>}
        </div>
      )
    },
    {
      key: "asset_name",
      header: 'Asset',
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal font-mono text-xs text-gray-600 dark:text-gray-400">
          {row?.row?.asset_name || "-"}
        </span>
      )
    },
    {
      key: 'host',
      header: 'Host',
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal font-mono text-xs text-gray-600 dark:text-gray-400">
          {row?.row?.host || "-"}
        </span>
      )
    },
    {
      key: 'initiated_by',
      header: 'Initiated By',
      flex: 1,
      renderCell: (row) => <span className="whitespace-normal">{row?.row?.initiated_by || "-"}</span>
    },
    {
      key: 'status',
      header: 'Status',
      flex: 0.8,
      renderCell: (row) => {
        const status = row?.row?.status;
        const isSuccess = status === 'success';
        return (
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${isSuccess
            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
            : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
            }`}>
            {status || "-"}
          </span>
        );
      }
    },
    {
      key: 'duration',
      header: 'Duration',
      flex: 0.7,
      renderCell: (row) => (
        <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
          {row?.row?.duration != null ? `${row.row.duration}s` : "-"}
        </span>
      )
    },
    {
      key: 'executed_at',
      header: 'Executed At',
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-xs text-gray-500 dark:text-gray-400">
          {formatLocalDateTime(row?.row?.executed_at)}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      flex: 0.5,
      renderCell: (row) => (
        <div className="flex gap-2" onClick={e => e.stopPropagation()}>
          <Eye
            className="edit-table-icons"
            onClick={(e) => { e.stopPropagation(); onViewClick(row?.row); }}
          />
        </div>
      )
    },
  ]
}