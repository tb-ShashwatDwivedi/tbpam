import { useContext, useState } from 'react';
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { WebHeaderCells } from './WebHeaderCells.jsx';
import { HostPlatformsContext } from '../Assets.jsx';
import AssetsForm from '../AssetsForm.jsx';
import EditWeb from './EditWeb.jsx';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import ConfirmDialog, { handleDeleteRow } from '../../../utils/delete_table_item';

const Web = () => {
  const { webPlatforms, nodes, processing } = useContext(HostPlatformsContext)
  const [reload, setReload] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isEdit, setIsEdit] = useState(false)
  const [webId, setWebId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className='text-3xl font-bold text-gray-700 dark:text-white mb-1'>
            Web
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage web assets
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Web Name..." />
          </div>
          <button className='table-buttons' onClick={() => setIsOpen(true)}>Create</button>
        </div>
      </div>

      <AssetsForm type="web" platforms={webPlatforms} nodes={nodes} processing={processing} setIsOpen={setIsOpen} isOpen={isOpen} setReload={setReload} reload={reload} />
      {isEdit && (
        <EditWeb webId={webId} setIsEdit={setIsEdit} setReload={setReload} reload={reload} />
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
        apiEndpoint={PAM_BACKEND_API.WEBS}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={WebHeaderCells(setIsEdit, setWebId, onDeleteClick)}
        refreshTrigger={reload}
        searchQuery={searchQuery}
      />
    </>
  );
};

export default Web;
