  import { AccessibilityIcon, ReceiptIndianRupeeIcon, Terminal, Trash2 } from "lucide-react";

  export const DiscoverAccountHeaderCells = (onExecuteClick) => {
    return [
      {
        key: "name",
        header: "Name",
        flex: 1,
      },
      {
        key: "protocol",
        header: "protocol",
        flex: 1,
        renderCell: (params) =>
          params?.row?.protocol === "ssh" && params.row.protocol,
      },
      {
        key: "identifier",
        header: "identifier",
        flex: 1,
      },

      {
        key: "Execute",
        header: "Execute",
        flex: 1,
        renderCell: (params) => (
          <Terminal
            className="cursor-pointer"
            onClick={() => onExecuteClick(params.row.name)}
          />
        )
      },
    ];
  };