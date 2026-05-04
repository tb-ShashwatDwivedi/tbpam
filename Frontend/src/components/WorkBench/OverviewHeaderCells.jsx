import { LaptopMinimal } from "lucide-react";
import { PAM_TOOL_LUNA_URL } from "../../constants/pam_backend_api";

export const OverviewHeaderCells = (setReload) => {
    return [
        {
            key: "asset",
            header: "Asset",
            flex: 1
        },
        {
            key : "account",
            header: "Account",
            flex: 1
        },
        {
            key: "remote_addr",
            header: "Remote address",
            flex: 1,
            renderCell: (row) => <span className="table-address">{row?.row?.remote_addr}</span>
        },
        {
            key: "protocol",
            header: "Protocol",
            flex: 1
        },
        {
            key : "actions",
            header: "actions",
            flex: 1,
            renderCell: (row) => {
                return(
                    <LaptopMinimal className="edit-table-icons" onClick={() => {
                        window.open(`${PAM_TOOL_LUNA_URL}/luna/?login_to=${row?.row?.asset_id}&login_account=${row?.row?.account_id}`, "_blank")
                    }}/>
                )
            }
        }
    ]
}