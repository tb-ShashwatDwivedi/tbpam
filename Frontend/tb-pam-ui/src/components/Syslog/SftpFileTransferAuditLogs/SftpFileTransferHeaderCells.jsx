import { ArrowDownToLine, ArrowUpFromLine, Check, X, Clock } from "lucide-react";

const formatBytes = (bytes) => {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num < 0) return "-";
  if (num === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(num) / Math.log(1024)), units.length - 1);
  const value = num / Math.pow(1024, idx);
  return `${value.toFixed(1)} ${units[idx]}`;
};



export const SftpFileTransferHeaderCells = () => {
  return [
    // {
    //   key: "log_id",
    //   header: "Log ID",
    //   flex: 1,
    //   renderCell: ({ row }) => (
    //     <span className="text-gray-900 dark:text-gray-100 font-mono text-sm">
    //       {row?.log_id ?? "-"}
    //     </span>
    //   ),
    // },
    {
      key: "user",
      header: "User",
      flex: 1,
      renderCell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-gray-900 dark:text-gray-100 font-medium">
            {row?.username ?? "-"}
          </span>
        </div>
      ),
    },
    {
      key: "asset",
      header: "Asset",
      flex: 1,
      renderCell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-gray-900 dark:text-gray-100">
            {row?.connection_name ?? "-"}
          </span>
          {row?.remote_host && (
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {row.remote_host}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      flex: 1,
      renderCell: ({ row }) => {
        const type = (row?.transfer_type || "").toLowerCase();
        const isUpload = type === "upload";
        const label = isUpload ? "Upload" : "Download";
        const Icon = isUpload ? ArrowUpFromLine : ArrowDownToLine;
        const btnClass = isUpload
          ? "inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
          : "inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300";
        return (
          <span className={btnClass}>
            <Icon className="w-3.5 h-3.5" />
            {label}
          </span>
        );
      },
    },
    {
      key: "file_name",
      header: "File Name",
      flex: 2,
      renderCell: ({ row }) => (
        <div className="flex flex-col min-w-0">
          <span className="text-gray-900 dark:text-gray-100 truncate">
            {row?.filename ?? "-"}
          </span>
        </div>
      ),
    },
    {
      key: "size",
      header: "Size",
      flex: 1,
      renderCell: ({ row }) => (
        <span className="text-gray-900 dark:text-gray-100 whitespace-nowrap">
          {formatBytes(row?.file_size_bytes)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      flex: 1,
      renderCell: ({ row }) => {
        const raw = (row?.status || "").toLowerCase();
        const success = raw === "completed";
        const failed = raw === "failed";
        const pending = !success && !failed;

        const label = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "-";
        const Icon = success ? Check : failed ? X : Clock;
        const badgeClass = success
          ? "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
          : failed
          ? "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
          : "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
        return (
          <span className={badgeClass}>
            <Icon className="w-3.5 h-3.5" />
            {label}
          </span>
        );
      },
    },
    // {
    //   key: "duration",
    //   header: "Duration",
    //   flex: 1,
    //   renderCell: ({ row }) => (
    //     <span className="inline-flex items-center gap-1 text-gray-900 dark:text-gray-100">
    //       <Clock className="w-3.5 h-3.5 text-gray-500" />
    //       {formatDurationFromTimestamps(row?.created_at, row?.logged_at)}
    //     </span>
    //   ),
    // },
    {
      key: "time",
      header: "Time",
      flex: 1,
      renderCell: ({ row }) => (
        <span className="text-gray-900 dark:text-gray-100 text-sm whitespace-nowrap">
          {row?.logged_at ? new Date(row.logged_at).toLocaleString() : "-"}
        </span>
      ),
    },
  ];
};
