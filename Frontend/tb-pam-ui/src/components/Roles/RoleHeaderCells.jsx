import { ShieldCheck, Pencil, Trash2, Eye } from 'lucide-react';
import {
    formatDateTime,
    getCreatedAt,
    getDescription,
    getProduct,
    getProductLabel,
    getRoleType,
    getStatus,
    getTenantLabel,
    getUpdatedAt,
    isActive,
} from '../../utils/iamFormat';

const TypeBadge = ({ type }) => (
    <span
        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
            type === 'System'
                ? 'bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/40'
                : 'bg-gray-500/15 text-gray-300 ring-1 ring-inset ring-gray-500/40'
        }`}
    >
        {type}
    </span>
);

export const RoleHeaderCells = (onView, onEdit, onDelete) => [
    {
        key: 'role',
        header: 'Role',
        flex: 1.5,
        renderCell: (row) => {
            const role = row?.row ?? row;
            const description = getDescription(role);
            return (
                <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
                        <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                            {role?.name ?? '-'}
                        </span>
                        {description && (
                            <span className="truncate text-xs text-gray-500 dark:text-gray-400">
                                {description}
                            </span>
                        )}
                    </div>
                </div>
            );
        },
    },
    {
        key: 'status',
        header: 'Status',
        flex: 0.7,
        renderCell: (row) => {
            const role = row?.row ?? row;
            const active = isActive(role);
            return (
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        active
                            ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
                            : 'bg-gray-500/15 text-gray-400 ring-1 ring-inset ring-gray-500/30'
                    }`}
                >
                    <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-400' : 'bg-gray-500'}`} />
                    {String(getStatus(role) ?? '').replace(/^\w/, (char) => char.toUpperCase())}
                </span>
            );
        },
    },
    {
        key: 'product',
        header: 'Product',
        flex: 1,
        renderCell: (row) => {
            const role = row?.row ?? row;
            const product = getProduct(role);
            return (
                <span className="text-sm text-gray-700 dark:text-gray-300">
                    {getProductLabel(product) || '-'}
                </span>
            );
        },
    },
    {
        key: 'type',
        header: 'Type',
        flex: 0.7,
        renderCell: (row) => {
            const role = row?.row ?? row;
            return <TypeBadge type={getRoleType(role)} />;
        },
    },
    {
        key: 'tenant',
        header: 'Tenant',
        flex: 0.9,
        renderCell: (row) => {
            const role = row?.row ?? row;
            return (
                <span className="text-sm text-gray-700 dark:text-gray-300">
                    {getTenantLabel(role)}
                </span>
            );
        },
    },
    {
        key: 'created',
        header: 'Created',
        flex: 1,
        renderCell: (row) => {
            const role = row?.row ?? row;
            return (
                <span className="text-sm text-gray-500 dark:text-gray-400">
                    {formatDateTime(getCreatedAt(role))}
                </span>
            );
        },
    },
    {
        key: 'updated',
        header: 'Updated',
        flex: 1,
        renderCell: (row) => {
            const role = row?.row ?? row;
            return (
                <span className="text-sm text-gray-500 dark:text-gray-400">
                    {formatDateTime(getUpdatedAt(role))}
                </span>
            );
        },
    },
    {
        key: 'actions',
        header: 'Actions',
        flex: 0.6,
        renderCell: (row) => {
            const role = row?.row ?? row;
            return (
                <div className="flex gap-2" onClick={(event) => event.stopPropagation()}>
                    <Eye
                        className="open-table-icons"
                        onClick={() => onView?.(role)}
                        aria-label="View role"
                    />
                    <Pencil
                        className="edit-table-icons"
                        onClick={() => onEdit?.(role)}
                        aria-label="Edit role"
                    />
                    <Trash2
                        className="delete-table-icons"
                        onClick={() => onDelete?.(role)}
                        aria-label="Delete role"
                    />
                </div>
            );
        },
    },
];
