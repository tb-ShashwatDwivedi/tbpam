// import { Eye, Pencil } from 'lucide-react'

// const ASSET_TYPE_VALUES = new Set(['VM', 'LAPTOP', 'NETWORK', 'OTHER'])
// const OS_VALUES = new Set([
//   'UBUNTU',
//   'DEBIAN',
//   'CENTOS',
//   'REDHAT',
//   'AMAZON_LINUX',
//   'WINDOWS',
//   'SUSE',
//   'OTHER',
// ])

// export const assetHeaderCells = (onEdit, onView) => [
//   {
//     header: 'User',
//     key: 'user_name',
//     width: 160,
//     renderCell: ({ row }) => row?.user_name ?? row?.userName ?? '-',
//   },
//   {
//     header: 'Asset Name',
//     key: 'asset_name',
//     width: 180,
//     renderCell: ({ row }) => row?.asset_name ?? row?.assetName ?? '-',
//   },
//   {
//     header: 'IP Address',
//     key: 'ip_address',
//     width: 160,
//     renderCell: ({ row }) => row?.ip_address ?? row?.ip ?? '-',
//   },
//   {
//     header: 'MAC Address',
//     key: 'mac_address',
//     width: 180,
//     renderCell: ({ row }) => row?.mac_address ?? row?.mac ?? '-',
//   },
//   {
//     header: 'Asset Type',
//     key: 'asset_type',
//     width: 140,
//     renderCell: ({ row }) => row?.asset_type ?? row?.assetType ?? '-',
//   },
//   {
//     key: 'actions',
//     header: 'Actions',
//     width: 170,
//     renderCell: ({ row }) => (
//       <div className="inline-flex items-center gap-1.5">
//         <button
//           type="button"
//           onClick={(e) => {
//             e.stopPropagation()
//             onView?.(row)
//           }}
//           className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/15 transition-colors"
//           title="View asset"
//         >
//           <Eye className="w-3.5 h-3.5" />
//           View
//         </button>
//         <button
//           type="button"
//           onClick={(e) => {
//             e.stopPropagation()
//             onEdit?.(row)
//           }}
//           className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-500/40 bg-blue-500/5 hover:bg-blue-500/15 transition-colors"
//           title="Edit asset"
//         >
//           <Pencil className="w-3.5 h-3.5" />
//           Edit
//         </button>
//       </div>
//     ),
//   },
// ]

// export function mapAssetRowToFormValues(row) {
//   const rawType = String(row?.asset_type ?? row?.assetType ?? 'VM')
//     .trim()
//     .toUpperCase()
//   const asset_type = ASSET_TYPE_VALUES.has(rawType) ? rawType : 'VM'

//   const rawOs = String(row?.operating_system ?? row?.operatingSystem ?? '')
//     .trim()
//     .toUpperCase()
//   const operating_system = OS_VALUES.has(rawOs) ? rawOs : ''

//   const rawProto = String(row?.protocol ?? 'ssh').trim().toLowerCase()
//   const protocol = rawProto === 'winrm' ? 'winrm' : 'ssh'

//   return {
//     user_name: String(row?.user_name ?? row?.userName ?? '').trim(),
//     asset_name: String(row?.asset_name ?? row?.assetName ?? '').trim(),
//     ip_address: String(row?.ip_address ?? row?.ip ?? '').trim(),
//     mac_address: String(row?.mac_address ?? row?.mac ?? '').trim(),
//     asset_type,
//     protocol,
//     password: '',
//     operating_system,
//   }
// }

import { Eye, Pencil } from 'lucide-react'

const ASSET_TYPE_VALUES = new Set(['VM', 'LAPTOP', 'NETWORK', 'OTHER'])
const OS_VALUES = new Set([
  'UBUNTU',
  'DEBIAN',
  'CENTOS',
  'REDHAT',
  'AMAZON_LINUX',
  'WINDOWS',
  'SUSE',
  'OTHER',
])

export const assetHeaderCells = (onEdit, onView) => [
  {
    header: 'User',
    key: 'user_name',
    width: 160,
    renderCell: ({ row }) => row?.user_name ?? row?.userName ?? '-',
  },
  {
    header: 'Asset Name',
    key: 'asset_name',
    width: 180,
    renderCell: ({ row }) => row?.asset_name ?? row?.assetName ?? '-',
  },
  {
    header: 'IP Address',
    key: 'ip_address',
    width: 160,
    renderCell: ({ row }) => row?.ip_address ?? row?.ip ?? '-',
  },
  {
    header: 'MAC Address',
    key: 'mac_address',
    width: 180,
    renderCell: ({ row }) => row?.mac_address ?? row?.mac ?? '-',
  },
  {
    header: 'Asset Type',
    key: 'asset_type',
    width: 140,
    renderCell: ({ row }) => row?.asset_type ?? row?.assetType ?? '-',
  },
  {
    key: 'actions',
    header: 'Actions',
    width: 170,
    renderCell: ({ row }) => (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onView?.(row)
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/15 transition-colors"
          title="View asset"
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
          title="Edit asset"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit
        </button>
      </div>
    ),
  },
]

export function mapAssetRowToFormValues(row) {
  const rawType = String(row?.asset_type ?? row?.assetType ?? 'VM')
    .trim()
    .toUpperCase()
  const asset_type = ASSET_TYPE_VALUES.has(rawType) ? rawType : 'VM'

  const rawOs = String(row?.operating_system ?? row?.operatingSystem ?? '')
    .trim()
    .toUpperCase()
  const operating_system = OS_VALUES.has(rawOs) ? rawOs : ''

  const protocol = String(row?.protocol).trim().toLowerCase()

  return {
    user_name: String(row?.user_name ?? row?.userName ?? '').trim(),
    asset_name: String(row?.asset_name ?? row?.assetName ?? '').trim(),
    ip_address: String(row?.ip_address ?? row?.ip ?? '').trim(),
    mac_address: String(row?.mac_address ?? row?.mac ?? '').trim(),
    asset_type,
    protocol,
    password: '',
    operating_system,
  }
}

