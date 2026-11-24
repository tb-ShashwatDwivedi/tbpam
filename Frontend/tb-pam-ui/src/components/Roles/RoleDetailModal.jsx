import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '@tb/cybersio-platform-shared';
import { Pencil, Trash2, ShieldCheck } from 'lucide-react';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamGet, normalizeList } from '../../utils/iamApi';
import {
    formatDateTime,
    getCreatedAt,
    getDescription,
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

/** Read-only role summary — mirrors the CyberSIO IAM role detail view. */
const RoleDetailModal = ({ isOpen, onClose, role, onEdit, onDelete }) => {
    const [permissions, setPermissions] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        let cancelled = false;
        setLoading(true);

        iamGet(PAM_BACKEND_API.IAM_PERMISSIONS_LIST({ all: true, page: 0, limit: 10000, product: PAM_PRODUCT_CODE, status: 'all' }))
            .then((response) => {
                if (cancelled) return;
                const { items } = normalizeList(response, PERMISSION_LIMIT);
                setPermissions(items);
            })
            .catch(() => {
                if (!cancelled) setPermissions([]);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen]);

    const rolePermissions = useMemo(() => {
        const ids = new Set(getPermissionIds(role).map(String));
        if (ids.size === 0) return [];
        return permissions.filter((permission) => ids.has(String(permission?.id)));
    }, [permissions, role]);

    if (!role) return null;

    const product = getProduct(role);
    const description = getDescription(role);

    return (
        <Modal title={`${role?.name ?? 'Role'} · Role`} isOpen={isOpen} onClose={onClose} size="lg">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-start gap-4">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
                        <ShieldCheck className="h-6 w-6" />
                    </span>
                    <div className="min-w-0">
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                            {role?.name ?? '-'}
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
                                {getRoleType(role)}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                    <button className="btn btn-outline" onClick={() => onEdit?.(role)}>
                        <Pencil className="h-4 w-4" />
                        Edit role
                    </button>
                    <button className="btn btn-outline text-red-500" onClick={() => onDelete?.(role)}>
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
                                    {getStatus(role) ?? '-'}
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
                        <div className="flex flex-col gap-2">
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
                            {getTenantLabel(role)}
                        </p>
                    </div>
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Created
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {formatDateTime(getCreatedAt(role))}
                        </p>
                    </div>
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Updated
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {formatDateTime(getUpdatedAt(role))}
                        </p>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default RoleDetailModal;
