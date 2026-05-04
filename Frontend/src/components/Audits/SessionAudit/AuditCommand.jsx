import { Table, DebouncedSearchBox, Card, DateRangeFilter } from '@tb/cybersio-platform-shared';
import { AuditCommandHeaderCells } from './AuditCommandHeaderCells';
import { useState } from 'react';
const AuditCommand = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  })
  
  return (
    <>
      <Card className='flex justify-between mb-4'>
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Command Name..." />
        <DateRangeFilter dateRange={dateRange} setDateRange={setDateRange} />
      </Card>
      <Table
        apiEndpoint={"/v1/tbpam/session-commands"}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={AuditCommandHeaderCells()}
        searchQuery={searchQuery}
        startDate={dateRange.endDate !== '' ? dateRange.startDate : ''}
        endDate={dateRange.startDate !== '' ? dateRange.endDate : ''}
      />
    </>
  );
};

export default AuditCommand;


