import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '@tb/cybersio-platform-shared';
import { Pencil, Trash2, ShieldCheck } from 'lucide-react';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamGet, iamGetById, normalizeList } from '../../utils/iamApi';
import {
    formatDateTime,
    getCreatedAt,
    getDescription,
    getEmbeddedPermissions,
    getExtraFields,
    getPermissionCode,
    getPermissionIds,
    getProduct,
    getProductLabel,
    getRoleType,
    getStatus,
    getTenantLabel,
    getUpdatedAt,
    PAM_PRODUCT_CODE,
} from '../../utils/iamFormat';

const PERMISSION_LIMIT = 200;

/** Fields the modal already renders — everything else is listed as an extra. */
const HANDLED_FIELDS = [
    'name',
    'description',
    'status',
    'state',
    'type',
    'roleType',
    'isSystem',
    'is_system',
    'product',
    'productId',
    'product_id',
    'productName',
    'product_name',
    'productCode',
    'product_code',
    'tenant',
    'tenantName',
    'tenant_name',
    'tenantId',
    'tenant_id',
    'createdAt',
    'created_at',
    'createdOn',
    'created',
    'updatedAt',
    'updated_at',
    'updatedOn',
    'updated',
    'permissions',
    'permissionIds',
    'roles',
    'roleIds',
    'users',
    'userIds',
];

/**
 * Read-only role summary.
 *
 * The list row only carries a trimmed role, so the full record is fetched
 * with `GET /v2/api/roles/{id}` whenever the modal opens — that is what fills
 * the view (and the edit form, which refetches by id as well).
 */
const RoleDetailModal = ({ isOpen, onClose, role, onEdit, onDelete }) => {
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState(null);
    const [catalog, setCatalog] = useState([]);
    const [catalogLoading, setCatalogLoading] = useState(false);

    useEffect(() => {
        if (!isOpen || !role?.id) return undefined;

        let cancelled = false;
        setDetail(null);
        setDetailError(null);
        setCatalog([]);
        setDetailLoading(true);

        const load = async () => {
            let record = null;

            try {
                record = await iamGetById(PAM_BACKEND_API.IAM_ROLE, role.id);
            } catch (error) {
                if (!cancelled) setDetailError(error);
            }

            if (cancelled) return;

            setDetail(record);
            setDetailLoading(false);

            /* The detail record carries the permissions when the API expands
               them — only fall back to the catalog list when it does not. */
            if (getEmbeddedPermissions(record).length > 0) return;

            setCatalogLoading(true);
            try {
                const response = await iamGet(
                    PAM_BACKEND_API.IAM_PERMISSIONS_LIST({
                        all: true,
                        page: 0,
                        limit: 10000,
                        productCode: PAM_PRODUCT_CODE,
                        status: 'all',
                    })
                );
                if (cancelled) return;
                setCatalog(normalizeList(response, PERMISSION_LIMIT).items);
            } catch {
                if (!cancelled) setCatalog([]);
            } finally {
                if (!cancelled) setCatalogLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [isOpen, role?.id]);

    const record = detail ?? role;

    const rolePermissions = useMemo(() => {
        const embedded = getEmbeddedPermissions(record);
        if (embedded.length > 0) return embedded;

        const ids = new Set(getPermissionIds(record).map(String));
        if (ids.size === 0) return [];

        return catalog.filter((permission) => ids.has(String(permission?.id)));
    }, [catalog, record]);

    const product = getProduct(record);
    const description = getDescription(record);
    const extraFields = useMemo(() => getExtraFields(record, HANDLED_FIELDS), [record]);

    if (!role) return null;

    const loading = detailLoading || catalogLoading;

    return (
        <Modal title={`${record?.name ?? 'Role'} · Role`} isOpen={isOpen} onClose={onClose} size="lg">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-start gap-4">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
                        <ShieldCheck className="h-6 w-6" />
                    </span>
                    <div className="min-w-0">
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                            {record?.name ?? '-'}
                        </h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {description || 'No description.'}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            {product.name && (
                                <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-xs font-medium text-blue-300 ring-1 ring-inset ring-blue-500/40">
                                    {product.name}
                                </span>
                            )}
                            {product.code && (
                                <span className="rounded-md bg-gray-500/15 px-2 py-0.5 text-xs font-medium uppercase text-gray-300 ring-1 ring-inset ring-gray-500/40">
                                    {product.code}
                                </span>
                            )}
                            <span className="rounded-md bg-gray-500/15 px-2 py-0.5 text-xs font-medium text-gray-300 ring-1 ring-inset ring-gray-500/40">
                                {getRoleType(record)}
                            </span>
                        </div>
                    </div>
                </div>

                {detailError && (
                    <p className="rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-600 ring-1 ring-inset ring-amber-500/30 dark:text-amber-300">
                        Could not load the full role record — showing the list data instead.
                    </p>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                    <button className="btn btn-outline" onClick={() => onEdit?.(record)}>
                        <Pencil className="h-4 w-4" />
                        Edit role
                    </button>
                    <button className="btn btn-outline text-red-500" onClick={() => onDelete?.(record)}>
                        <Trash2 className="h-4 w-4" />
                        Delete
                    </button>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-200 bg-white/60 p-4 dark:border-gray-800 dark:bg-gray-950/40">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                                <ShieldCheck className="h-4 w-4" />
                            </span>
                            <div>
                                <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                                    {rolePermissions.length}
                                </p>
                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                    Permissions in bundle
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-white/60 p-4 dark:border-gray-800 dark:bg-gray-950/40">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                                <ShieldCheck className="h-4 w-4" />
                            </span>
                            <div>
                                <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                                    {getStatus(record) ?? '-'}
                                </p>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Status</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Permissions */}
                <div className="rounded-xl border border-gray-200 bg-white/40 p-4 dark:border-gray-800 dark:bg-gray-950/30">
                    <p className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                        Permissions
                    </p>
                    {loading ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>
                    ) : rolePermissions.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            No permissions assigned.
                        </p>
                    ) : (
                        <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
                            {rolePermissions.map((permission) => (
                                <div
                                    key={permission?.id}
                                    className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-100"
                                >
                                    {getPermissionCode(permission)}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Meta */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Product
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {getProductLabel(product) || '-'}
                        </p>
                    </div>
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Tenant
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {getTenantLabel(record)}
                        </p>
                    </div>
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Created
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {formatDateTime(getCreatedAt(record))}
                        </p>
                    </div>
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Updated
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {formatDateTime(getUpdatedAt(record))}
                        </p>
                    </div>
                </div>

                {/* Anything else the by-id endpoint returned */}
                {extraFields.length > 0 && (
                    <div className="rounded-xl border border-gray-200 bg-white/40 p-4 dark:border-gray-800 dark:bg-gray-950/30">
                        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Additional details
                        </p>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            {extraFields.map((field) => (
                                <div key={field.key}>
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                                        {field.label}
                                    </p>
                                    <p className="text-sm text-gray-800 dark:text-gray-200">{field.value}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
};

export default RoleDetailModal;
