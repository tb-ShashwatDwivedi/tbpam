import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@tb/cybersio-platform-shared';
import { IdCard, Pencil, Trash2, Users, ShieldCheck } from 'lucide-react';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamGet, iamGetById, unwrapData } from '../../utils/iamApi';
import {
    formatDateTime,
    getCreatedAt,
    getDescription,
    getEmbeddedRoles,
    getEmbeddedUsers,
    getExtraFields,
    getProduct,
    getRoleIds,
    getUpdatedAt,
    getUserDisplayName,
    getUserEmail,
    getUserIds,
    initialsOf,
} from '../../utils/iamFormat';

const SectionLabel = ({ children }) => (
    <p className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {children}
    </p>
);

/**
 * Fields the modal already renders — everything else (status, tenant, type, …)
 * is listed under "Additional details" so no data from the by-id endpoint is
 * hidden.
 */
const HANDLED_FIELDS = [
    'name',
    'description',
    'product',
    'productId',
    'product_id',
    'productName',
    'product_name',
    'productCode',
    'product_code',
    'createdAt',
    'created_at',
    'createdOn',
    'created',
    'updatedAt',
    'updated_at',
    'updatedOn',
    'updated',
    'roles',
    'roleIds',
    'users',
    'userIds',
];

/**
 * Read-only profile summary.
 *
 * The list row only carries a trimmed profile, so the full record is fetched
 * with `GET /v2/api/profiles/{id}` whenever the modal opens — that is what
 * fills the view (and the edit form, which refetches by id as well).
 */
const ProfileDetailModal = ({ isOpen, onClose, profile, onEdit, onDelete }) => {
    const [detail, setDetail] = useState(null);
    const [detailError, setDetailError] = useState(null);
    const [roles, setRoles] = useState([]);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);

    /* Fallback row used when the by-id call fails — kept in a ref so the
       effect below stays keyed on the profile id alone. */
    const profileRef = useRef(profile);
    profileRef.current = profile;

    useEffect(() => {
        if (!isOpen || !profile?.id) return undefined;

        let cancelled = false;
        setDetail(null);
        setDetailError(null);
        setRoles([]);
        setUsers([]);
        setLoading(true);

        const load = async () => {
            let record = null;

            try {
                record = await iamGetById(PAM_BACKEND_API.IAM_PROFILE, profile.id);
            } catch (error) {
                if (!cancelled) setDetailError(error);
            }

            if (cancelled) return;

            setDetail(record);

            const source = record ?? profileRef.current;

            /* Roles / users come embedded with the detail record when the API
               expands them — otherwise each one is fetched by id. */
            const loadRoles = async () => {
                const embedded = getEmbeddedRoles(source);
                if (embedded.length > 0) return embedded;

                const results = await Promise.all(
                    getRoleIds(source).map((id) =>
                        iamGet(PAM_BACKEND_API.IAM_ROLE(id))
                            .then((response) => unwrapData(response))
                            .catch(() => null)
                    )
                );
                return results.filter(Boolean);
            };

            const loadUsers = async () => {
                const embedded = getEmbeddedUsers(source);
                if (embedded.length > 0) return embedded;

                const results = await Promise.all(
                    getUserIds(source).map((id) =>
                        iamGet(PAM_BACKEND_API.IAM_USER(id))
                            .then((response) => unwrapData(response))
                            .catch(() => null)
                    )
                );
                return results.filter(Boolean);
            };

            try {
                const [loadedRoles, loadedUsers] = await Promise.all([loadRoles(), loadUsers()]);
                if (cancelled) return;
                setRoles(loadedRoles);
                setUsers(loadedUsers);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [isOpen, profile?.id]);

    const record = detail ?? profile;

    const product = useMemo(() => getProduct(record), [record]);
    const extraFields = useMemo(() => getExtraFields(record, HANDLED_FIELDS), [record]);

    if (!profile) return null;

    const description = getDescription(record);

    return (
        <Modal
            title={`${record?.name ?? 'Profile'} · Profile`}
            isOpen={isOpen}
            onClose={onClose}
            size="lg"
        >
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-start gap-4">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
                        <IdCard className="h-6 w-6" />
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
                        </div>
                    </div>
                </div>

                {detailError && (
                    <p className="rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-600 ring-1 ring-inset ring-amber-500/30 dark:text-amber-300">
                        Could not load the full profile record — showing the list data instead.
                    </p>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                    <button className="btn btn-outline" onClick={() => onEdit?.(record)}>
                        <Pencil className="h-4 w-4" />
                        Edit profile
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
                                <Users className="h-4 w-4" />
                            </span>
                            <div>
                                <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                                    {users.length}
                                </p>
                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                    Users assigned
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
                                    {roles.length}
                                </p>
                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                    Roles in bundle
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Roles */}
                <div className="rounded-xl border border-gray-200 bg-white/40 p-4 dark:border-gray-800 dark:bg-gray-950/30">
                    <SectionLabel>Roles</SectionLabel>
                    {loading ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>
                    ) : roles.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">No roles assigned.</p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {roles.map((role) => (
                                <div
                                    key={role?.id}
                                    className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-100"
                                >
                                    {role?.name ?? String(role?.id ?? '')}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Users */}
                <div className="rounded-xl border border-gray-200 bg-white/40 p-4 dark:border-gray-800 dark:bg-gray-950/30">
                    <SectionLabel>Users</SectionLabel>
                    {loading ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>
                    ) : users.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">No users assigned.</p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {users.map((user) => (
                                <div
                                    key={user?.id}
                                    className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-2.5 dark:border-gray-700 dark:bg-gray-900/60"
                                >
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500 text-xs font-semibold text-white">
                                        {initialsOf(getUserDisplayName(user))}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                                            {getUserDisplayName(user)}
                                        </p>
                                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                            {getUserEmail(user)}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Timestamps */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <SectionLabel>Created</SectionLabel>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {formatDateTime(getCreatedAt(record))}
                        </p>
                    </div>
                    <div>
                        <SectionLabel>Updated</SectionLabel>
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                            {formatDateTime(getUpdatedAt(record))}
                        </p>
                    </div>
                </div>

                {/* Anything else the by-id endpoint returned */}
                {extraFields.length > 0 && (
                    <div className="rounded-xl border border-gray-200 bg-white/40 p-4 dark:border-gray-800 dark:bg-gray-950/30">
                        <SectionLabel>Additional details</SectionLabel>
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

export default ProfileDetailModal;
