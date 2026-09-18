import { useCallback, useEffect, useMemo, useState } from 'react';
import { Table, Loader } from '@tb/cybersio-platform-shared';
import { LayoutGrid, LayoutList, Plus, RefreshCw, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import ConfirmDialog from '../../utils/delete_table_item';
import { deleteApiData, getApiData, postApiData, putApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import AddScannerModal from './AddScannerModal';
import ScannerCard from './ScannerCard';
import { ScannerHeaderCells } from './ScannerHeaderCells';
import { SCANNER_TYPE_OPTIONS } from './scannerConstants';
const PAGE_SIZE = 10;
const VIEW_CARDS = 'cards';
const VIEW_TABLE = 'table';

const resolvePageNumber = (arg1, arg2) => {
  if (typeof arg2 === 'number' && !Number.isNaN(arg2)) return arg2;
  if (typeof arg1 === 'number' && !Number.isNaN(arg1)) return arg1;
  if (arg1 && typeof arg1 === 'object' && typeof arg1.selected === 'number') {
    return arg1.selected;
  }
  return 0;
};

const ScannerIntegration = () => {
  const [scanners, setScanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [healthChecking, setHealthChecking] = useState(false);
  const [viewMode, setViewMode] = useState(VIEW_CARDS);
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingScanner, setEditingScanner] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const refreshHealthForScanners = useCallback(async (list, { notify = false } = {}) => {
    if (!list?.length) return;

    setHealthChecking(true);
    try {
      const results = await Promise.all(
        list.map((scanner) =>
          postApiData(PAM_BACKEND_API.SCANNER_HEALTH_CHECK(scanner.id)).catch((err) => ({
            success: false,
            message: err?.response?.data?.message || 'Health check failed',
            scannerId: scanner.id,
          }))
        )
      );

      const refreshed = await getApiData(PAM_BACKEND_API.SCANNERS);
      setScanners(Array.isArray(refreshed?.data) ? refreshed.data : list);

      if (notify) {
        const failed = results.filter((r) => r && r.success === false);
        if (failed.length === 0) {
          toast.success('Scanner health updated');
        } else {
          toast.error(`${failed.length} scanner(s) reported unhealthy or unreachable`);
        }
      }
    } catch (err) {
      if (notify) {
        toast.error(err?.response?.data?.message || 'Failed to check scanner health');
      }
    } finally {
      setHealthChecking(false);
    }
  }, []);

  const fetchScanners = useCallback(
    async ({ skipHealthCheck = false } = {}) => {
      let list = [];
      try {
        setLoading(true);
        const response = await getApiData(PAM_BACKEND_API.SCANNERS);
        list = Array.isArray(response?.data) ? response.data : [];
        setScanners(list);
      } catch (err) {
        console.error('Fetch scanners failed:', err);
        toast.error(err?.response?.data?.message || 'Failed to load scanners');
        setScanners([]);
      } finally {
        setLoading(false);
      }

      if (!skipHealthCheck && list.length > 0) {
        await refreshHealthForScanners(list);
      }
    },
    [refreshHealthForScanners]
  );

  const runHealthChecks = useCallback(async () => {
    if (!scanners.length) {
      toast.error('No scanners configured');
      return;
    }
    await refreshHealthForScanners(scanners, { notify: true });
  }, [scanners, refreshHealthForScanners]);

  useEffect(() => {
    fetchScanners();
  }, [fetchScanners]);

  const usedScannerTypes = useMemo(
    () => new Set(scanners.map((s) => s.scannerType).filter(Boolean)),
    [scanners]
  );

  const canAddScanner = usedScannerTypes.size < SCANNER_TYPE_OPTIONS.length;

  const stats = useMemo(() => {
    const healthy = scanners.filter((s) => s.healthStatus === 'healthy').length;
    const unhealthy = scanners.filter((s) =>
      ['unhealthy', 'degraded'].includes(s.healthStatus)
    ).length;
    return { total: scanners.length, healthy, unhealthy };
  }, [scanners]);

  const paginatedScanners = useMemo(() => {
    const start = page * PAGE_SIZE;
    return scanners.slice(start, start + PAGE_SIZE);
  }, [scanners, page]);

  const openCreateModal = () => {
    if (!canAddScanner) {
      toast.error('Antimalware and sandbox scanners are already configured — edit an existing one');
      return;
    }
    setEditingScanner(null);
    setModalOpen(true);
  };

  const openEditModal = (scanner) => {
    setEditingScanner(scanner);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingScanner(null);
  };

  const handleSaveScanner = async (formData) => {
    if (editingScanner?.id) {
      const response = await putApiData(
        PAM_BACKEND_API.SCANNER_BY_ID(editingScanner.id),
        formData
      );
      toast.success(response?.message || 'Scanner updated successfully');
    } else {
      const response = await postApiData(PAM_BACKEND_API.SCANNERS, formData);
      toast.success(response?.message || 'Scanner added successfully');
    }
    await fetchScanners({ skipHealthCheck: true });
  };

  const handleToggleStatus = useCallback(
    async (scanner) => {
      if (!scanner?.id) return;
      const nextStatus = scanner.status === 'active' ? 'inactive' : 'active';
      try {
        const response = await putApiData(PAM_BACKEND_API.SCANNER_BY_ID(scanner.id), {
          status: nextStatus,
        });
        toast.success(response?.message || 'Scanner status updated');
        await fetchScanners({ skipHealthCheck: true });
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Failed to update scanner status');
      }
    },
    [fetchScanners]
  );

  const handleDeleteClick = (scanner) => {
    setPendingDelete(scanner);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!pendingDelete?.id) return;
    try {
      const response = await deleteApiData(PAM_BACKEND_API.SCANNER_BY_ID(pendingDelete.id));
      toast.success(response?.message || 'Scanner deleted successfully');
      setDeleteDialogOpen(false);
      setPendingDelete(null);
      await fetchScanners({ skipHealthCheck: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete scanner');
    }
  };

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const tableColumns = useMemo(
    () => ScannerHeaderCells(openEditModal, handleDeleteClick, handleToggleStatus),
    [handleToggleStatus]
  );

  if (loading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-slate-900 dark:text-white">
            Scanner Integration
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            One antimalware and one sandbox scanner. Uncovered file types go to CAPE when sandbox is configured.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {scanners.length > 0 ? (
            <button
              type="button"
              className="btn btn-secondary whitespace-nowrap"
              onClick={runHealthChecks}
              disabled={healthChecking}
            >
              <RefreshCw className={`mr-1 inline h-4 w-4 ${healthChecking ? 'animate-spin' : ''}`} />
              {healthChecking ? 'Checking...' : 'Check Health'}
            </button>
          ) : null}
          {canAddScanner ? (
            <button type="button" className="table-buttons whitespace-nowrap" onClick={openCreateModal}>
              <Plus className="mr-1 inline h-4 w-4" />
              Add Scanner
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          <Shield className="h-4 w-4 text-blue-500" />
          {stats.total} Scanner{stats.total === 1 ? '' : 's'}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {stats.healthy} Healthy
        </span>
        {stats.unhealthy > 0 ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            {stats.unhealthy} Unhealthy
          </span>
        ) : null}
        {healthChecking ? (
          <span className="text-sm text-slate-500 dark:text-slate-400">Running health probes...</span>
        ) : null}
      </div>

      {/* Search bar disabled for now
      <DebouncedSearchBox placeholder="Search scanners..." />
      */}

      <div className="flex justify-end">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setViewMode(VIEW_CARDS)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              viewMode === VIEW_CARDS
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode(VIEW_TABLE)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              viewMode === VIEW_TABLE
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <LayoutList className="h-4 w-4" />
            Table
          </button>
        </div>
      </div>

      {viewMode === VIEW_CARDS ? (
        <>
          {paginatedScanners.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
              No scanners configured. Add an antimalware scanner for tbpam-core SFTP scanning.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {paginatedScanners.map((scanner) => (
                <ScannerCard
                  key={scanner.id}
                  scanner={scanner}
                  onEdit={openEditModal}
                  onDelete={handleDeleteClick}
                />
              ))}
            </div>
          )}

          {scanners.length > PAGE_SIZE ? (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={(page + 1) * PAGE_SIZE >= scanners.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <Table
          data={scanners}
          columns={tableColumns}
          showColumnSelector={false}
          max={PAGE_SIZE}
          pagination
          total={scanners.length}
          page={page}
          onPageChange={handlePageChange}
          externalPagination
          emptyMessage="No scanners found"
        />
      )}

      <AddScannerModal
        isOpen={modalOpen}
        onClose={closeModal}
        onSubmit={handleSaveScanner}
        editingScanner={editingScanner}
        existingScanners={scanners}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Scanner"
        message={`Do you want to delete "${pendingDelete?.name || 'this scanner'}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setPendingDelete(null);
        }}
      />
    </div>
  );
};

export default ScannerIntegration;
