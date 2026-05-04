import { Table } from "@tb/cybersio-platform-shared";
import { CommandFilterHeaderCells } from "./CommandFilterHeaderCells.jsx";
import { useState } from "react";
import CreateCommandFilter from "./CreateCommandFilter.jsx";
import EditCommandFilter from "./EditCommandFilter.jsx";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api.js";
import ConfirmDialog, { handleDeleteRow } from "../../../utils/delete_table_item";

const CommandFilter = () => {
  const [isOpen, setIsOpen] = useState(false)
  const [isEdit, setIsEdit] = useState(false)
  const [editId, setEditId] = useState(null)
  const [reload, setReload] = useState(false)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })
  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }
  const confirmDelete = () => {
    if (!pendingDelete.id) return
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_COMMAND_ACL, {
      successMessage: "Command ACL deleted successfully",
      errorMessage: "Could not delete command ACL",
      onSuccess: () => setReload((prev) => !prev),
    })
    setDeleteDialogOpen(false)
    setPendingDelete({ id: null, name: '' })
  }

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4"> 
        <div className="w-full lg:w-1/3">
          <h1 className='text-3xl font-bold text-gray-700 dark:text-white mb-1'>
            Command Filter
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage command filter
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <button className='table-buttons' onClick={() => setIsOpen(true)}>Create</button>
        </div>
      </div>
      
      {isEdit && (<EditCommandFilter editId={editId} setIsEdit={setIsEdit} setReload={setReload} />)}
      {isOpen && (
        <CreateCommandFilter
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          setReload={setReload}
        />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteDialogOpen(false)}
        title="Delete Command ACL"
        message={`Do you want to delete command ACL ${pendingDelete?.name}? This action cannot be undone.`}
      />
      <Table
        apiEndpoint={PAM_BACKEND_API.COMMAND_FILTERS}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={CommandFilterHeaderCells(setIsEdit, setEditId, onDeleteClick)}
        refreshTrigger={reload}
      />
    </>
  );
};

export default CommandFilter;


