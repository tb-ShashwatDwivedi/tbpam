import { Trash2, Edit, Play } from "lucide-react"

export const ScriptManagerHeaderCells = (openEditModal, onDeleteClick, onRunClick) => {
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
      flex: 1,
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
      key: 'username',
      header: 'Created By',
      flex: 1,
      renderCell: (row) => <span className="whitespace-normal">{row?.row?.username || "-"}</span>
    },
    {
      key: 'created_at',
      header: 'Created At',
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-xs text-gray-500 dark:text-gray-400">
          {row?.row?.created_at ? new Date(row.row.created_at).toLocaleString() : "-"}
        </span>
      )
    },
    {
      key: 'execution_count',
      header: 'Runs',
      flex: 0.5,
      renderCell: (row) => (
        <span className="font-mono text-xs">{row?.row?.execution_count ?? "-"}</span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      flex: 1,
      renderCell: (row) => (
        <div className="flex gap-2" onClick={e => e.stopPropagation()}>
          <Play
            className="edit-table-icons"
            onClick={(e) => { e.stopPropagation(); onRunClick(row?.row); }}
          />
          <Edit
            className="edit-table-icons"
            onClick={(e) => { e.stopPropagation(); openEditModal(row?.row); }}
          />
          <Trash2
            className="delete-table-icons"
            onClick={(e) => { e.stopPropagation(); onDeleteClick(row?.row); }}
          />
        </div>
      )
    },
  ]
}