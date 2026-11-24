import {
    getActionCode,
    getPermissionCode,
    getProduct,
    getResourceCode,
    getResourceName,
    isPermissionEnabled,
} from '../../utils/iamFormat';

const cell = (value) => (
    <span className="whitespace-normal text-sm text-gray-700 dark:text-gray-300">{value || '-'}</span>
);

/**
 * Permission catalog columns — read-only. The catalog is maintained in the
 * identity service and seeded into the backend on restart.
 */
export const PermissionHeaderCells = [
    {
        key: 'permission_key',
        header: 'Permission',
        flex: 1.6,
        renderCell: (row) => cell(getPermissionCode(row?.row ?? row)),
    },
    {
        key: 'product_code',
        header: 'Product code',
        flex: 0.8,
        renderCell: (row) => cell(getProduct(row?.row ?? row).code),
    },
    {
        key: 'product_name',
        header: 'Product',
        flex: 0.9,
        renderCell: (row) => cell(getProduct(row?.row ?? row).name),
    },
    {
        key: 'resource_code',
        header: 'Resource code',
        flex: 0.9,
        renderCell: (row) => cell(getResourceCode(row?.row ?? row)),
    },
    {
        key: 'resource_name',
        header: 'Resource',
        flex: 0.9,
        renderCell: (row) => cell(getResourceName(row?.row ?? row)),
    },
    {
        key: 'action_code',
        header: 'Action',
        flex: 0.6,
        renderCell: (row) => cell(getActionCode(row?.row ?? row)),
    },
    {
        key: 'description',
        header: 'Description',
        flex: 1.4,
        renderCell: (row) => cell((row?.row ?? row)?.description),
    },
    {
        key: 'is_enabled',
        header: 'Enabled',
        flex: 0.6,
        renderCell: (row) => cell(isPermissionEnabled(row?.row ?? row) ? 'Yes' : 'No'),
    },
];
