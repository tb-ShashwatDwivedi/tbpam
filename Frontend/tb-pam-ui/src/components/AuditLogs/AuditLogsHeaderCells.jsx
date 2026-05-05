import { formatDate } from "../../utils/format_date"

export const AuditLogsHeaderCells = () => {
  return [
    {
      key: "status",
      header: "Status",
      flex: 1,
      renderCell: (row) => {
        const status = row?.row?.status || "-";
        const label =
          typeof status === "object" && status?.label ? status.label : status;

        const isSuccess =
          typeof label === "string" &&
          label.toLowerCase().includes("success");
        const isFailed =
          typeof label === "string" &&
          label.toLowerCase().includes("fail");
        const isBlocked =
          typeof label === "string" &&
          label.toLowerCase().includes("block");

        const baseClasses =
          "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium capitalize";

        let colorClasses =
          "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200";
        if (isSuccess) {
          colorClasses =
            "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
        } else if (isFailed) {
          colorClasses =
            "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
        } else if (isBlocked) {
          colorClasses =
            "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
        }

        return (
          <span className={`${baseClasses} ${colorClasses}`}>
            {label || "-"}
          </span>
        );
      },
    },
    {
      key: "username",
      header: "Username",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.username || "-"}
        </span>
      ),
    },
    {
      key: "ip_address",
      header: "IP Address",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.ip_address ||
            row?.row?.private_ip ||
            row?.row?.public_ip ||
            row?.row?.remote_addr ||
            "-"}
        </span>
      ),
    },
    {
      key: "login_time",
      header: "Login Time",
      flex: 1,
      renderCell: (row) => {
        const raw =
          row?.row?.login_time ||
          row?.row?.datetime ||
          row?.row?.login_timestamp;
        return formatDate(raw);
      },
    },
    {
      key: "logout_time",
      header: "Logout Time",
      flex: 1,
      renderCell: (row) => {
        return formatDate(row?.row?.logout_time);
      },
    },
    {
      key: "session_duration",
      header: "Session Duration",
      flex: 1,
      renderCell: (row) => {
        const status = row?.row?.status;
        const login =
          row?.row?.login_time ||
          row?.row?.datetime ||
          row?.row?.login_timestamp;
        const logout = row?.row?.logout_time;

        if (
          status !== "logged_out" ||
          !login ||
          !logout
        ) {
          return <span className="whitespace-normal">-</span>;
        }

        const start = new Date(login);
        const end = new Date(logout);
        const diffMs = end.getTime() - start.getTime();

        if (!Number.isFinite(diffMs) || diffMs <= 0) {
          return <span className="whitespace-normal">-</span>;
        }

        const totalSeconds = Math.floor(diffMs / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;

        const formatted =
          minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;

        return (
          <span className="whitespace-normal">
            {formatted}
          </span>
        );
      },
    },

  ];
};
