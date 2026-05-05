import { formatDate } from "../../../utils/format_date"

export  const OperationLogsHeaderCells = ()=>{
    return[
        {
            key: "user",
            header: "User",
            flex:1,
            renderCell: (row) => <span>{row?.row?.user}</span>

        },
        {
            key: "resource",
            header: "Resource",
            flex:1
        },
        {
            key: "remote_addr",
            header: "Remote address",
            flex:1,
            renderCell: (row) => <span>{row?.row?.remote_addr}</span>
        },
        {
            key: "datetime",
            header: "Date time",
            flex:1,
            renderCell: (row) => { 
                return formatDate(row?.row?.datetime)
            }
        },
        {
            key: "resource_type",
            header: "Resource type",
            flex:1
        }
    ]
}