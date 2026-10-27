import { Trash2, Edit } from "lucide-react"

export const GroupHeaderCells = (openEditModal, onDeleteClick) => {
  return [
    {
      key: "name",
      header: "Group Name",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.identifier}</span>
      )
    },

    {
      key: "memberUserCount",
      header: "Users",
      flex: 0.6,
      renderCell: (row) => (
        <span>{row?.row?.memberUserCount ?? "-"}</span>
      ),
    },
    {
      key: "memberGroupCount",
      header: "Subgroups",
      flex: 0.6,
      renderCell: (row) => (
        <span>{row?.row?.memberGroupCount ?? "-"}</span>
      ),
    },
    {
      key: "systemPermissions",
      header: "System permissions",
      flex: 1.2,
      renderCell: (row) => (
        <span className="whitespace-normal">
          {row?.row?.systemPermissions || "-"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          <Edit
            className="edit-table-icons"
            onClick={() => openEditModal(row?.row?.identifier)}
          />
          <Trash2
            className="delete-table-icons"
            onClick={() => onDeleteClick(row?.row?.identifier)}
          />
        </div>
      ),
    }
  ]
}
