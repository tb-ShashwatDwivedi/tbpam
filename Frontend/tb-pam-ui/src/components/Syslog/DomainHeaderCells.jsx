import { Trash2 } from "lucide-react";
import { formatDate } from "../../utils/format_date";

export const DomainHeaderCells = (onDeleteClick) => {
  return [
    {
      key: "name",
      header: "Name",
      flex: 1.2,
      renderCell: (row) => (
        <span className="whitespace-normal font-medium text-gray-900 dark:text-white">
          {row?.row?.name || "-"}
        </span>
      ),
    },
    {
      key: "ldapHostname",
      header: "LDAP Host",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-gray-700 dark:text-gray-300">
          {row?.row?.ad_config?.ldapHostname || "-"}
        </span>
      ),
    },
    {
      key: "ldapPort",
      header: "Port",
      flex: 0.6,
      renderCell: (row) => (
        <span className="whitespace-normal tabular-nums text-gray-700 dark:text-gray-300">
          {row?.row?.ad_config?.ldapPort ?? "-"}
        </span>
      ),
    },
    {
      key: "ldapEncryptionMethod",
      header: "Encryption",
      flex: 0.8,
      renderCell: (row) => (
        <span className="whitespace-normal uppercase text-gray-700 dark:text-gray-300">
          {row?.row?.ad_config?.ldapEncryptionMethod || "-"}
        </span>
      ),
    },
    {
      key: "ldapUserBaseDn",
      header: "User Base DN",
      flex: 1.4,
      renderCell: (row) => (
        <span className="whitespace-normal text-gray-700 dark:text-gray-300">
          {row?.row?.ad_config?.ldapUserBaseDn || "-"}
        </span>
      ),
    },
    {
      key: "updated_at",
      header: "Updated At",
      flex: 1,
      renderCell: (row) => (
        <span className="whitespace-normal text-gray-600 dark:text-gray-400 text-xs">
          {row?.row?.updated_at
            ? formatDate(row.row.updated_at)
            : "-"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      flex: 0.8,
      renderCell: (row) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          <Trash2
            className="delete-table-icons"
            onClick={() => onDeleteClick(row?.row?.id, row?.row?.name)}
          />
        </div>
      ),
    },
  ];
};
