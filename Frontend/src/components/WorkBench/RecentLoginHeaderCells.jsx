import { formatDate } from "../../utils/format_date"
export const RecentLoginHeaderCells = ()=>{
    return [
        {
            key: "city",
            header: "Login city",
            flex:  1,
            renderCell: (row) => <span>{row?.row?.city}</span>
        },
        {
            key : "ip",
            header: "IP",
            flex: 1,
            renderCell: (row) => <span className="table-address">{row?.row?.ip}</span>
        },
        {
            key: "datetime",
            header: "Login date",
            flex: 1,
            renderCell: (row) => {
                return formatDate(row?.row?.datetime)
            }
        }
    ]
}