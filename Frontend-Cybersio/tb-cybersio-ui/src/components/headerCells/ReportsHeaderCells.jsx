import {
  PauseCircle,
  PlayCircle,
  Trash2,
  Edit,
  Loader2,
  Download,
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { formatCronScheduleDisplay } from '../../pages/reports/helper/scheduleHelpers';

const formatDateTime = (value, timezone = 'Asia/Kolkata') => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-IN', {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const formatExecutionTimeLabel = (executionTime) => {
  const value = String(executionTime || '').trim();
  if (!value) return '';
  const [hourStr, minuteStr = '00'] = value.split(':');
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return value.slice(0, 5);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
};

const formatScheduleFrequency = (row) => {
  const cron = row?.cron_expression || row?.cronExpression;
  if (cron) {
    return {
      label: formatCronScheduleDisplay(cron),
      title: cron,
    };
  }

  const frequency = String(row?.frequency || '').trim().toLowerCase();
  const timeLabel = formatExecutionTimeLabel(row?.execution_time || row?.executionTime);
  if (!frequency) return { label: '-', title: undefined };

  const freqLabel = frequency.charAt(0).toUpperCase() + frequency.slice(1);
  return {
    label: timeLabel ? `${freqLabel} at ${timeLabel}` : freqLabel,
    title: undefined,
  };
};

