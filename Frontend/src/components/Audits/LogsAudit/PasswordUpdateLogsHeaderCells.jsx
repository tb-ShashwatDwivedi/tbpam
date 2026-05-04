import { formatDate } from "../../../utils/format_date"

export const PasswordUpdateLogsHeaderCells = ()=>{
    return[
        {
            key: "user",
            header: "User",
            flex:1
        },
        {
            key: "change_by",
            header: "Change by",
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
    ]
}