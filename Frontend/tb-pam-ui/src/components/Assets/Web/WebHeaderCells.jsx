import { Trash2, Edit } from "lucide-react";

export const WebHeaderCells = (setIsEdit, setWebId, onDeleteClick) => {
  return [
    {
      key: "name",
      header: "Name",
      flex: 1,
    },
    {
      key: "address",
      header: "Address",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.address}</span>,
    },
    {
      key: "platform",
      header: "Platform",
      flex: 1,
      renderCell: (row) => row?.row?.platform?.name,
    },
    {
      key: "connectivity",
      header: "Connectivity",
      flex: 1,
        renderCell: (row) => row?.row?.connectivity?.value==="ok"?<span>OK</span>:<span>Unknown</span>,
      },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => {
        return (
          <div className="flex gap-2">
            <Edit 
              className="edit-table-icons"
              onClick={()=>{
                setIsEdit(true)
                setWebId(row?.row?.id)
              }}
            />
            <Trash2 
              className="delete-table-icons"
              onClick={() =>
                onDeleteClick(row?.row?.id, row?.row?.name)
              }
            />
          </div>
        );
      },
    },
  ];
};
