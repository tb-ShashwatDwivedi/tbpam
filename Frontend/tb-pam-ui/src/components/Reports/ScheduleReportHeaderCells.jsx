import { Trash2, Edit } from "lucide-react";
import { formatAccessDateTime } from "../../utils/format_date";

export const ScheduleReportHeaderCells = (
  setReportId,
  openEditModal,
  onDeleteClick
) => {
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
      key: "frequency",
      header: "Frequency",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.frequency || "-"}
        </span>
      ),
    },
    {
      key: "format",
      header: "Format",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.format || "-"}
        </span>
      ),
    },
    {
      key: "next_run",
      header: "Next Run",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-xs text-gray-600 dark:text-gray-300 font-mono">
          {row?.row?.next_run ? formatAccessDateTime(row.row.next_run) : "-"}
        </span>
      ),
    },
    {
      key: "recipients",
      header: "Recipients",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.recipients?.join(", ") || "-"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      flex: 1,
      renderCell: (row) => (
        <span
          className={`whitespace-normal ${
            row?.row?.status === "active"
              ? "text-green-600"
              : "text-red-500"
          }`}
        >
          {row?.row?.status || "-"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => {
        return (
          <div className="flex gap-1">
            <Edit
              className="edit-table-icons"
              onClick={() => {
                openEditModal(row?.row);
                setReportId(row?.row?.id);
              }}
            />
            <Trash2
              className="delete-table-icons"
              onClick={() => onDeleteClick(row?.row)}
            />
          </div>
        );
      },
    },
  ];
};