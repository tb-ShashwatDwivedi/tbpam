import { Trash2, Edit } from "lucide-react";

export const HostHeaderCells = ({setIsOpen, setIsEdit, setHostId, onDeleteClick,  selectedConnectionIds,
  onToggleSelection,
  currentPageRows,
  onSelectAll,
  selectAllChecked,
  selectAllIndeterminate}) => {
    const handleSelectAllClick = (e) => {
      e.stopPropagation();
      onSelectAll();
    };
  return [
    {
      key: "select",
      header: (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={selectAllChecked}
            ref={(el) => el && (el.indeterminate = selectAllIndeterminate)}
            onChange={handleSelectAllClick}
            className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Select all</span>
        </div>
      ),
      width: 120,
      renderCell: ({ row }) => {        
        const id = row?.identifier ?? "";
        const checked = selectedConnectionIds?.has?.(id) || false;
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onToggleSelection(id)}
              className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500"
            />
          </div>
        );
      },
    },
    {
      key: "username",
      header: "Username",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.name}</span>
    },
    {
      key: "protocol",
      header: "Protocol",
      flex: 1,
      renderCell: (row) => {return <span>{row?.row?.protocol}</span>},
    },
    {
      key: "identifier",
      header: "identifier",
      flex: 1,
      renderCell: (row) => row?.row?.identifier,
    },
   
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => {
        return (
          <div className="flex gap-2">
            <Edit
              className="edit-table-icons"
              onClick={() => {
                setIsEdit(true);
                setIsOpen(true);
                setHostId(row?.row?.identifier);
              }}
            />
            <Trash2
              className="delete-table-icons"
              onClick={() => onDeleteClick(row?.row?.identifier, row?.row?.name)}
            />
          </div>
        );
      },
    },
  ];
};
