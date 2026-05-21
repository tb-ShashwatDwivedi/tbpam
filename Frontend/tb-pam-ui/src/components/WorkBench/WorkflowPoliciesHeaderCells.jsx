import { Edit, Trash2 } from "lucide-react";

export const WorkflowPoliciesHeaderCells = (onEditClick, onDeleteClick) => {
  const renderBadge = (value) => {
    const palette = {
      high: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
      medium:
        "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
      low: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    };
    const text = value || "-";
    const cls =
      palette[(value || "").toLowerCase()] ||
      "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200";
    return (
      <span
        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${cls}`}
      >
        {text}
      </span>
    );
  };

  return [
    {
      key: "policyName",
      header: "Policy Name",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.policyName || "-"}</span>,
    },
    {
      key: "description",
      header: "Description",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.description || "-"}</span>,
    },
    {
      key: "commandPatterns",
      header: "Command Patterns",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.commandPatterns || "-"}</span>,
    },
    {
      key: "targetSystems",
      header: "Target Systems",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.targetSystems || "-"}</span>,
    },
    {
      key: "userGroups",
      header: "User Groups",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.userGroups || "-"}</span>,
    },
    {
      key: "timeoutMinutes",
      header: "Timeout (Min)",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.timeoutMinutes ?? "-"}</span>,
    },
    {
      key: "riskLevel",
      header: "Risk Level",
      flex: 1,
      renderCell: (row) => renderBadge(row?.row?.riskLevel),
    },
    {
      key: "workflowPath",
      header: "Workflow Path",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.workflowPath || "-"}</span>,
    },
    {
      key: "autoRejectOnTimeout",
      header: "Auto Reject",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.autoRejectOnTimeout ? "Yes" : "No"}</span>
      ),
    },
    {
      key: "allowNonCriticalDuringPending",
      header: "Allow Non Critical",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.allowNonCriticalDuringPending ? "Yes" : "No"}</span>
      ),
    },
    {
      key: "policyActive",
      header: "Policy Active",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.policyActive ? "Yes" : "No"}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => (
        <div className="flex gap-2">
          <Edit
            className="edit-table-icons"
            onClick={() => onEditClick(row?.row)}
          />
          <Trash2
            className="delete-table-icons"
            onClick={() => onDeleteClick(row?.row?.id)}
          />
        </div>
      ),
    },
  ];
};
