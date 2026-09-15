import { useCallback, useMemo, useState } from 'react';
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { LayoutGrid, LayoutList, Plus, ScanLine, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import ConfirmDialog from '../../utils/delete_table_item';
import AddScannerModal from './AddScannerModal';
import ScannerCard from './ScannerCard';
import { ScannerHeaderCells } from './ScannerHeaderCells';
import { MOCK_SCANNERS } from './scannerConstants';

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
  const [scanners, setScanners] = useState(MOCK_SCANNERS);
  const [viewMode, setViewMode] = useState(VIEW_CARDS);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingScanner, setEditingScanner] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const filteredScanners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scanners;

    return scanners.filter((scanner) =>
      [
        scanner.name,
        scanner.endpoint,
        scanner.scannerType,
        scanner.healthStatus,
        scanner.status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    );
  }, [scanners, searchQuery]);

  const stats = useMemo(() => {
    const healthy = scanners.filter((s) => s.healthStatus === 'healthy').length;
    const unhealthy = scanners.filter((s) => s.healthStatus === 'unhealthy').length;
    return {
      total: scanners.length,
      healthy,
      unhealthy,
    };
  }, [scanners]);

  const paginatedScanners = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredScanners.slice(start, start + PAGE_SIZE);
  }, [filteredScanners, page]);

  const openCreateModal = () => {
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
      setScanners((prev) =>
        prev.map((scanner) =>
          scanner.id === editingScanner.id
            ? { ...scanner, ...formData, id: editingScanner.id }
            : scanner
        )
      );
      toast.success('Scanner updated successfully');
      return;
    }

    setScanners((prev) => [
      ...prev,
      {
        ...formData,
        id: crypto.randomUUID(),
        healthStatus: 'unknown',
      },
    ]);
    toast.success('Scanner added successfully');
  };

  const handleToggleStatus = useCallback((scanner) => {
    if (!scanner?.id) return;
    setScanners((prev) =>
      prev.map((item) =>
        item.id === scanner.id
          ? { ...item, status: item.status === 'active' ? 'inactive' : 'active' }
          : item
      )
    );
    toast.success(
      scanner.status === 'active' ? 'Scanner deactivated' : 'Scanner activated'
    );
  }, []);

  const handleDeleteClick = (scanner) => {
    setPendingDelete(scanner);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (!pendingDelete?.id) return;
    setScanners((prev) => prev.filter((scanner) => scanner.id !== pendingDelete.id));
    toast.success('Scanner deleted successfully');
    setDeleteDialogOpen(false);
    setPendingDelete(null);
  };

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const tableColumns = useMemo(
    () => ScannerHeaderCells(openEditModal, handleDeleteClick, handleToggleStatus),
    [handleToggleStatus]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-slate-900 dark:text-white">
            
            Scanner Integration
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure and monitor enterprise malware scanning integrations
          </p>
        </div>
        <button type="button" className="table-buttons whitespace-nowrap" onClick={openCreateModal}>
          <Plus className="mr-1 inline h-4 w-4" />
          Add Scanner
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          <Shield className="h-4 w-4 text-blue-500" />
          {stats.total} Scanners
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {stats.healthy} Healthy
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          {stats.unhealthy} Unhealthy
        </span>
      </div>

      <div className="flex gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-md">
          <DebouncedSearchBox
            setSearchQuery={(value) => {
              setSearchQuery(value);
              setPage(0);
            }}
            placeholder="Search scanners..."
          />
        </div>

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
              No scanners found.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-2">
              {paginatedScanners.map((scanner) => (
                <ScannerCard
                  key={scanner.id}
                  scanner={scanner}
                  onEdit={openEditModal}
                  onDelete={handleDeleteClick}
                  onToggleStatus={handleToggleStatus}
                />
              ))}
            </div>
          )}

          {filteredScanners.length > PAGE_SIZE ? (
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
                disabled={(page + 1) * PAGE_SIZE >= filteredScanners.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <Table
          data={filteredScanners}
          columns={tableColumns}
          showColumnSelector={false}
          max={PAGE_SIZE}
          pagination
          total={filteredScanners.length}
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
