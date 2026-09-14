import React, { useState } from 'react'
import { Plus, Trash2, Upload } from 'lucide-react'
import {
  api,
  DetailsContent,
  DetailsDrawer,
  FormInput,
  FormSelect,
  getBackendAPI,
  Modal,
  SearchInput,
  Table,
} from '@tb/cybersio-platform-shared'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import {
  assetHeaderCells,
  mapAssetRowToFormValues,
} from '../../components/headerCells/AssetHeaderCells'
import { deleteData } from '../../components/api/fetchApi'
import BulkImportAssets from './BulkImportAssets'
import toast from 'react-hot-toast'

function Assets() {
  const [searchQuery, setSearchQuery] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [selectedRows, setSelectedRows] = useState([])
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [isAddNodeModalOpen, setIsAddNodeModalOpen] = useState(false)
  /** When set, modal is editing an existing asset (PUT); when null, create (POST). */
  const [editingAssetId, setEditingAssetId] = useState(null)
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedAsset, setSelectedAsset] = useState(null)
  const [formValues, setFormValues] = useState({
    user_name: '',
    asset_name: '',
    ip_address: '',
    mac_address: '',
    asset_type: 'VM',
    protocol: 'ssh',
    password: '',
    operating_system: '',
  })

  const handleSearch = (term) => {
    const t = term || ''
    setSearchQuery(t)
    setInputValue(t)
  }

  const handleOpenAddNode = () => {
    setEditingAssetId(null)
    setFormValues({
      user_name: '',
      asset_name: '',
      ip_address: '',
      mac_address: '',
      asset_type: 'VM',
      protocol: 'ssh',
      password: '',
      operating_system: '',
    })
    setIsAddNodeModalOpen(true)
  }

  const handleEditAsset = (row) => {
    const id = row?.asset_id ?? row?.assetId ?? row?.id
    if (id == null || id === '') {
      toast.error('Cannot edit this row: missing asset id.')
      return
    }
    setEditingAssetId(id)
    // Merge into existing state so only the relevant fields get updated
    setFormValues((prev) => ({ ...prev, ...mapAssetRowToFormValues(row) }))
    setIsAddNodeModalOpen(true)
  }

  const handleViewAsset = (row) => {
    const { password, asset_id, last_seen_at, ...rest } = row || {};
    setSelectedAsset(rest);
  };
 
  const closeNodeModal = () => {
    setIsAddNodeModalOpen(false)
    setEditingAssetId(null)
  }

  const handleSaveNode = async (e) => {
    e.preventDefault()
    if (
      !formValues.user_name ||
      !formValues.asset_name ||
      !formValues.ip_address ||
      !formValues.protocol
    ) {
      toast.error(
        'Please fill in all required fields (user_name, asset_name, ip_address, protocol).'
      )
      return
    }
    if (!editingAssetId && !formValues.password) {
      toast.error('Password is required when creating a new node.')
      return
    }

    try {
      setIsSubmitting(true)
      const backend = await getBackendAPI()
      const base = backend.replace(/\/$/, '')

      if (editingAssetId) {
        const payload = { ...formValues }
        if (!String(payload.password || '').trim()) {
          delete payload.password
        }
        await api.put(`${base}${API.UPDATE_ASSET(editingAssetId)}`, payload)
        toast.success('Asset updated successfully.')
      } else {
        await api.post(`${base}${API.CREATE_ASSETS}`, formValues)
        toast.success('Assest added successfully.')
      }
      closeNodeModal()
      setRefreshTrigger((v) => v + 1)
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
        err?.message ||
        (editingAssetId ? 'Failed to update asset.' : 'Failed to create node.')
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteAssets = async () => {
    if (!selectedRows.length) return
    const confirmed = window.confirm(
      `Delete ${selectedRows.length} selected asset(s)? This cannot be undone.`
    )
    if (!confirmed) return

    try {
      setDeleteLoading(true)
      await deleteData(API.DELETE_ASSETS, {
        asset_ids: selectedRows,
      })
      toast.success('Assets deleted successfully.')
      setRefreshTrigger((v) => v + 1)
      setSelectedRows([])
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete assets.')
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Header
            heading="Assets"
            description="Manage system assets and add new nodes."
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsBulkUploadModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
            >
              <Upload className="w-4 h-4" />
              Upload CSV
            </button>
            <button
              type="button"
              onClick={handleOpenAddNode}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Node
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 max-w-4xl">
          <div className="flex-1 min-w-[200px] max-w-md">
            <SearchInput
              value={inputValue}
              onChange={setInputValue}
              onSearch={handleSearch}
              placeholder="Search assets..."
              dynamicButton={false}
              searchHistory="assetsRecentSearches"
            />
          </div>
          <button
            type="button"
            onClick={handleDeleteAssets}
            disabled={selectedRows.length === 0 || deleteLoading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-b from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 border border-red-400/90 shadow-md shadow-red-500/30 dark:shadow-red-900/40 dark:border-red-400/50 transition-all shrink-0 disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none"
          >
            <Trash2 className="w-4 h-4" strokeWidth={2.25} />
            {deleteLoading ? 'Deleting…' : 'Delete'}
          </button>
        </div>

        <Table
          apiEndpoint={API.ASSETS}
          columns={assetHeaderCells(handleEditAsset, handleViewAsset)}
          searchQuery={searchQuery}
          refreshTrigger={refreshTrigger}
          max={50}
          enableRowSelection
          selectedRows={selectedRows}
          setSelectedRows={setSelectedRows}
          rowIdKey="asset_id"
          showColumnSelector={false}
          pagination
          showTotal={true}
          totalLabel="Total Assets"
          emptyMessage="No assets found."
        />
        <Modal
          isOpen={isAddNodeModalOpen}
          onClose={closeNodeModal}
          title={editingAssetId ? 'Edit Node' : 'Add Node'}
          size="md"
        >
          <form onSubmit={handleSaveNode} className="space-y-4">
            <div className="space-y-4">
             
              <FormInput
                label="Asset Name"
                type="text"
                value={formValues.asset_name}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, asset_name: e.target.value }))
                }
                required
                size="sm"
              />
              <FormInput
                label="IP Address"
                type="text"
                value={formValues.ip_address}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, ip_address: e.target.value }))
                }
                required
                size="sm"
              />
              <FormInput
                label="MAC Address"
                type="text"
                value={formValues.mac_address}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, mac_address: e.target.value }))
                }
                size="sm"
              />
              <FormSelect
                label="Asset Type"
                value={formValues.asset_type}
                onChange={(e) =>
                  setFormValues((prev) => ({
                    ...prev,
                    asset_type: e.target.value,
                  }))
                }
                options={[
                  { label: 'VM', value: 'VM' },
                  { label: 'Laptop', value: 'LAPTOP' },
                  { label: 'Network', value: 'NETWORK' },
                  { label: 'Other', value: 'OTHER' },
                ]}
                size="sm"
              />
              <FormSelect
                label="Protocol"
                value={formValues.protocol}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, protocol: e.target.value }))
                }
                options={[
                  { label: 'SSH', value: 'ssh' },
                  { label: 'WINRM', value: 'winrm' },
                  { label: 'Other', value: 'other' },
                ]}
                required
                size="sm"
              />
              <FormSelect
                label="Operating System"
                value={formValues.operating_system}
                onChange={(e) =>
                  setFormValues((prev) => ({
                    ...prev,
                    operating_system: e.target.value,
                  }))
                }
                options={[
                  { label: 'Ubuntu', value: 'UBUNTU' },
                  { label: 'Debian', value: 'DEBIAN' },
                  { label: 'CentOS', value: 'CENTOS' },
                  { label: 'Red Hat', value: 'REDHAT' },
                  { label: 'Amazon Linux', value: 'AMAZON_LINUX' },
                  { label: 'Windows', value: 'WINDOWS' },
                  { label: 'SUSE', value: 'SUSE' },
                  { label: 'Other', value: 'OTHER' },
                ]}
                size="sm"
              />
               <FormInput
                label="User Name"
                type="text"
                value={formValues.user_name}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, user_name: e.target.value }))
                }
                required
                size="sm"
              />
              <FormInput
                label="Password"
                type="password"
                value={formValues.password}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, password: e.target.value }))
                }
                required={!editingAssetId}
                helpText={
                  editingAssetId
                    ? 'Leave blank to keep the current password unchanged.'
                    : undefined
                }
                size="sm"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeNodeModal}
                className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting
                  ? editingAssetId
                    ? 'Saving...'
                    : 'Creating...'
                  : editingAssetId
                    ? 'Save'
                    : 'Create'}
              </button>
            </div>
          </form>
        </Modal>

        <BulkImportAssets
          isOpen={isBulkUploadModalOpen}
          onClose={() => setIsBulkUploadModalOpen(false)}
          onImported={() => setRefreshTrigger((v) => v + 1)}
        />
      </div>
      <DetailsDrawer
        title="Asset Details"
        isOpen={selectedAsset}
        onClose={() => setSelectedAsset(null)}
      >
        <DetailsContent selectedData={selectedAsset} />
      </DetailsDrawer>
    </>
  )
}

export default Assets