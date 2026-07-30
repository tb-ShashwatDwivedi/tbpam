import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { useCallback, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { AssetRequestWorkflowLogsHeaderCells } from './workflow/AssetRequestWorkflowLogsHeaderCells';
import WorkflowLogDetailModal from './workflow/WorkflowLogDetailModal';

const LOG_STATUS_OPTIONS = [
  { label: 'All statuses', value: '' },
  { label: 'Pending', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'On Hold', value: 'hold' },
];

const WorkflowPolicies = () => {
  const [logsSearchQuery, setLogsSearchQuery] = useState('');
  const [logsStatusFilter, setLogsStatusFilter] = useState('');
  const [logsRefreshKey, setLogsRefreshKey] = useState(0);
  const [selectedLog, setSelectedLog] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const handleViewLog = useCallback((log) => {
    setSelectedLog(log);
    setDetailOpen(true);
  }, []);

  const handleStatusFilterChange = useCallback((value) => {
    setLogsStatusFilter(value);
    setLogsRefreshKey((k) => k + 1);
  }, []);

  const logsExtraParams = useMemo(
    () => ({
      status: logsStatusFilter,
    }),
    [logsStatusFilter]
  );

  const workflowLogColumns = useMemo(
    () => AssetRequestWorkflowLogsHeaderCells(handleViewLog),
    [handleViewLog]
  );

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">Workflow Policies</h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Review asset access request workflow activity and audit trail
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLogsRefreshKey((k) => k + 1)}
          className="btn btn-secondary inline-flex items-center gap-2 whitespace-nowrap"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-4">
        <div className="max-w-md flex-1">
          <DebouncedSearchBox
            setSearchQuery={setLogsSearchQuery}
            placeholder="Search by request ID, asset, user, or comments..."
          />
        </div>
        <div className="w-full sm:w-48">
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
            Status filter
          </label>
          <select
            value={logsStatusFilter}
            onChange={(e) => handleStatusFilterChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-950 px-3 py-2 text-sm text-gray-900 dark:text-gray-100"
          >
            {LOG_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value || 'all'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Table
        apiEndpoint={PAM_BACKEND_API.ASSET_REQUEST_LOGS_ENDPOINT}
        pagination={true}
        max={10}
        searchQuery={logsSearchQuery}
        extraParams={logsExtraParams}
        refreshTrigger={logsRefreshKey}
        columns={workflowLogColumns}
        showColumnSelector={false}
        emptyMessage="No workflow logs found"
      />

      <WorkflowLogDetailModal
        isOpen={detailOpen}
        onClose={() => {
          setDetailOpen(false);
          setSelectedLog(null);
        }}
        log={selectedLog}
      />
    </>
  );
};

export default WorkflowPolicies;
