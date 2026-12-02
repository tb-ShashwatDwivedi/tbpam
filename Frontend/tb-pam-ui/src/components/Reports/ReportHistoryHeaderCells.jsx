import { formatAccessDateTime } from "../../utils/format_date";

export const ReportHistoryHeaderCells = (onDownload) => {
    return [
        {
            key: "report_name",
            header: "Report Name",
            flex: 1,
            renderCell: (row) => (
                <span className="whitespace-normal">
                    {row?.row?.name || "-"}
                </span>
            ),
        },
        {
            key: "type",
            header: "Type",
            flex: 1,
            renderCell: (row) => (
                <span className="whitespace-normal">
                    {row?.row?.type || "-"}
                </span>
            ),
        },
        {
            key: "trigger",
            header: "Trigger",
            flex: 1,
            renderCell: (row) => (
                <span className="whitespace-normal capitalize">
                    {row?.row?.trigger || "-"}
                </span>
            ),
        },
        {
            key: "format",
            header: "Format",
            flex: 1,
            renderCell: (row) => (
                <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-xs font-mono">
                    {row?.row?.format || "-"}
                </span>
            ),
        },
        {
            key: "created_at",
            header: "Created At",
            flex: 1,
            renderCell: (row) => {
                const date = row?.row?.created_at;

                return (
                    <span className="text-xs text-gray-500 dark:text-gray-400 font-mono whitespace-nowrap">
                        {date
                            ? formatAccessDateTime(date)
                            : "-"}
                    </span>
                );
            }
        },

        {
            key: "sent_to",
            header: "Sent To",
            flex: 1,
            renderCell: (row) => {
                let recipients = row?.row?.sent_to;

                console.log("RAW:", recipients);

                // Normalize data
                if (typeof recipients === "string") {
                    recipients = [recipients];
                }

                if (!Array.isArray(recipients)) {
                    recipients = [];
                }

                return (
                    <span className="whitespace-normal">
                        {recipients.length > 0
                            ? recipients.slice(0, 2).join(", ") +
                            (recipients.length > 2
                                ? ` +${recipients.length - 2} more`
                                : "")
                            : "-"}
                    </span>
                );
            },
        },
        // {
        //     key: "records",
        //     header: "Records",
        //     flex: 1,
        //     renderCell: (row) => (
        //         <span className="whitespace-normal">
        //             {row?.row?.records_count ?? "-"}
        //         </span>
        //     ),
        // },
        {
            key: "status",
            header: "Status",
            flex: 1,
            renderCell: (row) => {
                const status = row?.row?.status;
                return (
                    <span
                        className={`text-xs font-medium px-2 py-0.5 rounded ${status === "success" || status === "completed"
                            ? "bg-green-100 text-green-600"
                            : status === "failed"
                                ? "bg-red-100 text-red-500"
                                : "bg-gray-100 text-gray-500"
                            }`}
                    >
                        {status || "-"}
                    </span>
                );
            },
        },
        {
            key: "download",
            header: "Download",
            flex: 1,
            renderCell: (row) => (
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onDownload?.(row?.row, 'CSV')}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                        CSV
                    </button>
                    <button
                        type="button"
                        onClick={() => onDownload?.(row?.row, 'PDF')}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                        PDF
                    </button>
                </div>
            ),
        },
    ];
};