import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, FormInput, FormTextarea } from '@tb/cybersio-platform-shared';
import { toast } from 'react-hot-toast';
import SelectField from '../Common/SelectField';
import MultiSelectField from '../Common/MultiSelectField';
import useIamMeta from '../../hooks/useIamMeta';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamGet, iamGetById, iamPatch, iamPost, normalizeList } from '../../utils/iamApi';
import { patchApiData } from '../../utils/api_new';
import { parseErrorMessage } from '../../utils/errorHandler';
import {
    pamProductUuid,
    getEmbeddedUsers,
    getPermissionCode,
    getPermissionIds,
    getRoleIds,
    PAM_PRODUCT_CODE,
} from '../../utils/iamFormat';
import {
    ADMINISTER_KEY,
    filterCoreSyncKeys,
    isTbpamCoreCatalogKey,
} from '../../utils/corePermissionSync';

const iamUsername = (user) =>
    String(user?.username || user?.userName || user?.preferredUsername || '').trim();

const usernamesForRole = async (roleId) => {
    const response = await iamGet(
        PAM_BACKEND_API.IAM_PROFILES_LIST({ page: 0, limit: 10000, product: PAM_PRODUCT_CODE })
    );
    const { items } = normalizeList(response, 10000);
    const names = new Set();
    for (const row of items) {
        let profile = row;
        const hasRole =
            getRoleIds(profile).some((id) => String(id) === String(roleId)) ||
            (Array.isArray(profile?.roles) &&
                profile.roles.some((role) => String(role?.id ?? role) === String(roleId)));
        if (!hasRole && profile?.id) {
            try {
                profile = await iamGetById(PAM_BACKEND_API.IAM_PROFILE, profile.id);
            } catch {
                continue;
            }
        }
        const matched =
            getRoleIds(profile).some((id) => String(id) === String(roleId)) ||
            (Array.isArray(profile?.roles) &&
                profile.roles.some((role) => String(role?.id ?? role) === String(roleId)));
        if (!matched) continue;
        for (const user of getEmbeddedUsers(profile)) {
            const name = iamUsername(user);
            if (name) names.add(name);
        }
    }
    return [...names];
};

const patchUsersOnHost = async (usernames, keys) => {
    const coreKeys = filterCoreSyncKeys(keys);
    if (!coreKeys.length) return;
    for (const username of usernames) {
        await patchApiData(PAM_BACKEND_API.USER_SYSTEM_PERMISSIONS(username), { keys: coreKeys });
    }
};

const STATUS_OPTIONS = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
];

/**
 * Create / edit a role.
 *
 * POST /v2/api/roles        { productId, name, description, status, permissionIds }
 * PATCH /v2/api/roles/{id}  { name, description, status, permissionIds }
 */
