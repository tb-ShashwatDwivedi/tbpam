import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, FormInput, FormTextarea } from '@tb/cybersio-platform-shared';
import { toast } from 'react-hot-toast';
import SelectField from '../Common/SelectField';
import MultiSelectField from '../Common/MultiSelectField';
import useIamMeta from '../../hooks/useIamMeta';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamGet, iamPatch, iamPost, normalizeList } from '../../utils/iamApi';
import { parseErrorMessage } from '../../utils/errorHandler';
import { findPamProduct, getPermissionCode, getPermissionIds, PAM_PRODUCT_CODE } from '../../utils/iamFormat';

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

    const permissionOptions = useMemo(
        () =>
            permissions
                .map((permission) => ({
                    value: permission?.id,
                    label: getPermissionCode(permission) || String(permission?.id ?? ''),
                }))
                .filter((option) => option.value),
        [permissions]
    );

    const selectedPermissions = useMemo(
        () =>
            permissionIds.map((id) => {
                const match = permissionOptions.find((option) => String(option.value) === String(id));
                return match ?? { value: id, label: String(id) };
            }),
        [permissionIds, permissionOptions]
    );

    /* Load the role values (create / edit). */
    useEffect(() => {
        if (!isOpen) return;

        const pamProductId = findPamProduct(products)?.id ?? '';
        if (isEdit) {
            setFormValues({
                name: role?.name ?? '',
                status: role?.status ?? 'active',
                productId: pamProductId,
                description: role?.description ?? '',
            });
            setPermissionIds(getPermissionIds(role));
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
    }, [isOpen, role, isEdit]);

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
            if (isEdit) {
                await iamPatch(PAM_BACKEND_API.IAM_ROLE(role.id), {
                    name: formValues.name.trim(),
                    description: formValues.description.trim(),
                    status: formValues.status,
                    permissionIds,
                });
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
            title={isEdit ? `Edit ${role?.name ?? 'Role'}` : 'Create Role'}
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
        >
            <div className="space-y-4">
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
                    onChange={(next) => setPermissionIds(next.map((option) => option.value))}
                />

                <div className="flex justify-end gap-2 border-t border-gray-200 pt-4 dark:border-gray-700">
                    <button className="btn btn-secondary" onClick={onClose} disabled={processing}>
                        Cancel
                    </button>
                    <button className="btn btn-primary" onClick={handleSubmit} disabled={processing}>
                        {processing ? 'Saving…' : isEdit ? 'Save changes' : 'Create Role'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default RoleModal;
