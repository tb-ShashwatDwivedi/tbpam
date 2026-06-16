import React from 'react'
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { useState } from 'react';
import { GroupHeaderCells } from './GroupHeaderCells';
import ConfirmDialog, { handleDeleteRow } from '../../utils/delete_table_item';
import CreateGroup from './CreateGroup';
import EditGroup from './EditGroup';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

const Groups = () => {

  const [searchQuery, setSearchQuery] = useState("")
  const [isOpen, setIsOpen] = useState(false)
  const [editGroup, setEditGroup] = useState(false)
  const [group_id, setGroupId] = useState(null)
  const [reload, setReload] = useState(false)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState("")
  const onDeleteClick = (id) => {
    setDeleteDialogOpen(true)
    setPendingDelete(id)
  }

  const openCreateModal = () => {
    setGroupId(null)
    setEditGroup(false)
    setIsOpen(true)
  }

  const openEditModal = (id) => {
    if (!id) return
    setGroupId(id)
    setEditGroup(true)
    setIsOpen(true)
  }

  const closeModal = () => {
    setIsOpen(false)
    setEditGroup(false)
    setGroupId(null)
  }

  const confirmDelete = () => {
    if (!pendingDelete) return
    handleDeleteRow(pendingDelete,PAM_BACKEND_API.DELETE_GROUP(pendingDelete), {
      successMessage: "Group deleted successfully",
      errorMessage: "Failed to delete group",
      onSuccess: () => setReload((prev) => !prev),
    })
    setDeleteDialogOpen(false)
    setPendingDelete("")
  }
  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className='text-3xl font-bold text-gray-700 dark:text-white mb-1'>
            Groups
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage user groups and permissions
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search Groups..." />
          </div>
          <button onClick={openCreateModal} className='table-buttons'>
            Create
          </button>
        </div>
      </div>

      {isOpen && !editGroup && (
        <CreateGroup
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          setEditGroup={setEditGroup}
          editGroup={false}
          onClose={closeModal}
          onSuccess={() => setReload((prev) => !prev)}
        />
      )}

      {isOpen && editGroup && (
        <EditGroup
          key={group_id}
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          group_id={group_id}
          editGroup={editGroup}
          setEditGroup={setEditGroup}
          onClose={closeModal}
          setReload={setReload}
          reload={reload}
        />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Group"
        message={`Do you want to delete group ${pendingDelete}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete("")
        }}
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.GROUPS}
        showColumnSelector={false}
        max={12}
        key={reload}  
        columns={GroupHeaderCells(openEditModal, onDeleteClick)}
        pagination={true}
        className='mt-4'
        searchQuery={searchQuery}
      />
    </>
  )
}

export default Groups