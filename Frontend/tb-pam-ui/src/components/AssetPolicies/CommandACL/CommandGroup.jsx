import React, { useState } from 'react'
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared'
import { CommandGroupHeaderCells } from './CommandGroupHeaderCell.jsx'
import CreateCommandGroup from './CreateCommandGroup.jsx'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api.js'
import ConfirmDialog, { handleDeleteRow } from '../../../utils/delete_table_item.js'

const CommandGroup = () => {
  const [reload, setReload] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [createCommandGroup, setCreateCommandGroup] = useState(false)
  const [editCommandGroup, setEditCommandGroup] = useState(false)
  const [editCommandGroupData, setEditCommandGroupData] = useState(null)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: '' })
  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name })
    setDeleteDialogOpen(true)
  }
  const confirmDelete = () => {
    if (!pendingDelete.id) return
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_COMMAND_GROUP(pendingDelete.id), {
      successMessage: "Command group deleted successfully",
      errorMessage: "Could not delete command group",
      onSuccess: () => setReload((prev) => !prev),
    })
    setDeleteDialogOpen(false)
    setPendingDelete({ id: null, name: '' })
  }

  return (
    <>
      {createCommandGroup && <CreateCommandGroup isOpen={createCommandGroup} setIsOpen={setCreateCommandGroup} reload={reload} setReload={setReload} />}
      {editCommandGroup && (
        <CreateCommandGroup
          isOpen={editCommandGroup}
          setIsOpen={(open) => {
            setEditCommandGroup(open)
            if (!open) setEditCommandGroupData(null)
          }}
          commandGroupInfo={editCommandGroupData}
          reload={reload}
          setReload={setReload}
          isEdit={true}
        />
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className='text-3xl font-bold text-gray-700 dark:text-white mb-1'>
            Command Groups
          </h1>
          <p className='text-lg text-gray-500 dark:text-gray-400'>
            Group reusable command rules
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end items-center">
          <div className="w-80">
            <DebouncedSearchBox
              setSearchQuery={setSearchQuery}
              placeholder="Search Command Groups..."
            />
          </div>
          <button className='table-buttons' onClick={() => setCreateCommandGroup(true)}>Create</button>
        </div>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Command Group"
        message={`Do you want to delete command group ${pendingDelete?.name}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false)
          setPendingDelete({ id: null, name: '' })
        }}
      />
      
      <Table
        apiEndpoint={PAM_BACKEND_API.COMMAND_GROUPS}
        showColumnSelector={false}
        max={10}
        columns={CommandGroupHeaderCells(setEditCommandGroup, setEditCommandGroupData, onDeleteClick)}
        pagination={true}
        refreshTrigger={reload}
        searchQuery={searchQuery}
      />
    </>
  )
}

export default CommandGroup