const RoleModal = ({ isOpen, onClose, role, onSuccess }) => {
    const isEdit = Boolean(role?.id);

    const { products } = useIamMeta();

    const [formValues, setFormValues] = useState({
        name: '',
        status: 'active',
        productId: '',
        description: '',
    });
    const [permissionIds, setPermissionIds] = useState([]);
    const [permissions, setPermissions] = useState([]);
    const [permissionsLoading, setPermissionsLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [processing, setProcessing] = useState(false);

    /* Full role record from `GET /v2/api/roles/{id}` (edit mode only). */
    const [detail, setDetail] = useState({ record: null, loaded: false, error: null });

    const permissionOptions = useMemo(
        () =>
            permissions
                .map((permission) => {
                    const code = getPermissionCode(permission);
                    return {
                        value: permission?.id,
                        code,
                        label: code || String(permission?.id ?? ''),
                    };
                })
                .filter(
                    (option) =>
                        option.value &&
                        String(option.code).startsWith('tbpam.') &&
                        !isTbpamCoreCatalogKey(option.code),
                ),
        [permissions]
    );

    const administerOptionId = useMemo(
        () => permissionOptions.find((option) => option.code === ADMINISTER_KEY)?.value,
        [permissionOptions],
    );

    const selectedPermissions = useMemo(
        () =>
            permissionIds.map((id) => {
                const match = permissionOptions.find((option) => String(option.value) === String(id));
                return match ?? { value: id, label: String(id) };
            }),
        [permissionIds, permissionOptions]
    );

    /* Load the full role record so the edit form is filled from the API
       instead of the trimmed list row. */
    useEffect(() => {
        if (!isOpen) return undefined;

        if (!isEdit || !role?.id) {
            setDetail({ record: null, loaded: true, error: null });
            return undefined;
        }

        let cancelled = false;
        setDetail({ record: null, loaded: false, error: null });

        iamGetById(PAM_BACKEND_API.IAM_ROLE, role.id)
            .then((record) => {
                if (!cancelled) setDetail({ record, loaded: true, error: null });
            })
            .catch((error) => {
                if (!cancelled) setDetail({ record: null, loaded: true, error });
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, isEdit, role?.id]);

    /* Load the role values (create / edit). */
    useEffect(() => {
        if (!isOpen) return;

        /* In edit mode wait for the by-id record, so the form is seeded with
           the complete role. */
        if (isEdit && !detail.loaded) return;

        const pamProductId = findPamProduct(products)?.id ?? '';
        const source = isEdit ? (detail.record ?? role) : null;

        if (isEdit) {
            setFormValues({
                name: source?.name ?? '',
                /* Lower-cased so it matches the select options ("Active" /
                   "ACTIVE" -> "active"). */
                status: String(source?.status ?? source?.state ?? 'active').toLowerCase(),
                productId: pamProductId,
                description: source?.description ?? '',
            });
            setPermissionIds(getPermissionIds(source));
        } else {
            setFormValues({
                name: '',
                status: 'active',
                productId: pamProductId,
                description: '',
            });
            setPermissionIds([]);
        }
        setErrors({});
        /* `products` is intentionally not a dependency — it loads async and would
           otherwise wipe whatever the user already typed. */
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, detail, role, isEdit]);

    useEffect(() => {
        const pamProductId = findPamProduct(products)?.id;
        if (!isOpen || !pamProductId) return;
        setFormValues((prev) => (prev.productId === pamProductId ? prev : { ...prev, productId: pamProductId }));
    }, [isOpen, products]);

    const loadPermissions = useCallback(async () => {
        setPermissionsLoading(true);
        try {
            const query = { all: true, page: 0, limit: 10000, product: PAM_PRODUCT_CODE, status: 'all' };
            const response = await iamGet(PAM_BACKEND_API.IAM_PERMISSIONS_LIST(query));
            const first = normalizeList(response, 10000);
            const items = [...first.items];
            const pageSize = first.pagination.limit || first.items.length || 10000;
            for (let page = 1; items.length < first.pagination.totalItems && page < 20; page += 1) {
                const next = await iamGet(
                    PAM_BACKEND_API.IAM_PERMISSIONS_LIST({ ...query, all: undefined, page, limit: pageSize })
                );
                const chunk = normalizeList(next, pageSize).items;
                if (!chunk.length) break;
                items.push(...chunk);
            }
            setPermissions(items);
        } catch {
            setPermissions([]);
        } finally {
            setPermissionsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        loadPermissions();
    }, [isOpen, loadPermissions]);

    useEffect(() => {
        if (!administerOptionId || !permissionIds.length) return;
        const hasAdmin = permissionIds.some((id) => String(id) === String(administerOptionId));
        if (hasAdmin && permissionIds.length > 1) {
            setPermissionIds([administerOptionId]);
        }
    }, [permissionIds, administerOptionId]);

    const validate = () => {
        const nextErrors = {};
        if (!formValues.name.trim()) nextErrors.name = 'Role name is required';
        if (!formValues.productId) nextErrors.productId = 'Product is required';
        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;

        setProcessing(true);
        try {
            const keys = permissions
                .filter((permission) =>
                    permissionIds.some((id) => String(id) === String(permission?.id))
                )
                .map(getPermissionCode)
                .filter(Boolean);

            if (isEdit) {
                await iamPatch(PAM_BACKEND_API.IAM_ROLE(role.id), {
                    name: formValues.name.trim(),
                    description: formValues.description.trim(),
                    status: formValues.status,
                    permissionIds,
                });
                const usernames = await usernamesForRole(role.id);
                if (usernames.length) await patchUsersOnHost(usernames, keys);
                toast.success('Role updated successfully');
            } else {
                await iamPost(PAM_BACKEND_API.IAM_ROLES, {
                    productId: formValues.productId,
                    name: formValues.name.trim(),
                    description: formValues.description.trim(),
                    status: formValues.status,
                    permissionIds,
                });
                toast.success('Role created successfully');
            }

            onSuccess?.();
            onClose?.();
        } catch (error) {
            toast.error(parseErrorMessage(error, 'Failed to save role'));
        } finally {
            setProcessing(false);
        }
    };

    return (
        <Modal
            title={isEdit ? `Edit ${detail.record?.name ?? role?.name ?? 'Role'}` : 'Create Role'}
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
        >
            <div className="space-y-4">
                {isEdit && !detail.loaded ? (
                    <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                        Loading role…
                    </p>
                ) : (
                    <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormInput
                        label="Role name"
                        required
                        placeholder="SOC_ANALYST"
                        value={formValues.name}
                        onChange={(event) =>
                            setFormValues((prev) => ({ ...prev, name: event.target.value }))
                        }
                        error={errors.name}
                    />
                    <SelectField
                        label="Status"
                        options={STATUS_OPTIONS}
                        value={formValues.status}
                        onChange={(event) =>
                            setFormValues((prev) => ({ ...prev, status: event.target.value }))
                        }
                    />
                </div>

                <FormInput label="Product" value={PAM_PRODUCT_CODE} disabled readOnly />
                {errors.productId && <span className="text-sm text-red-500">{errors.productId}</span>}

                <FormTextarea
                    label="Description"
                    placeholder="Security Operations Analyst"
                    rows={2}
                    value={formValues.description}
                    onChange={(event) =>
                        setFormValues((prev) => ({ ...prev, description: event.target.value }))
                    }
                />

                <MultiSelectField
                    label="Permissions"
                    placeholder="Select tbPAM permissions"
                    loading={permissionsLoading}
                    emptyText="No tbPAM permissions"
                    options={permissionOptions}
                    value={selectedPermissions}
                    onChange={(next) => {
                        const pickedAdmin = next.some((option) => {
                            const code =
                                option.code ??
                                permissionOptions.find(
                                    (row) => String(row.value) === String(option.value),
                                )?.code;
                            return code === ADMINISTER_KEY;
                        });
                        if (pickedAdmin && administerOptionId) {
                            setPermissionIds([administerOptionId]);
                            return;
                        }
                        setPermissionIds(
                            next
                                .filter((option) => {
                                    const code =
                                        option.code ??
                                        permissionOptions.find(
                                            (row) => String(row.value) === String(option.value),
                                        )?.code;
                                    return code !== ADMINISTER_KEY;
                                })
                                .map((option) => option.value),
                        );
                    }}
                />

                <p className="text-xs text-gray-500 dark:text-gray-400">
                    {ADMINISTER_KEY} is exclusive (no other permissions). Only {ADMINISTER_KEY} and
                    tbpam.assets.create are synced to Guacamole.
                </p>

                {detail.error && (
                    <p className="rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-600 ring-1 ring-inset ring-amber-500/30 dark:text-amber-300">
                        Could not load the full role record — editing the list data instead.
                    </p>
                )}
                    </>
                )}

                <div className="flex justify-end gap-2 border-t border-gray-200 pt-4 dark:border-gray-700">
                    <button className="btn btn-secondary" onClick={onClose} disabled={processing}>
                        Cancel
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleSubmit}
                        disabled={processing || (isEdit && !detail.loaded)}
                    >
                        {processing ? 'Saving…' : isEdit ? 'Save changes' : 'Create Role'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default RoleModal;
