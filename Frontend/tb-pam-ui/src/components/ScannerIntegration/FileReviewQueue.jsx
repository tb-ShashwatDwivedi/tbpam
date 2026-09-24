import { useCallback, useEffect, useMemo, useState } from 'react';
import { Table, Loader, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { Download, RefreshCw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, patchApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { exportLogs, EXPORT_FORMATS } from '../../utils/export_logs';
import { FileReviewHeaderCells } from './FileReviewHeaderCells';
import FileReviewModal from './FileReviewModal';
import {
  FILE_SCAN_EXPORT_COLUMNS,
  isAdminReviewQueueRow,
  toFileScanExportRow,
} from './fileActivityLogConstants';

const PAGE_SIZE = 10;

const DAY_OPTIONS = [
  { value: '1d', label: '1 day' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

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
  const [searchQuery, setSearchQuery] = useState('');
  const [exportDays, setExportDays] = useState('1d');
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);

  const listParams = useCallback(() => {
    const params = { forReview: 'true', interval: exportDays };
    if (searchQuery) params.search = searchQuery;
    return params;
  }, [exportDays, searchQuery]);

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const response = await getApiData(
        PAM_BACKEND_API.FILE_SCAN_EVENTS(page + 1, PAGE_SIZE, listParams()),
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
  }, [page, listParams]);

  useEffect(() => {
    fetchData();
    const interval = window.setInterval(() => fetchData({ silent: true }), 10000);
    return () => window.clearInterval(interval);
  }, [fetchData]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const handleExport = () => {
    exportLogs(PAM_BACKEND_API.FILE_SCAN_EVENTS_EXPORT, {
      ...listParams(),
      format: exportFormat,
      filenameBase: 'file_review',
      columns: FILE_SCAN_EXPORT_COLUMNS,
      transformRow: toFileScanExportRow,
    });
  };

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
      <div className="flex gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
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

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 p-4 dark:border-slate-700">
          <div className="w-full md:max-w-md">
            <DebouncedSearchBox
              setSearchQuery={(value) => {
                setSearchQuery(value);
                setPage(0);
              }}
              placeholder="Search file name, user, session ID..."
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 justify-end">
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Time range
              </span>
              <select
                value={exportDays}
                onChange={(e) => {
                  setExportDays(e.target.value);
                  setPage(0);
                }}
                className="block w-32 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                aria-label="Time range"
              >
                {DAY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                File type
              </span>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value)}
                className="block w-28 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                aria-label="Export format"
              >
                <option value={EXPORT_FORMATS.CSV}>CSV</option>
                <option value={EXPORT_FORMATS.PDF}>PDF</option>
              </select>
            </div>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-900 transition-colors"
              onClick={handleExport}
            >
              <Download className="w-4 h-4" />
              Export
            </button>
          </div>
        </div>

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
