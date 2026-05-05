import { Table, DebouncedSearchBox, Card, DateRangeFilter } from '@tb/cybersio-platform-shared';
import { OnlineSessionsHeaderCells, SessionHeaderCells } from './OnlineSessionsHeaderCells';
import { useState, useEffect } from 'react';
import ConfirmDialog from '../../../utils/delete_table_item';
import { toast } from 'react-hot-toast';
import { postApiData } from '../../../utils/api_new';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';

const OnlineSessions = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  });
  const [reload, setReload] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState({ id: null, user: '' });

  const onTerminateClick = (id, user) => {
    setPendingDelete({ id, user });
    setDeleteDialogOpen(true);
  };

  const onPauseClick = async (id, user, taskName) => {
    try {
      const data = await postApiData(PAM_BACKEND_API.TOGGLE_LOCK_SESSION, {
        session_id: id,
        task_name: taskName
      });

      if (data?.status === 200) {
        toast.success(`Session ${taskName === 'lock_session' ? 'paused' : 'resumed'} successfully`);
      }
    } catch {
      toast.error(`Failed to ${taskName === 'lock_session' ? 'pause' : 'resume'} session ${user}`);
    }
  };

  const confirmDelete = async () => {
    try {
      const data = await postApiData(
        PAM_BACKEND_API.KILL_SESSION,
        [pendingDelete.id]
      );

      if (data?.status === 200) {
        toast.success(`Session ${pendingDelete.user} terminated successfully`);
        setReload(prev => !prev);
      }
    } catch {
      toast.error(`Failed to terminate session ${pendingDelete.user}`);
    }

    setDeleteDialogOpen(false);
    setPendingDelete({ id: null, user: '' });
  };

  // 🔁 Refresh table when filters change
  useEffect(() => {
    setReload(prev => !prev);
  }, [searchQuery, dateRange.startDate, dateRange.endDate]);

  return (
    <>
      <Card className="flex justify-between mb-4 gap-4">
        <DebouncedSearchBox
          setSearchQuery={setSearchQuery}
          placeholder="Session Name..."
        />
        <DateRangeFilter
          dateRange={dateRange}
          setDateRange={setDateRange}
        />
      </Card>

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Terminate Session"
        message={`Do you want to terminate session ${pendingDelete.user}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setPendingDelete({ id: null, user: '' });
        }}
        confirmLabel="Terminate"
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.ONLINE_SESSIONS}
        allColumns={SessionHeaderCells()}
        columns={OnlineSessionsHeaderCells(onTerminateClick, onPauseClick)}
        pagination
        max={10}
        refreshTrigger={reload}
        searchQuery={searchQuery}
        startDate={dateRange.startDate}
        endDate={dateRange.endDate}
      />
    </>
  );
};

export default OnlineSessions;
