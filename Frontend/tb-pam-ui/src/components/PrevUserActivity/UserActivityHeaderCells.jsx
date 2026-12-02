import { Eye } from "lucide-react";

const actionBadgeClass = (action = "") => {
  const normalized = action.toUpperCase();
  if (normalized.startsWith("CREATE")) {
    return "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
  }
  if (normalized.startsWith("UPDATE")) {
    return "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
  }
  if (normalized.startsWith("DELETE")) {
    return "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
  }
  return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
};

const cleanTarget = (target) => {
  if (target === null || target === undefined) return "";
  return String(target).replace(/^\s*user\s*id\s*:\s*/i, "").trim();
};

const formatActionLabel = (action) =>
  action ? String(action).replace(/_/g, " ") : "—";

export const UserActivityHeaderCells = (onView) => { 
  return [
    {
      key: "user",
      header: "User",
      flex: 1,
      renderCell: (params) => (
        <span>{params?.row?.context?.performed_by || "—"}</span>
      ),
    },
    {
      key: "action",
      header: "Action",
      flex: 1,
      renderCell: (params) => {
        const action = params?.row?.context?.action;
        return (
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${actionBadgeClass(action)}`}
          >
            {formatActionLabel(action)}
          </span>
        );
      },
    },
    {
      key: "target",
      header: "Target",
      flex: 1.5,
      renderCell: (params) => {
        const target = cleanTarget(params?.row?.context?.target);
        return (
          <span className="truncate block max-w-xs" title={target}>
            {target || "—"}
          </span>
        );
      },
    },
    {
      key: "created_at",
      header: "Created At",
      flex: 1,
      renderCell: (params) => (
        <span>
          {params?.row?.created_at
            ? new Date(params.row.created_at).toLocaleString()
            : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Details",
      flex: 0.5,
      renderCell: (params) => (
        <button
          type="button"
          onClick={() => onView(params?.row)}
          className="text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 transition-colors"
          aria-label="View activity details"
        >
          <Eye size={18} />
        </button>
      ),
    },
  ];
};
