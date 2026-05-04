import { Table, DebouncedSearchBox, Card, DateRangeFilter } from '@tb/cybersio-platform-shared';
import { FileTransferHeaderCells } from './FileTransferHeaderCells';
import { useState } from 'react';
import { exportLogs } from '../../../utils/export_logs';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';

const FileTransfer = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  })
  
  return (
    <>
      <Card className='flex justify-between mb-4'>
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Session Name..." />
        <DateRangeFilter dateRange={dateRange} setDateRange={setDateRange} />
      </Card>
      <Table
        apiEndpoint={"/v1/tbpam/file-transfers"}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={FileTransferHeaderCells()}
        searchQuery={searchQuery}
        startDate={dateRange.endDate !== '' ? dateRange.startDate : ''}
        endDate={dateRange.startDate !== '' ? dateRange.endDate : ''}
        showExportButton={true}
        onExport={()=>exportLogs(PAM_BACKEND_API.EXPORT_FILE_TRANSFER_LOGS)}
      />
    </>
  );
};

export default FileTransfer;


