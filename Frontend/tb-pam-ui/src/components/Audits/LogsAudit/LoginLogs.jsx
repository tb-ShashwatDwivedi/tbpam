import React from 'react'
import { Table, DebouncedSearchBox, Card, DateRangeFilter } from '@tb/cybersio-platform-shared';
import { LoginLogsHeaderCells } from './LoginLogsHeaderCells';
import { useState } from 'react';
import { exportLogs } from '../../../utils/export_logs';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
const LoginLogs = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  })
  
  return (
    <>
      <h1 className='text-2xl font-bold mb-4'>Login Logs</h1>
      <Card className='flex justify-between mb-4'>
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="User Name..." />
        <DateRangeFilter dateRange={dateRange} setDateRange={setDateRange} />
      </Card>
      
      <Table
        apiEndpoint={"/v1/tbpam/login-logs"}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={LoginLogsHeaderCells()}
        searchQuery={searchQuery}
        startDate={dateRange.endDate !== '' ? dateRange.startDate : ''}
        endDate={dateRange.startDate !== '' ? dateRange.endDate : ''}
        showExportButton={true}
        onExport={()=>exportLogs(PAM_BACKEND_API.EXPORT_LOGIN_LOGS)}
      />
    </>
  )
}

export default LoginLogs