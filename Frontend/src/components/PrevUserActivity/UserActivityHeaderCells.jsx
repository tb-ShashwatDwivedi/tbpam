import { Eye } from "lucide-react";

export const UserActivityHeaderCells = (setIsOpen, setSelectedRow) => {
  return [

    {
      key: "user",
      header: "User",
      flex: 1,
      renderCell: (params) =>{ 
        return <span>{params.row.context.performed_by}</span>
      },
    },
    {
      key: "ip",
      header: "IP",
      flex: 1,
      renderCell: (params) => {
        return <span>{params?.row?.context?.source_ip || "-"}</span>;
      },
    },
    {
      key: "eventtype",
      header: "Event Type",
      flex: 1,
      renderCell: (row) => {
        return <span>{row?.row?.event_type}</span>;
      },
    },
    {
      key: "message",
      header: "Message",
      flex: 2,
      renderCell: (row) => {
        return <span>{row?.row?.message}</span>;
      },
    },
    {
      key: "action",
      header: "Action",
      flex: 2,
      renderCell: (row) => {
        return <span>{row?.row?.context?.action}</span>
      }
    },
    {
      key: "created_at",
      header: "Created At",
      flex: 1,
      renderCell: (row) => {
        return (
          <span>
            {new Date(row?.row?.created_at).toLocaleString()}
          </span>
        );
      },
    },
    // ✅ View Action Only
    {
      key: "actions",
      header: "View",
      flex: 0.5,
      renderCell: (row) => {
        return (
          <button
            onClick={() => {
              setSelectedRow(row?.row);
              setIsOpen(true);
            }}
            className="text-gray-600 hover:text-blue-600"
          >
            <Eye size={18} />
          </button>
        );
      },
    },


  ];
};