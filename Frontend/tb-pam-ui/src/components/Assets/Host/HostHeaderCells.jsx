import { Trash2, Edit } from "lucide-react";

export const HostHeaderCells = ({ setIsOpen, setIsEdit, setHostId, onDeleteClick }) => [
  {
    key: "username",
    header: "Username",
    flex: 1,
    renderCell: (row) => <span>{row?.row?.name}</span>,
  },
  {
    key: "protocol",
    header: "Protocol",
    flex: 1,
    renderCell: (row) => <span>{row?.row?.protocol}</span>,
  },
  {
    key: "ip  ",
    header: "ip",
    flex: 1,
    renderCell: (row) => row?.row?.ip,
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
            setIsOpen(true);
            setHostId(row?.row?.identifier);
          }}
        />
        <Trash2
          className="delete-table-icons"
          onClick={() => onDeleteClick(row?.row?.identifier, row?.row?.name)}
        />
      </div>
    ),
  },
];
