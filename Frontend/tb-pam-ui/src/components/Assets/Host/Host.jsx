import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { HostHeaderCells } from './HostHeaderCells';
import AssetsForm from '../AssetsForm';
import AssetsBulkUpload from '../AssetsBulkUpload';
import { HostPlatformsContext } from '../Assets';
import { useCallback, useContext, useState } from 'react';
import EditHost from './EditHost';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import ConfirmDialog, { handleDeleteRow } from '../../../utils/delete_table_item';

const Host = () => {
  const [isOpen, setIsOpen] = useState(false)
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false)
  const [reload, setReload] = useState(false)
  const [isEdit, setIsEdit] = useState(false)
  const [selectedConnectionIds, setSelectedConnectionIds] = useState(new Set());
  const [currentPageRows, setCurrentPageRows] = useState([]);
  const [hostId, setHostId] = useState(null)
  const { hostPlatforms, nodes, processing } = useContext(HostPlatformsContext)
  const [searchQuery, setSearchQuery] = useState('')


  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })

  const onToggleSelection = useCallback((connectionId) => {
    setSelectedConnectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(connectionId)) next.delete(connectionId);
      else next.add(connectionId);
      return next;
    });
  }, []);
  

  const onSelectAll = useCallback(() => {
    if (!currentPageRows.length) return;
    const ids = currentPageRows
      .map((r) => r?.identifier ?? "r?.id")
      .filter((id) => id != null);
    const allSelected = ids.every((id) => selectedConnectionIds.has(id));
    setSelectedConnectionIds((prev) => {
      const next = new Set(prev);
      if (allSelected) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  }, [currentPageRows, selectedConnectionIds]);

  const selectAllChecked =
    currentPageRows.length > 0 &&
    currentPageRows
      .map((r) => r?.identifier || "")
      .every((identifier) => identifier != null && selectedConnectionIds.has(identifier));
  const selectAllIndeterminate =
    currentPageRows.length > 0 &&
    !selectAllChecked &&
    currentPageRows.some(
      (r) => selectedConnectionIds.has(r?.identifier ?? "")
    );

  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }
  const confirmDelete = () => {
    if (!pendingDelete.id) return;
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_HOST(pendingDelete.id), {
      successMessage: `Asset ${pendingDelete.name || ''} deleted successfully`,
      errorMessage: `Could not delete Host ${pendingDelete.name || ''}`,
      onSuccess: () => setReload((prev) => !prev),
    })
    setDeleteDialogOpen(false)
    setPendingDelete({ id: null, name: '' })
    
  }

  const columns = HostHeaderCells({
    selectedConnectionIds,
    onToggleSelection,
    currentPageRows,
    onSelectAll,
    selectAllChecked,
    selectAllIndeterminate,
    setIsOpen,
    setIsEdit,
    setHostId,
    onDeleteClick,
  });

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className='text-3xl font-bold text-gray-700 dark:text-white mb-1'>
            Assets
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage assets
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Assets Name..." />
          </div>
          <button className='btn btn-secondary' onClick={() => setBulkUploadOpen(true)}>
            Bulk Upload (CSV)
          </button>
          <button className='table-buttons' onClick={() => setIsOpen(true)}>Create</button>
        </div>
      </div>

      {isOpen && (
        <AssetsForm type="host" platforms={hostPlatforms} nodes={nodes} processing={processing} setIsOpen={setIsOpen} isOpen={isOpen} setReload={setReload} reload={reload} />
      )}
      {bulkUploadOpen && (
        <AssetsBulkUpload
          isOpen={bulkUploadOpen}
          onClose={() => setBulkUploadOpen(false)}
          onSuccess={() => setReload((prev) => !prev)}
        />
      )}
      {isEdit && isOpen && (
        <EditHost isOpen={isOpen} setIsOpen={setIsOpen} hostId={hostId} setIsEdit={setIsEdit} setReload={setReload} reload={reload} />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Host"
        message={`Do you want to delete host ${pendingDelete?.name ?? ''}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.ASSET_PLATFORM}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={columns}
        refreshTrigger={reload}
        emptyMessage="No Assets found"
        searchQuery={searchQuery}
        setRowsData={setCurrentPageRows}
      />
    </>
  );
};

export default Host;
