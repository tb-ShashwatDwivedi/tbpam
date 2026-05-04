import { Trash2, Edit } from "lucide-react";

export const CommandGroupHeaderCells = (setEditCommandGroup, setEditCommandGroupData, onDeleteClick) => {
  return [
    {
      key: "group_name",
      header: "Name",
      flex: 1,
    },
    {
      key: "group_description",
      header: "Description",
      flex: 1,
      renderCell: (row) => row?.row?.group_description || "-",
    },
    {
      key: "command_list",
      header: "Command Count",
      flex: 1,
      renderCell: (row) => row?.row?.command_list?.length ?? 0,
    },
    {
      key: "status",
      header: "Active",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.status ? "True" : "False"}</span>
      ),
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
              setEditCommandGroupData(row?.row);
              setEditCommandGroup(true);
            }}
          />
          <Trash2
            className="delete-table-icons"
            onClick={() => onDeleteClick(row?.row?.id, row?.row?.group_name)}
          />
        </div>
      ),
    },
  ];
};
