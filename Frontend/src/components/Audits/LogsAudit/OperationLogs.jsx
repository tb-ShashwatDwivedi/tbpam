import React from 'react'
import { Table, DebouncedSearchBox, Card, DateRangeFilter } from '@tb/cybersio-platform-shared';
import { OperationLogsHeaderCells } from './OperationLogsHeaderCells'
import { useState } from 'react';
import { exportLogs } from '../../../utils/export_logs';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';

const OperationLogs = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  })

  return (
    <>
      <h1 className='text-2xl font-bold mb-4'>Operation Logs</h1>
      <Card className='flex justify-between mb-4'>
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Operation Name..." />
        <DateRangeFilter dateRange={dateRange} setDateRange={setDateRange} />
      </Card>
      <Table
        apiEndpoint={"/v1/tbpam/audits/operate-logs"}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={OperationLogsHeaderCells()}
        searchQuery={searchQuery}
        startDate={dateRange.endDate !== '' ? dateRange.startDate : ''}
        endDate={dateRange.startDate !== '' ? dateRange.endDate : ''}
        showExportButton={true}
        onExport={()=>exportLogs(PAM_BACKEND_API.EXPORT_OPERATE_LOGS)}
      />
    </>
  )
}

export default OperationLogs