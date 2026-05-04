import React, { useState } from 'react'
import { Table } from '@tb/cybersio-platform-shared';
import { AccountHeaderCells } from './AccoutHeaderCells';
import CreateAccount from './CreateAccount';
import EditAccount from './EditAccount';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import ConfirmDialog, { handleDeleteRow } from '../../utils/delete_table_item';

const Accounts = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [editAccount, setEditAccount] = useState(false);
  const [account_id, setAccountId] = useState(null)
  const [reload, setReload] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })
  
  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }

  const confirmDelete = () => {
    if (!pendingDelete.id) return
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_ACCOUNT, {
      successMessage: "Account deleted successfully",
      errorMessage: "Could not delete account",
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
            Accounts
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Manage accounts
          </p>
        </div> 
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <button className='table-buttons' onClick={() => 
            setIsOpen(true)
            }>Create </button>
        </div>
      </div>
      
      {isOpen && (
        <CreateAccount
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          onSuccess={() => {
            setReload(!reload)
            // setShowCreateAccount(false)
          }}
        />
      )}
      {editAccount && isOpen && (
        <EditAccount
          editAccount={editAccount}
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          account_id={account_id}
          setEditAccount={setEditAccount}
          setReload={setReload}
          reload={reload}
        />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Account"
        message={`Do you want to delete account ${pendingDelete?.name}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />

      <Table
        columns={AccountHeaderCells(setIsOpen, setEditAccount, setAccountId, onDeleteClick)}
        apiEndpoint={PAM_BACKEND_API.ACCOUNTS}
        pagination={true}
        max={10}
        showColumnSelector={false}
        refreshTrigger={reload}
      />
    </>
  )
}

export default Accounts