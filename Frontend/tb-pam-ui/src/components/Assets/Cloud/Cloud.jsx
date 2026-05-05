import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { CloudHeaderCells } from './CloudHeaderCells';
import { useState, useContext } from 'react';
import AssetsForm from '../AssetsForm';
import EditCloud from './EditCloud.jsx';
import { HostPlatformsContext } from '../Assets';
import ConfirmDialog, { handleDeleteRow } from '../../../utils/delete_table_item';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';

const Cloud = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [createFormOpen, setCreateFormOpen] = useState(false)
  const [reload, setReload] = useState(false)
  const { cloudPlatforms, nodes, processing } = useContext(HostPlatformsContext)
  const [isEdit, setIsEdit] = useState(false)
  const [cloudEditId, setCloudEditId] = useState(null)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })
  const onDeleteClick = (id, name) => {
    setDeleteDialogOpen(true)
    setPendingDelete({ id, name })
  }
  const confirmDelete = () => {
    if (!pendingDelete.id) return
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_CLOUD, {
      successMessage: "Cloud asset deleted successfully",
      errorMessage: "Could not delete cloud asset",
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
            Cloud
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage cloud assets
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Cloud Name..." />
          </div>
          <button className='table-buttons' onClick={() => setCreateFormOpen(true)}>Create</button>
        </div>
      </div>

      {createFormOpen &&
        <AssetsForm
          type="Cloud"
          isOpen={createFormOpen}
          setIsOpen={setCreateFormOpen}
          platforms={cloudPlatforms}
          nodes={nodes}
          processing={processing}
          setReload={setReload}
          reload={reload} />
      }

      {isEdit && (
        <EditCloud cloudId={cloudEditId} setIsEdit={setIsEdit} setReload={setReload} reload={reload} />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Cloud"
        message={`Do you want to delete cloud ${pendingDelete?.name}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.CLOUDS}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={CloudHeaderCells(setCloudEditId, setIsEdit, onDeleteClick)}
        refreshTrigger={reload}
        searchQuery={searchQuery}
      />
    </>
  );
};

export default Cloud;


