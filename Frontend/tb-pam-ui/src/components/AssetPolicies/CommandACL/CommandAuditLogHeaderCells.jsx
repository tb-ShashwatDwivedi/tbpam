function getStatusBadge(status) {
  const lower = (status || "").toLowerCase();
  if (lower === "executed") {
    return " text-green-300 bg-transparent";
  }
  if (lower === "denied" || lower === "blocked" || lower === "restricted") {
    return " text-red-400 bg-transparent";
  }
  if (lower === "allowed") {
    return " text-emerald-400 bg-transparent";
  }
  return " text-slate-400 bg-transparent";
}

export const CommandAuditLogHeaderCells = () => {
  return [
    {
      key: "timestamp",
      header: "Time",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.timestamp
            ? new Date(row.row.timestamp).toLocaleString()
            : "-"}
        </span>
      ),
    },
    {
      key: "username",
      header: "User",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.username ?? "-"}
        </span>
      ),
    },
    {
      key: "asset_ip",
      header: "Asset / IP",
      flex: 1,
      renderCell: (row) => (
        <span className="text-sm whitespace-normal">
          {row?.row?.asset_ip ?? "-"}
        </span>
      ),
    },
    {
      key: "command",
      header: "Command",
      flex: 1,
      renderCell: (row) => (
        <code className="text-xs bg-slate-800 px-2 py-1 rounded text-cyan-400 whitespace-normal">
          {row?.row?.command ?? "-"}
        </code>
      ),
    },
    {
      key: "command_status",
      header: "Status",
      flex: 1,
      renderCell: (row) => {
        const status = row?.row?.type ?? "";
        const display = status ? `${status}` : "-";
        return (
          <span
            className={`text-xs whitespace-normal ${getStatusBadge(status)}`}
          >
            {display}
          </span>
        );
      },
    },
    {
      key: "execution_path",
      header: "Execution Path",
      flex: 1,
      renderCell: (row) => (
        <span className="text-xs whitespace-normal">
          {row?.row?.execution_path ?? "-"}
        </span>
      ),
    },
    {
      key: "created_at",
      header: "Created At",
      flex: 1,
      renderCell: (row) => (
        <span className="text-sm whitespace-normal">
          {row?.row?.created_at
            ? new Date(row.row.created_at).toLocaleString()
            : "-"}
        </span>
      ),
    },
  ];
};
