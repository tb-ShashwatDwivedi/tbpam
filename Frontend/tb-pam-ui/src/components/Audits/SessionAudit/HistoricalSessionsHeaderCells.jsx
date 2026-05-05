import { Play } from "lucide-react";
import { PAM_TOOL_LUNA_URL } from "../../../constants/pam_backend_api";
import { formatDate } from "../../../utils/format_date";
export const HistoricalSessionsHeaderCells = () => {
  return [
    {
      key: "user",
      header: "User",
      flex: 1,
    },
    {
      key: "asset",
      header: "Target",
      flex: 1,
    },
    {
      key: "account",
      header: "Account",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.account}</span>,
    },
    {
      key: "protocol",
      header: "Protocols",
      flex: 1,
    },
    {
      key: "date_start",
      header: "Date start",
      flex: 1,
      renderCell: (row) => {
        return formatDate(row?.row?.date_start);
      }   
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => (
        <Play className="playback-table-icons" onClick={() =>
          window.open( `${PAM_TOOL_LUNA_URL}/luna/replay/${row.row.id}`,"_blank"
        )}/>
      ),
    },
  ];
};
