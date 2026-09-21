import { useCallback, useEffect, useMemo, useState } from 'react';
import { Table, Loader } from '@tb/cybersio-platform-shared';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, patchApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { FileReviewHeaderCells } from './FileReviewHeaderCells';
import FileReviewModal from './FileReviewModal';
import { isAdminReviewQueueRow } from './fileActivityLogConstants';

const PAGE_SIZE = 10;

const resolvePageNumber = (arg1, arg2) => {
  const candidate =
    arg2 ??
    (arg1 && typeof arg1 === 'object'
      ? arg1.selected ?? arg1.page ?? arg1.currentPage
      : arg1);
  const parsed = Number.parseInt(candidate, 10);
  if (Number.isFinite(parsed)) return Math.max(0, parsed);
  return 0;
};

const FileReviewQueue = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const response = await getApiData(
        PAM_BACKEND_API.FILE_SCAN_EVENTS(page + 1, PAGE_SIZE, {
          forReview: 'true',
        }),
      );
      const raw = Array.isArray(response?.data) ? response.data : [];
      const reviewRows = raw.filter(isAdminReviewQueueRow);
      setRows(reviewRows);
      setTotal(
        reviewRows.length === raw.length
          ? (response?.pagination?.total ?? reviewRows.length)
          : reviewRows.length,
      );
      setLastUpdatedAt(new Date());
    } catch (err) {
      console.error('Fetch file review queue failed:', err);
      if (!silent) {
        toast.error(err?.response?.data?.message || 'Failed to load files pending review');
        setRows([]);
        setTotal(0);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchData();
    const interval = window.setInterval(() => fetchData({ silent: true }), 10000);
    return () => window.clearInterval(interval);
  }, [fetchData]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const handleSubmit = async ({ decision, comment }) => {
    if (!selected?.id) return;
    setSaving(true);
    try {
      const response = await patchApiData(PAM_BACKEND_API.FILE_SCAN_EVENT_REVIEW(selected.id), {
        decision,
        comment,
      });
      toast.success(response?.message || (decision === 'approve' ? 'File approved' : 'File rejected'));
      setSelected(null);
      await fetchData({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record review decision');
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo(() => FileReviewHeaderCells(setSelected), []);

  if (loading && rows.length === 0) {
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <ShieldAlert className="h-6 w-6 text-blue-600" />
            File Review
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Files held for administrator review, including approved, rejected, and session-closed items.
            Clean automatic transfers stay in File Activity Log.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Auto-refreshes every 10 seconds
            {lastUpdatedAt ? ` · Last updated ${lastUpdatedAt.toLocaleTimeString()}` : ''}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary whitespace-nowrap"
          onClick={() => fetchData()}
          disabled={loading}
        >
          <RefreshCw className={`mr-1 inline h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
        {total} in review
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        <Table
          data={rows}
          columns={columns}
          showColumnSelector={false}
          max={PAGE_SIZE}
          pagination
          total={total}
          page={page}
          onPageChange={handlePageChange}
          externalPagination
          loading={loading}
          dataLoading={loading}
          emptyMessage="No review history"
        />
      </div>

      <FileReviewModal
        isOpen={Boolean(selected)}
        file={selected}
        saving={saving}
        onClose={() => {
          if (!saving) setSelected(null);
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
};

export default FileReviewQueue;
