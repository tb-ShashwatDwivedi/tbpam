import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { DatabaseHeaderCells } from './DatabaseHeaderCells';
import { useState, useContext } from 'react';
import { HostPlatformsContext } from '../Assets';
import AssetsForm from '../AssetsForm';
import ConfirmDialog, { handleDeleteRow } from '../../../utils/delete_table_item';
import EditDb from './EditDb'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import Card from '../../../../../shared-lib/src/components/Common/Card';

const Database = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [reload, setReload] = useState(false)
  const { databasePlatforms, processing, nodes } = useContext(HostPlatformsContext)
  const [isEdit, setIsEdit] = useState(false)
  const [databaseId, setDatabaseId] = useState(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })

  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }

  const confirmDelete = async () => {
    if (!pendingDelete.id) return;
    await handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_DB, {
      successMessage: `Database ${pendingDelete?.name} deleted successfully`,
      errorMessage: `Could not delete Database ${pendingDelete?.name}`,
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
            Databases
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage database assets
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Database Name..." />
          </div>
          <button className='table-buttons' onClick={() => setIsOpen(true)}>Create</button>
        </div>
      </div>
      <AssetsForm type="database" platforms={databasePlatforms} processing={processing} nodes={nodes} isOpen={isOpen} setIsOpen={setIsOpen} setReload={setReload} />
      {isEdit && (
        <EditDb databaseId={databaseId} setIsEdit={setIsEdit} setReload={setReload} reload={reload} />
      )}
      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Database"
        message={`Do you want to delete database ${pendingDelete?.name}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />
      <Table
        apiEndpoint={PAM_BACKEND_API.DATABASES}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={DatabaseHeaderCells(setIsEdit, setDatabaseId,onDeleteClick)}
        refreshTrigger={reload}
        searchQuery={searchQuery}
      />
    </>
  );
};

export default Database;
