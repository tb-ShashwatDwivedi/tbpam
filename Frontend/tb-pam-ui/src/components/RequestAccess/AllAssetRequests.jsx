import { useCallback, useEffect, useMemo, useState } from 'react';
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared';
import { RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, deleteApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { statusLabel, statusBadgeClass } from '../../utils/requestAccessUtils';
import {
  RequestStatsCards,
  REQUEST_STATUS_FILTER_ALL,
} from './RequestStatsCards';
import { RequestListHeaderCells } from './RequestListHeaderCells';
import AssetRequestReviewModal from './AssetRequestReviewModal';
import ConfirmDialog from '../../utils/delete_table_item';

const AllAssetRequests = () => {
  const [requestStats, setRequestStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    hold: 0,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(REQUEST_STATUS_FILTER_ALL);
  const [statsLoading, setStatsLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRequest, setReviewRequest] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteRequest, setDeleteRequest] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const statsRes = await getApiData(PAM_BACKEND_API.ASSET_REQUESTS_STATS);
      if (statsRes?.data) {
        setRequestStats({
          total: statsRes.data.total ?? 0,
          pending: statsRes.data.pending ?? 0,
          approved: statsRes.data.approved ?? 0,
          rejected: statsRes.data.rejected ?? 0,
          hold: statsRes.data.hold ?? 0,
        });
      }
    } catch (err) {
      console.error('All asset requests stats error:', err);
    } finally {
      setStatsLoading(false);
    }
  }, [reloadKey]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const refresh = () => setReloadKey((k) => k + 1);

  const tableExtraParams = useMemo(
    () => ({
      status: statusFilter === REQUEST_STATUS_FILTER_ALL ? '' : statusFilter,
    }),
    [statusFilter]
  );

  const columns = useMemo(
    () =>
      RequestListHeaderCells(statusLabel, statusBadgeClass, {
        onReview: (row) => {
          setReviewRequest(row);
          setReviewOpen(true);
        },
        deleteAllStatuses: true,
        onDelete: (row) => {
          setDeleteRequest(row);
          setDeleteOpen(true);
        },
      }),
    []
  );

  const handleConfirmDelete = async () => {
    if (!deleteRequest?.id) return;
    setDeleteLoading(true);
    try {
      const res = await deleteApiData(PAM_BACKEND_API.ASSET_REQUEST_BY_ID(deleteRequest.id));
      if (res?.success === false) {
        throw new Error(res?.message || 'Failed to cancel request');
      }
      toast.success(res?.message || 'Request cancelled');
      setDeleteOpen(false);
      setDeleteRequest(null);
      refresh();
    } catch (err) {
      console.error('Delete asset request error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to cancel request');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">All Asset Requests</h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Review and approve asset access requests from all users
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="btn btn-secondary inline-flex items-center gap-2"
          disabled={statsLoading}
        >
          <RefreshCw className={`h-4 w-4 ${statsLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <RequestStatsCards stats={requestStats} statusFilter={statusFilter} onFilterChange={setStatusFilter} />

      <div className="mb-4 max-w-md">
        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search all requests..." />
      </div>

      <Table
        apiEndpoint={PAM_BACKEND_API.ASSET_REQUESTS}
        pagination={true}
        max={10}
        searchQuery={searchQuery}
        extraParams={tableExtraParams}
        refreshTrigger={reloadKey}
        columns={columns}
        showColumnSelector={false}
        emptyMessage="No asset requests found"
      />

      <AssetRequestReviewModal
        isOpen={reviewOpen}
        onClose={() => {
          setReviewOpen(false);
          setReviewRequest(null);
        }}
        request={reviewRequest}
        canApprove={true}
        onSuccess={refresh}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Cancel request"
        message={`Cancel access request #${deleteRequest?.id} for ${deleteRequest?.asset_name}?`}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (deleteLoading) return;
          setDeleteOpen(false);
          setDeleteRequest(null);
        }}
      />
    </>
  );
};

export default AllAssetRequests;
