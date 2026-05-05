import { Trash2, Edit } from "lucide-react"

export const GroupHeaderCells = (
  setIsOpen,
  setGroupId,
  setEditGroup,
  onDeleteClick
) => {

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
      key: "disabled",
      header: "Disabled",
      flex: 1,
      renderCell: (row) => (
        <span>
          {row?.row?.disabled===false ? "No":"Yes"}
        </span>
      )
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
              setIsOpen(true)
              setEditGroup(true)
              setGroupId(row?.row?.identifier)
            }}
          />
          <Trash2
            className="delete-table-icons"
            onClick={() =>
              onDeleteClick(row?.row?.identifier)
            }
          />
        </div>
      )
    }
  ]
}
