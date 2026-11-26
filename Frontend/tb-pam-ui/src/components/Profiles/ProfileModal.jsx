import React, { useCallback, useEffect, useState } from 'react';
import { Modal, FormInput, FormTextarea } from '@tb/cybersio-platform-shared';
import { toast } from 'react-hot-toast';
import MultiSelectField from '../Common/MultiSelectField';
import useIamMeta from '../../hooks/useIamMeta';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamGet, iamGetById, iamPatch, iamPost, normalizeList } from '../../utils/iamApi';
import { patchApiData } from '../../utils/api_new';
import { parseErrorMessage } from '../../utils/errorHandler';
import {
    findPamProduct,
    getEmbeddedPermissions,
    getEmbeddedRoles,
    getEmbeddedUsers,
    getPermissionCode,
    getRoleIds,
    getUserDisplayName,
    getUserIds,
    PAM_PRODUCT_CODE,
} from '../../utils/iamFormat';
import { filterCoreSyncKeys } from '../../utils/corePermissionSync';

const iamUsername = (user) =>
    String(user?.username || user?.userName || user?.preferredUsername || '').trim();

const OPTION_LIMIT = 100;

/**
 * Create / edit a profile.
 *
 * POST /v2/api/profiles        { productId, name, description, roleIds, userIds }
 * PATCH /v2/api/profiles/{id}  { name, description, roleIds, userIds }
 */
