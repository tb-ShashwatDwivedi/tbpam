import { Trash2, Edit } from "lucide-react";

export const HostHeaderCells = ({
  setIsOpen,
  setIsEdit,
  setHostId,
  onDeleteClick,
  canUpdate = false,
  canDelete = false,
}) => [
  {
    key: "username",
    header: "Username",
    flex: 1,
    renderCell: (row) => <span>{row?.row?.name}</span>,
  },
  {
    key: "protocol",
    header: "Protocol",
    flex: 1,
    renderCell: (row) => <span>{row?.row?.protocol}</span>,
  },
  {
    key: "ip  ",
    header: "ip",
    flex: 1,
    renderCell: (row) => row?.row?.ip,
  },
  {
    key: "actions",
    header: "Actions",
    flex: 1,
    renderCell: (row) => (
      <div className="flex gap-2">
        <button
          type="button"
          className={`demo-permission-icon${canUpdate ? '' : ' permission-action-disabled'}`}
          disabled={!canUpdate}
          title={canUpdate ? 'Edit asset' : 'Requires tbpam.assets.update'}
          onClick={() => {
            if (!canUpdate) return;
            setIsEdit(true);
            setIsOpen(true);
            setHostId(row?.row?.identifier);
          }}
        >
          <Edit className="edit-table-icons" />
        </button>
        <button
          type="button"
          className={`demo-permission-icon${canDelete ? '' : ' permission-action-disabled'}`}
          disabled={!canDelete}
          title={canDelete ? 'Delete asset' : 'Requires tbpam.assets.delete'}
          onClick={() => {
            if (!canDelete) return;
            onDeleteClick(row?.row?.identifier, row?.row?.name);
          }}
        >
          <Trash2 className="delete-table-icons" />
        </button>
      </div>
    ),
  },
];
