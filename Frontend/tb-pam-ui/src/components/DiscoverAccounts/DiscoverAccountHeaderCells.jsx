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
        header: "Protocol",
        flex: 1,
        renderCell: (params) => {
          const proto = String(params?.row?.protocol ?? "").trim();
          if (proto && proto !== "—") return proto;
          if (params?.row?.auth_mode === "vault") return "vault";
          return proto || "-";
        },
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