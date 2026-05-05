import { Trash2 } from "lucide-react";

const formatUTCDate = (utcDate) => {
  if (!utcDate) return "-";

  const date = new Date(utcDate);

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
};

export const AccountDiscoverHeaderCells = (onDeleteClick) => {
  return [
    {
      key: "account",
      header: "Account",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.username}</span>
      ),
    },
    {
      key: "asset",
      header: "Asset",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.asset_ip}</span>
      ),
    },
    {
      key: "address",
      header: "Address",
      flex: 1,
      renderCell: (row) => (
        <span>{row?.row?.asset_ip}</span>
      ),
    },
    {
      key: "login",
      header: "Login",
      flex: 1,
      renderCell: (row) => (
        <span>
          {formatUTCDate(row?.row?.last_login_time)}
        </span>
      ),
    },
    {
      key: "date",
      header: "Date",
      flex: 1,
      renderCell: (row) => (
        <span>
          {formatUTCDate(row?.row?.discovered_at)}
        </span>
      ),
    },
  ];
};