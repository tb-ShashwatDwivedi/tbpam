import { Trash2, Edit } from "lucide-react";
import { formatDate } from "../../utils/format_date";

export const IpMonitoringHeaderCells = (
  setIsOpen,
  setIsEdit,
  setEditingId,
  onDeleteClick
) => {
  return [
    {
      key: "ip_address",
      header: "IP Address",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal font-medium text-gray-900 dark:text-white">
          {row?.row?.ip_address || "-"}
        </span>
      ),
    },
    {
      key: "location",
      header: "Location",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-gray-700 dark:text-gray-300">
          {row?.row?.location || "-"}
        </span>
      ),
    },
    {
      key: "reputation",
      header: "Reputation",
      flex: 1,
      renderCell: (row) => {
        const rep = (row?.row?.reputation || "").toLowerCase();
        const label = rep ? rep.charAt(0).toUpperCase() + rep.slice(1) : "-";
        const base = "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium capitalize";
        const colors = {
          malicious: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
          clean: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
          suspicious: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        };
        const cls = colors[rep] || "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200";
        return <span className={`${base} ${cls}`}>{label}</span>;
      },
    },
    // {
    //   key: "score",
    //   header: "Score",
    //   flex: 1,
    //   renderCell: (row) => {
    //     const score = row?.row?.score;
    //     const num = typeof score === "number" ? score : Number(score);
    //     const display = Number.isFinite(num) ? num : "-";
    //     return (
    //       <span className="whitespace-normal tabular-nums text-gray-900 dark:text-white">
    //         {display}
    //       </span>
    //     );
    //   },
    // },
    {
      key: "source",
      header: "Source",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-gray-700 dark:text-gray-300">
          {row?.row?.source || "-"}
        </span>
      ),
    },
    {
      key: "last_seen",
      header: "Last Seen",
      flex: 1,
      renderCell: (row) => {
        const raw = row?.row?.last_seen;
        return (
          <span className="whitespace-normal text-gray-700 dark:text-gray-300">
            {raw ? formatDate(raw) : "-"}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => (
        <div className="flex gap-2">
          <Edit
            className="edit-table-icons"
            onClick={() => {
              setIsEdit(true);
              setEditingId(row?.row?.id);
              setIsOpen(true);
            }}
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
