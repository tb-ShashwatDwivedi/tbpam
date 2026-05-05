import { Trash2, Edit } from "lucide-react"

  export const UsersHeaderCells = (setUserId, openEditModal, onDeleteClick) => { return [
    {
      key: 'guac-organization',
      header: 'Organization',
      flex: 1,
      renderCell: (row) => <span className="whitespace-normal">{row?.row?.attributes?.['guac-organization'] || "-"}</span>
    },
    {
      key: 'username',
      header: 'Username',
      flex: 1,
      renderCell: (row) => <span className="whitespace-normal">{row?.row?.username || "-"}</span>
    },
    {
      key: 'guac-email-address',
      header: 'Email',
      flex: 1,
      renderCell:(row)=> <span className="whitespace-normal">{row?.row?.attributes?.['guac-email-address'] || "-"}</span>
    },
    {
      key: 'guac-full-name',
      header: 'Full Name',
      flex: 1,
      renderCell: (row) => <span className="whitespace-normal">{row?.row?.attributes?.['guac-full-name'] || "-"}</span>
    },
    // {
    //   key: 'guac-organization-role',
    //   header: 'Role',
    //   flex: 1,
    //   renderCell: (row) =>
    //   {
    //     console.log(row?.row?.attributes)
    //     return (
    //     <span className="whitespace-normal">{row?.row?.attributes?.['guac-organization-role'] || "-"}</span>
    //     )
    //   }
    // },
    {
      key: 'actions',
      header: 'Actions',
      flex: 1,
      renderCell: (row) => {
        return <div className="flex gap-2">
          <Edit
            className="edit-table-icons"
            onClick={() => {
              openEditModal(row?.row?.username)
              setUserId(row?.row?.username)
            }}
          />
          <Trash2
            className="delete-table-icons"
            onClick={() => onDeleteClick(row?.row?.username)}
          />
        </div>
      }
    },
  ]}
  