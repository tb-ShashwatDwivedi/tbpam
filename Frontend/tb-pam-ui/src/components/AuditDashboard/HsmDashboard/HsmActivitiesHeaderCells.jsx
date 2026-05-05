import { Trash2, Edit } from "lucide-react";

export const HsmActivitiesHeaderCells = (
  setIsOpen,
  setIsEdit,
  setHostId,
  onDeleteClick
) => {
    console.log("we are here")
  return [
    {
        key: "ip",
        header: "IP",
        flex: 1,
        renderCell: (params) => {
          console.log("RenderCell params:", params);
      
          return <span>{params?.row?.context?.ip}</span>;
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
  ];
};