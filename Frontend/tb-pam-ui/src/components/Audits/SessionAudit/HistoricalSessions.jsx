import { Table, DebouncedSearchBox,Card, DateRangeFilter} from '@tb/cybersio-platform-shared';
import { HistoricalSessionsHeaderCells } from './HistoricalSessionsHeaderCells';
import { SessionHeaderCells } from './OnlineSessionsHeaderCells';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import { useState } from 'react';

const HistoricalSessions = () => {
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
        apiEndpoint={PAM_BACKEND_API.HISTORICAL_SESSIONS}
        allColumns={SessionHeaderCells()}
        max={10}
        pagination={true}
        columns={HistoricalSessionsHeaderCells()}
        searchQuery={searchQuery}
        startDate={dateRange.endDate !== '' ? dateRange.startDate : ''}
        endDate={dateRange.startDate !== '' ? dateRange.endDate : ''}
      />
    </>
  )
}

export default HistoricalSessions