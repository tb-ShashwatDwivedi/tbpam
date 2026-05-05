import React, {useState} from 'react'
import { Table, DebouncedSearchBox, Card, DateRangeFilter } from '@tb/cybersio-platform-shared';
import { PasswordUpdateLogsHeaderCells } from "./PasswordUpdateLogsHeaderCells"

const PasswordUpdateLogs = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  })
  
  return (
    <>
      <h1 className='text-2xl font-bold mb-4'>Password Update Logs</h1>
      <Card className='flex justify-between mb-4'>
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="User Name..." />
        <DateRangeFilter dateRange={dateRange} setDateRange={setDateRange} />
      </Card>
      <Table
        apiEndpoint={"/v1/tbpam/password-change-logs"}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={PasswordUpdateLogsHeaderCells()}
        searchQuery={searchQuery}
        startDate={dateRange.endDate !== '' ? dateRange.startDate : ''}
        endDate={dateRange.startDate !== '' ? dateRange.endDate : ''}
              />
    </>
  )
}

export default PasswordUpdateLogs