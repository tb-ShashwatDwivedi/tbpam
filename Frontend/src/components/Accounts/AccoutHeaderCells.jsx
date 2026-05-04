import { Edit, Trash2 } from "lucide-react"

export const AccountHeaderCells = (setIsOpen, setEditAccount, setAccountId, onDeleteClick) => {
    return [
        {
            key: 'name',
            header: 'Name',
            flex: 1,
        },
        {
            key: 'username',
            header: 'Username',
            flex: 1,
            renderCell: (row) => row?.row?.username || "-"
        },
        {
            key: 'asset',
            header: 'Asset',
            flex: 1,
            renderCell: (row) => {
                return <div>
                    {row?.row?.asset?.name}
                </div>
            }
        },
        {
            key: 'privileged',
            header: 'Privileged',
            flex: 1,
            renderCell: (row) => {
                return <div>
                    {row?.row?.privileged ? <span>Yes</span> : <span>No</span>}
                </div>  
            }
        },
        {
            key: 'is_active',
            header: 'is active',
            flex: 1,
            renderCell: (row) => {
                return <div>
                    {row?.row?.is_active ? <span>Active</span> : <span>Disabled</span>}
                </div>  
            }
        },
        {
            key: 'actions',
            header: 'Actions',
            flex: 1,
            renderCell: (row) => {
                return <div className='flex gap-2'>
                    <Edit className="w-5 h-5 cursor-pointer text-blue-800" onClick={() => {                      
                        setEditAccount(true)
                        setAccountId(row?.row?.id)
                        setIsOpen(true)
                    }} />
                    <Trash2 className="w-5 h-5 cursor-pointer text-red-800" onClick={() => {
                        onDeleteClick(row?.row?.id, row?.row?.name)
                    }} />
                </div>
            }
        }   
    ]
}