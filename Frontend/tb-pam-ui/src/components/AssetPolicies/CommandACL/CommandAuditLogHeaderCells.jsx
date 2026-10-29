function getStatusBadge(status) {
  const lower = (status || "").toLowerCase();
  if (lower === "executed") {
    return " text-green-500 bg-transparent";
  }
  if (lower === "denied" || lower === "blocked") {
    return " text-red-400 bg-transparent";
  }
  if (lower === "allowed") {
    return " text-emerald-400 bg-transparent";
  }
  return " text-slate-400 bg-transparent";
}

function getTypeBadge(type) {
  const lower = (type || "").toLowerCase();
  if (lower === "dangerous") {
    return " text-orange-400 bg-transparent";
  }
  if (lower === "restricted") {
    return " text-red-400 bg-transparent";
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
      key: "type",
      header: "Type",
      flex: 1,
      renderCell: (row) => {
        const logType = row?.row?.type ?? "";
        const display = logType ? `${logType}` : "-";
        return (
          <span
            className={`text-xs whitespace-normal capitalize ${getTypeBadge(logType)}`}
          >
            {display}
          </span>
        );
      },
    },
    {
      key: "command_status",
      header: "Status",
      flex: 1,
      renderCell: (row) => {
        const status = row?.row?.command_status ?? "";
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
      renderCell: (row) => {
        const path = row?.row?.execution_path;
        if (!path || path === "unknown") {
          return <span className="text-xs text-slate-500">-</span>;
        }
        return (
          <span
            className="text-xs font-mono break-all whitespace-normal text-slate-200"
            title={path}
          >
            {path}
          </span>
        );
      },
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
