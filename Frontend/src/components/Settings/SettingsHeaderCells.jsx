import React from "react";

export function SettingsHeaderCells({
  selectedConnectionIds,
  onToggleSelection,
  currentPageRows,
  onSelectAll,
  selectAllChecked,
  selectAllIndeterminate,
}) {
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
        const id = row?.connection_id ?? row?.id;
        const checked = selectedConnectionIds.has(id);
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
      key: "connection_name",
      header: "Connection Name",
      flex: 1,
      renderCell: ({ row }) => (
        <span className="text-gray-900 dark:text-gray-100">
          {row?.connection_name ?? "—"}
        </span>
      ),
    },
    {
      key: "connection_type",
      header: "Connection Type",
      flex: 1,
      renderCell: ({ row }) => {
        const type = (row?.connection_type ?? "").toLowerCase();
        const badgeClass =
          type === "domain"
            ? "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
            : type === "vault"
            ? "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300"
            : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300";
        return (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize ${badgeClass}`}
          >
            {row?.connection_type ?? "—"}
          </span>
        );
      },
    },
  ];
}
