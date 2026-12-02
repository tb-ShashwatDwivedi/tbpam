import React, { useState } from 'react'
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { UsersHeaderCells } from './UsersHeaderCells'
import EditUser from './EditUser'
import ConfirmDialog, { handleDeleteRow } from '../../utils/delete_table_item'
import toast from 'react-hot-toast'

const Users = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [user_id, setUserId] = useState(null)
  const [reload, setReload] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
const [pendingDelete, setPendingDelete] = useState("")

  const openEditModal = (id) => {
    setIsEditMode(true);
    setUserId(id);
    setIsOpen(true);
  };

  const closeModal = () => {
    setIsOpen(false);
    setIsEditMode(false);
    setUserId(null);
  };

  const onDeleteClick = (username) => {    
    setPendingDelete(username)
    setDeleteDialogOpen(true) 
  }
  const confirmDelete = () => {
    if (!pendingDelete) return;
    handleDeleteRow(pendingDelete, PAM_BACKEND_API.DELETE_USER(pendingDelete), {
      successMessage: "User deleted successfully",
      errorMessage: "Could not delete user",
      onSuccess: (response) => {
        /* The user also has to disappear from the identity service - when that
           did not work out, say so instead of showing a plain success. */
        const cybersio = response?.cybersioDelete;
        if (cybersio && cybersio.ok === false) {
          toast.error(
            cybersio.message ||
              "Deleted in tbPAM, but the user still exists in the identity service."
          );
        }
        setReload && setReload((prev) => !prev);
      },
    })
    setDeleteDialogOpen(false)
    setPendingDelete('')
  }

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className='text-3xl font-bold text-gray-700 dark:text-white mb-1'>
            Users
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage user accounts and permissions
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search Users..." />
          </div>
        </div>
      </div>

      {isEditMode && (
        <EditUser isOpen={isOpen} isEditMode={isEditMode} user_id={user_id} closeModal={closeModal} setReload={setReload} reload={reload} />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete User"
        message={`Do you want to delete user ${pendingDelete}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.USERS}
        showColumnSelector={false}
        max={10}
        columns={UsersHeaderCells(setUserId, openEditModal, onDeleteClick)}
        pagination={true}
        refreshTrigger={reload}
        searchQuery={searchQuery}
      />
    </>
  )
}

export default Users
