import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { DeviceHeaderCells } from './DeviceHeaderCells.jsx';
import { useState, useContext } from 'react';
import AssetsForm from '../AssetsForm.jsx';
import { HostPlatformsContext } from '../Assets.jsx';
import EditDevice from './EditDevice.jsx';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api.js';
import ConfirmDialog, { handleDeleteRow } from '../../../utils/delete_table_item.js';

const Device = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const { nodes,devicePlatforms,processing }= useContext(HostPlatformsContext)

  const [deviceEditId, setDeviceEditId] = useState(null)
  const [isEdit, setIsEdit] = useState(false)
  const [createFormOpen, setCreateFormOpen] = useState(false)
  const [reload, setReload] = useState(false)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })
  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }
  const confirmDelete = () => {
    if (!pendingDelete.id) return
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_DEVICE, {
      successMessage: "Device deleted successfully",
      errorMessage: "Could not delete device",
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
            Devices
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage device assets
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Device Name..." />
          </div>
          <button className='table-buttons' onClick={() => setCreateFormOpen(true)}>Create</button>
        </div>
      </div>
      {createFormOpen && <AssetsForm type="Device" isOpen={createFormOpen} setIsOpen={setCreateFormOpen} platforms={devicePlatforms} nodes={nodes} processing={processing} setReload={setReload} reload={reload}/>}
      {isEdit && <EditDevice deviceId={deviceEditId} setReload={setReload} setIsEdit={setIsEdit} isEdit={isEdit}/>}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Device"
        message={`Do you want to delete device ${pendingDelete?.name}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.DEVICES}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={DeviceHeaderCells(setDeviceEditId, setIsEdit, onDeleteClick)}
        searchQuery={searchQuery}
        refreshTrigger={reload}
      />
    </>
  );
};

export default Device;
