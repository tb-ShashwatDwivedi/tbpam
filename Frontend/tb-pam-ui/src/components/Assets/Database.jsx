import { Table } from '@tb/cybersio-platform-shared';
import { DatabaseHeaderCells } from './DatabaseHeaderCells';
import { useState, useContext } from 'react';
import { HostPlatformsContext } from './Assets';
import AssetsForm from './AssetsForm';
import ConfirmDialog, { handleDeleteRow } from '../../utils/delete_table_item';
import EditDb from './Database/EditDb'

const Database = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const { databasePlatforms, processing, nodes } = useContext(HostPlatformsContext)
  const [isEdit, setIsEdit] = useState(false)
  const [dbId, setDbId] = useState(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })
  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }

  const confirmDelete = async () => {
    if (!pendingDelete.id) return;
    await handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_WEB, {
      successMessage: `Web ${pendingDelete?.name} deleted successfully`,
      errorMessage: `Could not delete Web ${pendingDelete?.name}`,
      onSuccess: () => setReload((prev) => !prev),
    })
    setDeleteDialogOpen(false)
    setPendingDelete({ id: null, name: '' })
  }

  return (
    <>
      <div className='flex justify-between mb-4'>
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Database Name..." />
        <button className='btn btn-primary mb-4 cursor-pointer' onClick={() => setIsOpen(true)}>Create Database</button>
      </div>
      <AssetsForm type="database" platforms={databasePlatforms} processing={processing} nodes={nodes} isOpen={isOpen} setIsOpen={setIsOpen} />
      {isEdit && (
        <EditDb dbId={dbId} setIsEdit={setIsEdit} setReload={setReload} reload={reload} />
      )}
      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Web"
        message={`Do you want to delete web ${pendingDelete?.name}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />
      <Table
        apiEndpoint={"/v1/tbpam/databases"}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={DatabaseHeaderCells(onDeleteClick)}
        searchQuery={searchQuery}
      />
    </>
  );
};

export default Database;
