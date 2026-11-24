import { IdCard, Pencil, Trash2, Eye } from 'lucide-react';
import {
    formatDateTime,
    getCreatedAt,
    getDescription,
    getEmbeddedRoles,
    getEmbeddedUsers,
    getProduct,
    getRoleIds,
    getUserIds,
} from '../../utils/iamFormat';

export const ProfileHeaderCells = (onView, onEdit, onDelete) => [
    {
        key: 'profile',
        header: 'Profile',
        flex: 1.5,
        renderCell: (row) => {
            const profile = row?.row ?? row;
            const description = getDescription(profile);
            return (
                <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
                        <IdCard className="h-4 w-4" />
                    </span>
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                            {profile?.name ?? '-'}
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
        key: 'product',
        header: 'Product',
        flex: 1,
        renderCell: (row) => {
            const profile = row?.row ?? row;
            const product = getProduct(profile);
            return (
                <div className="flex flex-col gap-0.5">
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                        {product.name || product.code || '-'}
                    </span>
                    {product.code && (
                        <span className="text-xs text-gray-500 dark:text-gray-400">{product.code}</span>
                    )}
                </div>
            );
        },
    },
    {
        key: 'roles',
        header: 'Roles',
        flex: 0.6,
        renderCell: (row) => {
            const profile = row?.row ?? row;
            const count = profile?.role_count ?? (getEmbeddedRoles(profile).length || getRoleIds(profile).length);
            return <span className="text-sm text-gray-700 dark:text-gray-300">{count}</span>;
        },
    },
    {
        key: 'users',
        header: 'Users',
        flex: 0.6,
        renderCell: (row) => {
            const profile = row?.row ?? row;
            const count = profile?.user_count ?? (getEmbeddedUsers(profile).length || getUserIds(profile).length);
            return <span className="text-sm text-gray-700 dark:text-gray-300">{count}</span>;
        },
    },
    {
        key: 'created',
        header: 'Created',
        flex: 1,
        renderCell: (row) => {
            const profile = row?.row ?? row;
            return (
                <span className="text-sm text-gray-500 dark:text-gray-400">
                    {formatDateTime(getCreatedAt(profile))}
                </span>
            );
        },
    },
    {
        key: 'actions',
        header: 'Actions',
        flex: 0.6,
        renderCell: (row) => {
            const profile = row?.row ?? row;
            return (
                <div className="flex gap-2" onClick={(event) => event.stopPropagation()}>
                    <Eye
                        className="open-table-icons"
                        onClick={() => onView?.(profile)}
                        aria-label="View profile"
                    />
                    <Pencil
                        className="edit-table-icons"
                        onClick={() => onEdit?.(profile)}
                        aria-label="Edit profile"
                    />
                    <Trash2
                        className="delete-table-icons"
                        onClick={() => onDelete?.(profile)}
                        aria-label="Delete profile"
                    />
                </div>
            );
        },
    },
];
