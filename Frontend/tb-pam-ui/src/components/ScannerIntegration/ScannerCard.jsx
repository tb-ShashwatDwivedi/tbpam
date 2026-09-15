import {
  Shield,
  Power,
  Pencil,
  Trash2,
  Server,
  KeyRound,
  Clock,
  HardDrive,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import {
  getAuthLabel,
  getFailureActionLabel,
  getHealthStatusMeta,
  getScannerTypeLabel,
} from './scannerConstants';

const DetailItem = ({ icon: Icon, label, value }) => (
  <div className="min-w-0">
    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </div>
    <p className="mt-1 truncate text-sm font-medium text-slate-900 dark:text-white" title={value}>
      {value}
    </p>
  </div>
);

const ScannerCard = ({ scanner, onEdit, onDelete, onToggleStatus }) => {
  const health = getHealthStatusMeta(scanner.healthStatus);
  const isActive = scanner.status === 'active';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/50">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
            <Shield className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
              {scanner.name}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {getScannerTypeLabel(scanner.scannerType)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${health.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${health.dotClass}`} />
            {health.label}
          </span>
          
          <button
            type="button"
            onClick={() => onEdit?.(scanner)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Edit scanner"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete?.(scanner)}
            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
            title="Delete scanner"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <DetailItem icon={Server} label="Endpoint" value={scanner.endpoint} />
        <DetailItem icon={Server} label="Port" value={String(scanner.port)} />
        <DetailItem icon={KeyRound} label="Auth" value={getAuthLabel(scanner.authentication)} />
        <DetailItem
          icon={Lock}
          label="TLS"
          value={scanner.tlsEnabled ? 'Enabled' : 'Disabled'}
        />
        <DetailItem
          icon={Clock}
          label="Conn. Timeout"
          value={`${scanner.connectionTimeoutSec}s`}
        />
        <DetailItem icon={Clock} label="Scan Timeout" value={`${scanner.scanTimeoutSec}s`} />
        <DetailItem
          icon={HardDrive}
          label="Max File Size"
          value={`${scanner.maxFileSizeMb} MB`}
        />
        <DetailItem
          icon={AlertTriangle}
          label="Failure Action"
          value={getFailureActionLabel(scanner.failureAction)}
        />
      </div>
    </div>
  );
};

export default ScannerCard;
