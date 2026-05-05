import React from 'react'
import { Table } from '@tb/cybersio-platform-shared';

const VirtualAccountsHeaderCells = [
    {
        key: 'name',
        header: 'Name',
        flex: 1,
    },
    {
        key: 'username',
        header: 'Username',
        flex: 1,
        renderCell: (row) => {
            return (
                <div>
                    {row?.row?.username || "-"}
                </div>
            )
        }
    },
    {
        key: 'comment',
        header: 'Comment',
        flex: 1,
        renderCell: (row) => {
            return (
                <div>
                    {row?.row?.comment || "-"}
                </div>
            )
        }
    }
]
const VirtualAccounts = () => {
  return (
    <> 
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
          Virtual Accounts
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400">
          Manage virtual accounts
        </p>
      </div>
     
      <Table
        apiEndpoint="/v1/tbpam/virtual-accounts"
        columns={VirtualAccountsHeaderCells}
        pagination={true}
        max={10}
        showColumnSelector={false}
      />
    </>
  )
}

export default VirtualAccounts