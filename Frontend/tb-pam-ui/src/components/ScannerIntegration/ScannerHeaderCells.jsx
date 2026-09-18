import { Edit, Power, Trash2 } from 'lucide-react';
import {
  getFailureActionLabel,
  getHealthStatusMeta,
  getMalwareActionLabel,
  getScannerTypeLabel,
} from './scannerConstants';

export const ScannerHeaderCells = (onEdit, onDelete, onToggleStatus) => [
  {
    key: 'name',
    header: 'Scanner Name',
    flex: 1.2,
    renderCell: (row) => (
      <span className="whitespace-normal font-medium text-slate-900 dark:text-white">
        {row?.row?.name || '-'}
      </span>
    ),
  },
  {
    key: 'scannerType',
    header: 'Type',
    flex: 0.8,
    renderCell: (row) => (
      <span className="whitespace-normal">
        {getScannerTypeLabel(row?.row?.scannerType)}
      </span>
    ),
  },
  {
    key: 'serverEndpoint',
    header: 'Server Endpoint',
    flex: 1.4,
    renderCell: (row) => (
      <span className="whitespace-normal">{row?.row?.serverEndpoint || '-'}</span>
    ),
  },
  {
    key: 'healthStatus',
    header: 'Health',
    flex: 0.8,
    renderCell: (row) => {
      const health = getHealthStatusMeta(row?.row?.healthStatus);
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${health.badgeClass}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${health.dotClass}`} />
          {health.label}
        </span>
      );
    },
  },
  {
    key: 'maxFileSizeMb',
    header: 'Max Size',
    flex: 0.6,
    renderCell: (row) => <span>{row?.row?.maxFileSizeMb ?? 1024} MB</span>,
  },
  {
    key: 'failureAction',
    header: 'On Scan Failure',
    flex: 1,
    renderCell: (row) => (
      <span>{getFailureActionLabel(row?.row?.failureAction)}</span>
    ),
  },
  {
    key: 'malwareAction',
    header: 'On Malware',
    flex: 1,
    renderCell: (row) => (
      <span>
        {getMalwareActionLabel(row?.row?.malwareAction)}
      </span>
    ),
  },
  {
    key: 'actions',
    header: 'Actions',
    flex: 0.8,
    renderCell: (row) => {
      const scanner = row?.row;
      const isActive = scanner?.status === 'active';
      return (
        <div className="flex gap-2">
          <Power
            className={`edit-table-icons ${isActive ? 'text-emerald-600' : 'text-slate-400'}`}
            onClick={() => onToggleStatus?.(scanner)}
          />
          <Edit className="edit-table-icons" onClick={() => onEdit?.(scanner)} />
          <Trash2 className="delete-table-icons" onClick={() => onDelete?.(scanner)} />
        </div>
      );
    },
  },
];
