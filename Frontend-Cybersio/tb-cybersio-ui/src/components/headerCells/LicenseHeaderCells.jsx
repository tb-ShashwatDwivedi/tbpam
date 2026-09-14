import { Edit, Eye, Power, PowerOff } from 'lucide-react'
import {
  formatLicenseStatus,
  canActivateLicense,
  canDeactivateLicense,
} from '../../pages/platformAdministration/licenseProductFields'

const formatDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (isNaN(date)) return value
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
  } catch (e) {
    return value
  }
}

const formatLicenseKey = (value = '') => {
  const raw = String(value || '').replace(/[^a-zA-Z0-9]/g, '')
  return raw.match(/.{1,4}/g)?.join('-') || raw || '-'
}

export const licenseHeaderCells = (onView, onEdit, onActivate, onDeactivate) => [
  {
    header: 'Product Name',
    key: 'product_name',
    width: 160,
    renderCell: ({ row }) => row?.product_name || '-',
  },
  {
    header: 'License Key',
    key: 'license_key',
    width: 220,
    renderCell: ({ row }) => formatLicenseKey(row?.license_key),
  },
  {
    header: 'Status',
    key: 'status',
    width: 120,
    renderCell: ({ row }) => formatLicenseStatus(row?.status),
  },
  {
    header: 'Start Date',
    key: 'start_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.start_date),
  },
  {
    header: 'End Date',
    key: 'end_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.end_date),
  },
  {
    header: 'Support Start Date',
    key: 'support_start_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.support_start_date),
  },
  {
    header: 'Support End Date',
    key: 'support_end_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.support_end_date),
  },
  {
    key: 'actions',
    header: 'Actions',
    width: 280,
    renderCell: ({ row }) => (
      <div className="inline-flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onView?.(row)
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-gray-700 dark:text-gray-300 border border-gray-400/40 bg-gray-500/5 hover:bg-gray-500/15 transition-colors"
          title="View license"
        >
          <Eye className="w-3.5 h-3.5" />
          View
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onEdit?.(row)
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-500/40 bg-blue-500/5 hover:bg-blue-500/15 transition-colors"
          title="Edit license"
        >
          <Edit className="w-3.5 h-3.5" />
          Edit
        </button>
        {canActivateLicense(row) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onActivate?.(row)
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-green-600 dark:text-green-400 border border-green-500/40 bg-green-500/5 hover:bg-green-500/15 transition-colors"
            title="Activate license"
          >
            <Power className="w-3.5 h-3.5" />
            Activate
          </button>
        )}
        {canDeactivateLicense(row?.status) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onDeactivate?.(row)
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-amber-600 dark:text-amber-400 border border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/15 transition-colors"
            title="Deactivate license"
          >
            <PowerOff className="w-3.5 h-3.5" />
            Deactivate
          </button>
        )}
      </div>
    ),
  },
]
