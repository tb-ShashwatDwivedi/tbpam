import { formatDate } from "../../../utils/format_date";

export const LoginLogsHeaderCells = ()=>{
    return[
        {
            key: "username",
            header: "Username",
            flex:1
        },
        {
            key: "backend_display",
            header: "Auth backend display",
            flex:1,
            renderCell: (row) => row?.row?.backend_display || "-"
        },
        {
            key: "city",
            header: "Login city",
            flex:1,
            renderCell: (row) => <span>{row?.row?.city}</span>
        },
        {
            key: "reason_display",
            header: "Reason display",
            flex:1,
            renderCell : (row)=>{
                if(row?.row?.reason_display==="") return "-";
                else {
                    return row?.row?.reason_display;
                }
            }
        },
        {
            key: "status",
            header: "Status",
            flex:1,
            renderCell : (row)=> row?.row?.status?.label === "Success" ? <span>Success</span> : <span>Failed</span>
        },
        {
            key: "datetime",
            header: "Login date",
            flex:1,
            renderCell: (row) => { 
                return formatDate(row?.row?.datetime)
            }
        },
    ]
}