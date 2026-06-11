import { DatabaseZap, Logs } from "lucide-react";
import toast from "react-hot-toast";

const formatDateTime = (value) => {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
};

const statusClass = (status) => {
  const normalizedStatus = String(status || "").toLowerCase();

  if (normalizedStatus === "success") {
    return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
  }

  if (normalizedStatus === "failed") {
    return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
  }

  return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
};


export const ExecutionHistoryHeaderCells = () => {
  return [
    {
      key: "task",
      header: "Task",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-sm text-gray-700 dark:text-gray-300">
          {row?.row?.task || "-"}
        </span>
      ),
    },
    {
      key: "trigger_mode",
      header: "Trigger Mode",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-sm text-gray-700 dark:text-gray-300">
          {row?.row?.trigger_mode || "-"}
        </span>
      ),
    },
    {
      key: "date_start",
      header: "Start Time",
      flex: 1,
      renderCell: (row) => (
        <span className="text-xs text-gray-500 dark:text-gray-400 font-mono whitespace-nowrap">
          {formatDateTime(row?.row?.date_start)}
        </span>
      ),
    },
    {
      key: "date_finished",
      header: "Finished Time",
      flex: 1,
      renderCell: (row) => (
        <span className="text-xs text-gray-500 dark:text-gray-400 font-mono whitespace-nowrap">
          {formatDateTime(row?.row?.date_finished)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      flex: 1,
      renderCell: (row) => {
        const status = row?.row?.status;

        return (
          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusClass(status)}`}>
            {status || "-"}
          </span>
        );
      },
    },
    {
      key: "login_state",
      header: "Login State",
      flex: 1,
      renderCell: (row) => (
        <span className="text-sm text-gray-700 dark:text-gray-300">
          {row?.row?.login_state || "-"}
        </span>
      ),
    },
  ];
};