const ProfileModal = ({ isOpen, onClose, profile, onSuccess }) => {
    const isEdit = Boolean(profile?.id);

    const { products } = useIamMeta();

    const [formValues, setFormValues] = useState({
        name: '',
        productId: '',
        description: '',
    });
    const [roleOptions, setRoleOptions] = useState([]);
    const [userOptions, setUserOptions] = useState([]);
    const [selectedRoles, setSelectedRoles] = useState([]);
    const [selectedUsers, setSelectedUsers] = useState([]);
    const [optionsLoading, setOptionsLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [processing, setProcessing] = useState(false);

    /* Full profile record from `GET /v2/api/profiles/{id}` (edit mode only). */
    const [detail, setDetail] = useState({ record: null, loaded: false, error: null });

    /* Load the role + user pickers. */
    const loadRoleOptions = useCallback(async () => {
        setOptionsLoading(true);
        try {
            const response = await iamGet(
                PAM_BACKEND_API.IAM_ROLES_LIST({ page: 0, limit: OPTION_LIMIT, product: PAM_PRODUCT_CODE })
            );
            const { items } = normalizeList(response, OPTION_LIMIT);
            setRoleOptions(
                items.map((role) => ({ value: role?.id, label: role?.name ?? String(role?.id) }))
            );
        } catch {
            setRoleOptions([]);
        } finally {
            setOptionsLoading(false);
        }
    }, []);

    const loadUserOptions = useCallback(async (search = '') => {
        setOptionsLoading(true);
        try {
            const response = await iamGet(PAM_BACKEND_API.IAM_USERS_LIST(0, OPTION_LIMIT, search));
            const { items } = normalizeList(response, OPTION_LIMIT);
            setUserOptions(
                items.map((user) => ({
                    value: user?.id,
                    label: getUserDisplayName(user),
                    username: iamUsername(user),
                }))
            );
        } catch {
            setUserOptions([]);
        } finally {
            setOptionsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        loadRoleOptions();
        loadUserOptions();
    }, [isOpen, loadRoleOptions, loadUserOptions]);

    /* Load the full profile record so the edit form is filled from the API
       instead of the trimmed list row. */
    useEffect(() => {
        if (!isOpen) return undefined;

        if (!isEdit || !profile?.id) {
            setDetail({ record: null, loaded: true, error: null });
            return undefined;
        }

        let cancelled = false;
        setDetail({ record: null, loaded: false, error: null });

        iamGetById(PAM_BACKEND_API.IAM_PROFILE, profile.id)
            .then((record) => {
                if (!cancelled) setDetail({ record, loaded: true, error: null });
            })
            .catch((error) => {
                if (!cancelled) setDetail({ record: null, loaded: true, error });
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, isEdit, profile?.id]);

    /* Seed the form (create / edit). */
    useEffect(() => {
        if (!isOpen) return;

        /* In edit mode wait for the by-id record, so the form is seeded with
           the complete profile. */
        if (isEdit && !detail.loaded) return;

        const pamProductId = findPamProduct(products)?.id ?? '';
        const source = isEdit ? (detail.record ?? profile) : null;

        if (isEdit) {
            setFormValues({
                name: source?.name ?? '',
                productId: pamProductId,
                description: source?.description ?? '',
            });

            const embeddedRoles = getEmbeddedRoles(source);
            setSelectedRoles(
                embeddedRoles.length > 0
                    ? embeddedRoles.map((role) => ({ value: role?.id, label: role?.name }))
                    : getRoleIds(source).map((id) => ({ value: id, label: id }))
            );

            const embeddedUsers = getEmbeddedUsers(source);
            setSelectedUsers(
                embeddedUsers.length > 0
                    ? embeddedUsers.map((user) => ({
                          value: user?.id,
                          label: getUserDisplayName(user),
                          username: iamUsername(user),
                      }))
                    : getUserIds(source).map((id) => ({ value: id, label: id }))
            );
        } else {
            setFormValues({
                name: '',
                productId: pamProductId,
                description: '',
            });
            setSelectedRoles([]);
            setSelectedUsers([]);
        }
        setErrors({});
        /* `products` is intentionally not a dependency — it loads async and would
           otherwise wipe whatever the user already typed. */
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, detail, profile, isEdit]);

    useEffect(() => {
        const pamProductId = findPamProduct(products)?.id;
        if (!isOpen || !pamProductId) return;
        setFormValues((prev) => (prev.productId === pamProductId ? prev : { ...prev, productId: pamProductId }));
    }, [isOpen, products]);

    /* Keep the chip labels in sync with the loaded option lists. */
    useEffect(() => {
        if (roleOptions.length === 0) return;
        setSelectedRoles((prev) =>
            prev.map((option) => ({
                ...option,
                label:
                    roleOptions.find((candidate) => String(candidate.value) === String(option.value))
                        ?.label ?? option.label,
            }))
        );
    }, [roleOptions]);

    useEffect(() => {
        if (userOptions.length === 0) return;
        setSelectedUsers((prev) =>
            prev.map((option) => {
                const match = userOptions.find(
                    (candidate) => String(candidate.value) === String(option.value)
                );
                return {
                    ...option,
                    label: match?.label ?? option.label,
                    username: match?.username ?? option.username,
                };
            })
        );
    }, [userOptions]);

    const validate = () => {
        const nextErrors = {};
        if (!formValues.name.trim()) nextErrors.name = 'Name is required';
        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;

        setProcessing(true);
        try {
            const roleIds = selectedRoles.map((role) => role.value);
            const userIds = selectedUsers.map((user) => user.value);

            if (isEdit) {
                await iamPatch(PAM_BACKEND_API.IAM_PROFILE(profile.id), {
                    name: formValues.name.trim(),
                    description: formValues.description.trim(),
                    roleIds,
                    userIds,
                });
                toast.success('Profile updated successfully');
            } else {
                await iamPost(PAM_BACKEND_API.IAM_PROFILES, {
                    productId: formValues.productId,
                    name: formValues.name.trim(),
                    description: formValues.description.trim(),
                    roleIds,
                    userIds,
                });
                toast.success('Profile created successfully');
            }

            const keys = [];
            for (const role of selectedRoles) {
                try {
                    const record = await iamGetById(PAM_BACKEND_API.IAM_ROLE, role.value);
                    for (const permission of getEmbeddedPermissions(record)) {
                        const code = getPermissionCode(permission);
                        if (code) keys.push(code);
                    }
                } catch {
                    /* role detail optional — still PATCH if we already have keys */
                }
            }
            const coreKeys = filterCoreSyncKeys(keys);
            const usernames = selectedUsers.map((user) => user.username).filter(Boolean);
            if (coreKeys.length && usernames.length) {
                for (const username of usernames) {
                    await patchApiData(PAM_BACKEND_API.USER_SYSTEM_PERMISSIONS(username), {
                        keys: coreKeys,
                    });
                }
            }

            onSuccess?.();
            onClose?.();
        } catch (error) {
            toast.error(parseErrorMessage(error, 'Failed to save profile'));
        } finally {
            setProcessing(false);
        }
    };

    return (
        <Modal
            title={isEdit ? `Edit ${detail.record?.name ?? profile?.name ?? 'profile'}` : 'Create profile'}
            isOpen={isOpen}
            onClose={onClose}
            size="lg"
        >
            <div className="space-y-4">
                {isEdit && !detail.loaded ? (
                    <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                        Loading profile…
                    </p>
                ) : (
                    <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormInput
                        label="Name"
                        required
                        placeholder="CyberSIO admin kit"
                        value={formValues.name}
                        onChange={(event) =>
                            setFormValues((prev) => ({ ...prev, name: event.target.value }))
                        }
                        error={errors.name}
                    />
                    <FormInput label="Product" value={PAM_PRODUCT_CODE} disabled readOnly />
                </div>

                <FormTextarea
                    label="Description"
                    placeholder="Role bundle for CyberSIO IAM users"
                    rows={2}
                    value={formValues.description}
                    onChange={(event) =>
                        setFormValues((prev) => ({ ...prev, description: event.target.value }))
                    }
                />

                <MultiSelectField
                    label="Roles"
                    placeholder="Search roles to include..."
                    options={roleOptions}
                    value={selectedRoles}
                    onChange={setSelectedRoles}
                    loading={optionsLoading}
                    emptyText="No roles available"
                />

                <MultiSelectField
                    label="Users"
                    placeholder="Assign users now (optional)..."
                    options={userOptions}
                    value={selectedUsers}
                    onChange={setSelectedUsers}
                    loading={optionsLoading}
                    emptyText="No users available"
                    onSearch={(term) => loadUserOptions(term)}
                />

                {detail.error && (
                    <p className="rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-600 ring-1 ring-inset ring-amber-500/30 dark:text-amber-300">
                        Could not load the full profile record — editing the list data instead.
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
                        {processing ? 'Saving…' : isEdit ? 'Save changes' : 'Create profile'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default ProfileModal;
