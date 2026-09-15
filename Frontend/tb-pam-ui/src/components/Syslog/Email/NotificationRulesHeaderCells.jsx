import { Eye, Pencil, Trash2 } from "lucide-react";
import { EVENT_TYPE_LABELS } from "./notificationRuleConstants";

const PRIORITY_LABELS = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const NotificationRulesHeaderCells = (onViewRule, onEditRule, onDeleteRule) => [
  {
    key: "rule_name",
    header: "Rule Name",
    flex: 1,
    renderCell: ({ row }) => (
      <span className="text-gray-900 dark:text-gray-100">
        {row?.rule_name ?? "-"}
      </span>
    ),
  },
  {
    key: "event_type",
    header: "Event Type",
    flex: 1,
    renderCell: ({ row }) => {
      const type = row?.event_type;
      const label = EVENT_TYPE_LABELS[type] || type || "-";
      return (
        <span className="text-gray-900 dark:text-gray-100 whitespace-nowrap">
          {label}
        </span>
      );
    },
  },
  {
    key: "priority",
    header: "Priority",
    flex: 1,
    renderCell: ({ row }) => {
      const raw = (row?.priority || "high").toLowerCase();
      const label = PRIORITY_LABELS[raw] || raw;
      const badgeClass =
        raw === "high"
          ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
          : raw === "medium"
          ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300";

      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize ${badgeClass}`}
        >
          {label}
        </span>
      );
    },
  },
  {
    key: "recipients",
    header: "Recipients",
    flex: 2,
    renderCell: ({ row }) => {
      const recipients = row?.recipients;
      const emails = Array.isArray(recipients?.email) ? recipients.email : [];
      const phones = Array.isArray(recipients?.phone) ? recipients.phone : [];
      const all = [...emails, ...phones];

      if (!all.length) {
        return (
          <span className="text-gray-400 dark:text-gray-500">-</span>
        );
      }

      const first = all[0];
      const remaining = all.length - 1;
      const fullList = all.join(", ");

      return (
        <div
          className="flex items-center gap-2 max-w-xs"
          title={fullList}
        >
          <span className="truncate text-gray-900 dark:text-gray-100">
            {first}
          </span>
          {remaining > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              +{remaining} more
            </span>
          )}
        </div>
      );
    },
  },
  {
    key: "enabled",
    header: "Status",
    flex: 1,
    renderCell: ({ row }) => {
      const enabled = row?.enabled;
      const label = enabled ? "Enabled" : "Disabled";
      const badgeClass = enabled
        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
        : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${badgeClass}`}
        >
          {label}
        </span>
      );
    },
  },
  {
    key: "actions",
    header: "Actions",
    flex: 1,
    renderCell: ({ row }) => (
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onViewRule?.(row)}
          className="p-2 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 dark:hover:text-blue-400 transition-colors"
          title="View rule details"
          aria-label="View rule details"
        >
          <Eye className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onEditRule?.(row)}
          className="p-2 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20 dark:hover:text-amber-400 transition-colors"
          title="Edit rule"
          aria-label="Edit rule"
        >
          <Pencil className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteRule?.(row)}
          className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 dark:hover:text-red-400 transition-colors"
          title="Delete rule"
          aria-label="Delete rule"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </div>
    ),
  },
];