// Same columns and RBAC-gated actions for the SIEM and SOAR schedule tables.
// `source`: 'siem' | 'soar' — SOAR rows use scheduler_name / last_run_status / uuid.
export const scheduledReportsHeaderCells = (
  onToggleStatus,
  onDelete,
  onEdit,
  hasPermissions,
  toggleLoadingId,
  source = 'siem',
) => [
  {
    key: 'report_name',
    header: 'Report Name',
    renderCell: (item) => {
      const reportName = item?.row?.scheduler_name
        || item?.row?.report_name
        || item?.row?.template_name
        || item?.row?.name
        || item?.row?.service
        || '-';
      return String(reportName).toLowerCase() === 'tsc' ? 'SOC 2' : reportName;
    },
  },
  {
    key: 'cron_expression',
    header: 'Frequency',
    renderCell: (item) => {
      const { label, title } = formatScheduleFrequency(item?.row);
      return (
        <span title={title} className="cursor-default">
          {label}
        </span>
      );
    },
  },
  {
    key: 'next_run_at',
    header: 'Next Run',
    renderCell: (item) =>
      formatDateTime(item?.row?.next_run_at, item?.row?.timezone || 'Asia/Kolkata'),
  },
  {
    key: 'last_status',
    header: 'Last Run Status',
    renderCell: (item) => {
      const raw = item?.row?.last_run_status || item?.row?.last_status || '-';
      const status = String(raw).toLowerCase();
      const cls = status === 'emailed' || status === 'success'
        ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
        : status === 'failed'
          ? 'bg-red-500/15 text-red-500 border-red-500/30'
          : 'bg-gray-500/15 theme-text-secondary border-gray-500/30';
      return (
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}`}
        >
          {status === '-' ? '-' : status}
        </span>
      );
    },
  },
  {
    key: 'created_by',
    header: 'Created By',
    renderCell: (item) => item?.row?.created_by || '-',
  },
  ...(hasPermissions ? [
    {
      key: 'actions',
      header: 'Actions',
      flex: 1,
      renderCell: (item) => {
        const status = String(item?.row?.status || '').toLowerCase();
        const isActive = status === 'active';
        const rowId = item?.row?.id ?? item?.row?.uuid;
        const isToggleLoading =
          toggleLoadingId != null && String(toggleLoadingId) === String(rowId);

        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isToggleLoading}
              onClick={() => onToggleStatus && onToggleStatus(item.row)}
              className="p-1 rounded text-blue-600 hover:text-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
              title={isActive ? 'Pause schedule' : 'Resume schedule'}
            >
              {isToggleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
              ) : isActive ? (
                <PauseCircle className="w-4 h-4" />
              ) : (
                <PlayCircle className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete && onDelete(item.row)}
              className="p-1 rounded text-red-600 hover:text-red-800 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              title="Delete schedule"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit && onEdit(item.row)}
              className="p-1 rounded text-yellow-600 hover:text-yellow-800 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 transition-colors"
              title="Edit schedule"
            >
              <Edit className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ] : []),
];

const historyStatusIcon = (status) => {
  const normalized = String(status || '').toLowerCase();
  switch (normalized) {
    case 'completed':
    case 'active':
    case 'success':
      return <CheckCircle className="w-4 h-4 text-green-500" />;
    case 'pending':
    case 'processing':
      return <Clock className="w-4 h-4 text-yellow-500" />;
    case 'failed':
      return <XCircle className="w-4 h-4 text-red-500" />;
    default:
      return <AlertCircle className="w-4 h-4 text-gray-500" />;
  }
};

const historyStatusLabel = (status) => {
  const raw = String(status || '').trim();
  if (!raw) return 'Unknown';
  const normalized = raw.toLowerCase();
  if (normalized === 'completed') return 'Completed';
  if (normalized === 'pending') return 'Pending';
  if (normalized === 'failed') return 'Failed';
  if (normalized === 'active') return 'Active';
  return raw;
};

const isHistoryDownloadable = (status) => {
  const normalized = String(status || '').toLowerCase();
  return normalized === 'completed' || normalized === 'active' || normalized === 'success';
};

const historyRowId = (row) => row?.uuid || row?.id || row?._id;

// Same columns and RBAC-gated delete as SIEM Report History; SOAR uses uuid + report_name.
export const reportHistoryHeaderCells = (
  onDownload,
  onDelete,
  hasPermissions,
  loadingById,
  source = 'siem',
) => {
  const isSoar = source === 'soar';

  return [
    {
      key: isSoar ? 'report_name' : 'service',
      header: isSoar ? 'Report Name' : 'Service',
      flex: 1,
      renderCell: (params) => {
        if (isSoar) {
          return params?.value || params?.row?.report_name || '-';
        }
        const service = params?.value || params?.row?.service || 'SIEM';
        return String(service).toLowerCase() === 'tsc' ? 'SOC 2' : service;
      },
    },
    {
      key: 'report_type',
      header: 'Report Type',
      flex: 1,
      renderCell: (params) => params?.value || params?.row?.report_type || '-',
    },
    ...(isSoar
      ? [
          {
            key: 'generated_date',
            header: 'Generated',
            flex: 1,
            renderCell: (params) => {
              const value = params?.value || params?.row?.generated_date;
              if (!value) return '-';
              const d = new Date(value);
              return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
            },
          },
        ]
      : []),
    {
      key: 'status',
      header: 'Status',
      flex: 1,
      renderCell: (params) => {
        const status = params?.value || params?.row?.status || 'unknown';
        const normalized = String(status).toLowerCase();
        const isSuccess =
          normalized === 'completed' || normalized === 'active' || normalized === 'success';
        const isPending = normalized === 'pending' || normalized === 'processing';
        const isFailed = normalized === 'failed';

        return (
          <div className="flex items-center gap-2">
            {historyStatusIcon(status)}
            <span
              className={`text-sm font-medium ${
                isSuccess
                  ? 'text-green-600'
                  : isPending
                    ? 'text-yellow-600'
                    : isFailed
                      ? 'text-red-600'
                      : 'text-gray-600'
              }`}
            >
              {historyStatusLabel(status)}
            </span>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      flex: 1,
      renderCell: (params) => {
        const row = params?.row || {};
        const status = row.status || 'unknown';
        const reportId = historyRowId(row);
        const isLoading = Boolean(loadingById?.[reportId]);
        const downloadDisabled = isLoading || !isHistoryDownloadable(status);

        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDownload && onDownload(row)}
              disabled={downloadDisabled}
              className="p-2 rounded-md bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Download Report"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
            {hasPermissions && (
              <button
                type="button"
                onClick={() => onDelete && onDelete(reportId)}
                disabled={isLoading}
                className="p-2 rounded-md bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title="Delete Report"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];
};

export const exportAuditLogHeaderCells = () => [
  {
    header: 'User',
    key: 'user',
    width: 200,
    renderCell: ({ row }) => row?.user || '-',
  },
  {
    header: 'Action',
    key: 'action',
    width: 120,
    renderCell: ({ row }) => (
      <span className="text-cyan-600 dark:text-cyan-400">{row?.action || '-'}</span>
    ),
  },
  {
    header: 'Report',
    key: 'report',
    width: 220,
    renderCell: ({ row }) => row?.report || '-',
  },
  {
    header: 'When',
    key: 'at',
    width: 160,
    renderCell: ({ row }) => row?.at || '-',
  },
];
