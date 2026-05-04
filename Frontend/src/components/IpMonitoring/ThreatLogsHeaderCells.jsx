import { formatDate } from "../../utils/format_date";

export const ThreatLogsHeaderCells = () => [
  {
    key: "username",
    header: "Username",
    flex: 1,
    renderCell: (row) => (
      <span className="whitespace-normal font-medium text-gray-900 dark:text-white">
        {row?.row?.username ?? "-"}
      </span>
    ),
  },
  {
    key: "login_time",
    header: "Login Time",
    flex: 1,
    renderCell: (row) => (
      <span className="whitespace-normal text-gray-700 dark:text-gray-300">
        {row?.row?.login_time ? formatDate(row.row.login_time) : "-"}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    flex: 1,
    renderCell: (row) => {
      const status = (row?.row?.status || "").toLowerCase();
      const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "-";
      const base = "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium capitalize";
      const colors = {
        active: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
        blocked: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
      };
      const cls = colors[status] || "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200";
      return <span className={`${base} ${cls}`}>{label}</span>;
    },
  },
  {
    key: "private_ip",
    header: "Private IP",
    flex: 1,
    renderCell: (row) => (
      <span className="whitespace-normal text-gray-700 dark:text-gray-300 font-mono text-sm">
        {row?.row?.private_ip ?? "-"}
      </span>
    ),
  },
];
