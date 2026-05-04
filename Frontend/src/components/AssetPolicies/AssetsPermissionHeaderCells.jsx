import { Trash2, Edit } from "lucide-react";

export const AssetsPermissionHeaderCells = (
  setIsOpen,
  setAssetId,
  setEditAsset,
  onDeleteClick
) => {
  return [
    {
      key: "name",
      header: "Name",
      flex: 1,
    },
    {
      key: "users_amount",
      header: "User",
      flex: 1,
    },
    {
      key: "user_groups_amount",
      header: "User Groups",
      flex: 1,
    },
    {
      key: "assets_amount",
      header: "Asset",
      flex: 1,
    },
    {
      key: "nodes_amount",
      header: "Node",
      flex: 1,
    },
    {
      key: "accounts",
      header: "Account",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.accounts?.[0]}</span>,
    },
    {
      key: "is_valid",
      header: "Validity",
      flex: 1,
      renderCell: (row) => (row?.row?.is_valid ? <span>True</span> : <span>False</span>),
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => {
        return (
          <div className="flex gap-2">
            <Edit
              className="edit-table-icons"
              onClick={() => {               
                setEditAsset(true);
                setIsOpen(true)
                setAssetId(row?.row?.id);
              }}
            />
            <Trash2
              className="delete-table-icons"
              onClick={() =>
                onDeleteClick(row?.row?.id, row?.row?.name)
              }
            />
          </div>
        );
      },
    },
  ];
};
