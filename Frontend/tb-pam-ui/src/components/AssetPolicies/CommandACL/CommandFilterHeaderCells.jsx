import { Trash2, Edit } from "lucide-react";

export const CommandFilterHeaderCells = (
  setIsEdit,
  setEditId,
  setEditPolicyData,
  setIsOpen,
  onDeleteClick
) => {
  return [
    {
      key: "policy_name",
      header: "Policy Name",
      flex: 1,
    },
    {
      key: "description",
      header: "Description",
      flex: 1,
      renderCell: (row) => row?.row?.description || "-",
    },
    {
      key: "protocol",
      header: "Protocol",
      flex: 1,
      renderCell: (row) => {
        const p = row?.row?.protocol;
        if (p == null) return "-";
        return typeof p === "string" ? p.replace(/^"|"$/g, "") : p;
      },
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
      key: "users",
      header: "Users",
      flex: 1,
      renderCell: (row) =>
        Array.isArray(row?.row?.users) ? row.row.users.length : 0,
    },
    {
      key: "devices",
      header: "Devices",
      flex: 1,
      renderCell: (row) => {
        const devices = row?.row?.devices;
        if (!Array.isArray(devices) || !devices.length) return "-";
        const names = devices.map((d) =>
          typeof d === "object" && d != null && d.connection_name != null
            ? d.connection_name
            : String(d)
        );
        return names.join(", ");
      },
    },
    {
      key: "command_groups",
      header: "Command Groups",
      flex: 1,
      renderCell: (row) =>
        Array.isArray(row?.row?.command_groups)
          ? row.row.command_groups.length
          : 0,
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
              setEditPolicyData(row?.row);
              setEditId(row?.row?.id);
              setIsEdit(true);
              setIsOpen(true);
            }}
          />
          <Trash2
            className="delete-table-icons"
            onClick={() =>
              onDeleteClick(row?.row?.id, row?.row?.policy_name)
            }
          />
        </div>
      ),
    },
  ];
};
