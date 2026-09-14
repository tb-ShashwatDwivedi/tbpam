import React, { useState, useEffect, useMemo } from 'react';
import { Modal, StatusBadge, FormMultiSelect, FormInput, useSharedUser as useUser } from '@tb/cybersio-platform-shared';
import Swal from 'sweetalert2';
import { rbacAPI } from '../services/api';
import {
  MAX_DESCRIPTION_CHARS,
  MAX_NAME_CHARS,
  limitToMaxChars,
} from '../utils/textUtils';

/** Map catalog `permission_name` (e.g. cyb.admin) to short UI label. */
function catalogPermissionLabel(permissionName) {
  const key = (permissionName || '').toLowerCase();
  if (key === 'cyb.admin' || key.endsWith('.admin')) return 'admin';
  if (key === 'cyb.user' || key.endsWith('.user')) return 'user';
  const last = (permissionName || '').split('.').pop();
  return (last || permissionName || 'permission').toLowerCase();
}

// Dropdown roles will be fetched from API

export default function RoleModal({
  isOpen,
  onClose,
  editRole,
  onSubmit,
  saving = false
}) {
  const [form, setForm] = useState({
    name: '',
    product: [],
    permission_ids: [],
    inheritedRole: '',
    status: 'active',
    description: ''
  });
  const [validationErrors, setValidationErrors] = useState({});
  const [roleOptions, setRoleOptions] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [rolesError, setRolesError] = useState('');
  const [permissionCatalog, setPermissionCatalog] = useState([]);
  const [permissionsLoading, setPermissionsLoading] = useState(false);
  const [permissionsError, setPermissionsError] = useState('');
  const [productOptions, setProductOptions] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState('');
  const { userProfile } = useUser()

  // Initialize form when editRole changes
  useEffect(() => {
    if (editRole) {
      setForm({
        name: editRole.name,
        product: Array.isArray(editRole.product)
          ? editRole.product
          : (editRole.product ? [editRole.product] : []),
        permission_ids: Array.isArray(editRole.permission_ids)
          ? editRole.permission_ids.map((id) => Number(id)).filter((n) => !Number.isNaN(n))
          : [],
        inheritedRole: editRole.inheritedRole || '',
        status: editRole.status || 'active',
        description: editRole.description || ''
      });
    } else {
      setForm({
        name: '',
        product: [],
        permission_ids: [],
        inheritedRole: '',
        status: 'active',
        description: ''
      });
    }
    setValidationErrors({});
  }, [editRole]);
  const isAdmin = ["cyb.admin", "admin"].some(
    role =>
      userProfile?.catalog_permissions?.some(
        itm => itm.permission_name === role
      )
  );

  const mergedProductOptions = useMemo(() => {
    const byValue = new Map(productOptions.map((option) => [option.value, option]));
    const selectedProducts = Array.isArray(form.product) ? form.product : [];

    for (const product of selectedProducts) {
      const value = typeof product === 'object' ? product?.value : product;
      if (!value || byValue.has(value)) continue;
      byValue.set(
        value,
        typeof product === 'object'
          ? { value: product.value, label: product.label || product.value }
          : { value, label: value }
      );
    }

    return Array.from(byValue.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [productOptions, form.product]);

  // Fetch licensed products when modal opens
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setProductsLoading(true);
    setProductsError('');

    rbacAPI.getLicensedProducts(isAdmin)
      .then((options) => {
        if (!isMounted) return;
        setProductOptions(Array.isArray(options) ? options : []);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load licensed products:', err);
        setProductsError('Failed to load licensed products. Please try again later.');
        setProductOptions([]);
      })
      .finally(() => {
        if (!isMounted) return;
        setProductsLoading(false);
      });

    return () => { isMounted = false; };
  }, [isOpen, isAdmin]);
  

  // Fetch dropdown roles for inheritedRole
  useEffect(() => {
    let isMounted = true;
    setRolesLoading(true);
    setRolesError('');
    rbacAPI.getDropdownRoles()
      .then((options) => {
        if (!isMounted) return;
        setRoleOptions(options);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load dropdown roles:', err);
        setRolesError('Failed to load roles. Please try again later.');
        setRoleOptions([]);
      })
      .finally(() => {
        if (!isMounted) return;
        setRolesLoading(false);
      });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    setPermissionsLoading(true);
    setPermissionsError('');
    rbacAPI
      .getCatalogPermissions()
      .then((rows) => {
        
        if (!isMounted) return;
        isAdmin ?
        setPermissionCatalog(Array.isArray(rows) ? rows.filter(itm=>itm.permission_name !='super_admin') : []) : setPermissionCatalog(rows.filter(itm=>itm.permission_name==='cyb.admin'))
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load catalog permissions:', err);
        setPermissionsError('Failed to load permissions. Please try again later.');
        setPermissionCatalog([]);
      })
      .finally(() => {
        if (!isMounted) return;
        setPermissionsLoading(false);
      });
    return () => { isMounted = false; };
  }, []);

  

  const permissionOptions = permissionCatalog.map((p) => ({
    value: Number(p.id),
    label: p.permission_name
  })).filter((o) => !Number.isNaN(o.value));

  const permissionMultiSelectValue = form.permission_ids
    .map((id) => permissionOptions.find((o) => o.value === id))
    .filter(Boolean);

  function handleChange(e) {
    const { name, value } = e.target;
    const nextValue = name === 'description' ? limitToMaxChars(value) : value;
    setForm(f => ({ ...f, [name]: nextValue }));

    // Clear validation errors when user starts typing
    if (validationErrors[name]) {
      setValidationErrors(prev => ({ ...prev, [name]: '' }));
    }
  }

  function handleInheritedRoleChange(e) {
    const value = e.target.value;
    setForm(f => ({ ...f, inheritedRole: value }));
    if (validationErrors.inheritedRole) {
      setValidationErrors(prev => ({ ...prev, inheritedRole: '' }));
    }
  }

  function validateForm() {
    const errors = {};

    // Name validation
    if (!form.name.trim()) {
      errors.name = 'Name is required';
    } else if (form.name.trim().length > MAX_NAME_CHARS) {
      errors.name = `Name must not exceed ${MAX_NAME_CHARS} characters`;
    }

    // Product validation (multi-select must have at least one)
    if (!Array.isArray(form.product) || form.product.length === 0) {
      errors.product = 'Select at least one product';
    }

    if (!Array.isArray(form.permission_ids) || form.permission_ids.length === 0) {
      errors.permission_ids = 'Select at least one permission';
    }

    if (form.description && form.description.length > MAX_DESCRIPTION_CHARS) {
      errors.description = `Description must not exceed ${MAX_DESCRIPTION_CHARS} characters`;
    }

    // Inherited role validation (single select)
    // if (!form.inheritedRole) {
    //   errors.inheritedRole = 'Inherited role is required';
    // }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!validateForm()) {
      Swal.fire({
        title: 'Validation Error',
        text: 'Please fix the form errors before submitting.',
        icon: 'error'
      });
      return;
    }

    try {
      await onSubmit(form);
      setForm({
        name: '',
        product: [],
        permission_ids: [],
        inheritedRole: '',
        status: 'active',
        description: ''
      });
      setValidationErrors({});
    } catch {
      // Keep form data on API failure; parent shows the error message.
    }
  }

  // No-op

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setForm({
          name: '',
          product: [],
          permission_ids: [],
          inheritedRole: '',
          status: 'active',
          description: ''
        })
        onClose()
      }}
      title={editRole ? 'Edit Role' : 'Add Role'}
    >
      <form className="space-y-6" onSubmit={handleSubmit}>
        <FormInput
          label="Name"
          name="name"
          value={form.name}
          onChange={handleChange}
          disabled={!!editRole}
          maxLength={MAX_NAME_CHARS}
          required
          error={validationErrors.name}
          placeholder="Enter role name"
        />

        {/* Product Field (multi-select) */}
        <FormMultiSelect
          label="Products"
          required
          options={mergedProductOptions}
          value={Array.isArray(form.product) ? form.product : []}
          onChange={(newValues) => {
            setForm((prev) => ({ ...prev, product: newValues }));
            if (validationErrors.product) {
              setValidationErrors((prev) => ({ ...prev, product: '' }));
            }
          }}
          error={productsError || validationErrors.product}
          helpText={productsError ? undefined : 'Choose one or more products'}
          placeholder={productsLoading ? 'Loading products...' : 'Select products'}
          disabled={productsLoading}
          loading={productsLoading}
        />
        <FormMultiSelect
          label="Permissions"
          required
          options={permissionOptions}
          value={permissionMultiSelectValue}
          onChange={(selected) => {
            const next = selected
              .map((o) => Number(o.value))
              .filter((n) => !Number.isNaN(n));
            setForm((prev) => ({ ...prev, permission_ids: next }));
            if (validationErrors.permission_ids) {
              setValidationErrors((prev) => ({ ...prev, permission_ids: '' }));
            }
          }}
          error={permissionsError || validationErrors.permission_ids}
          helpText={permissionsError ? undefined : 'Choose one or more permissions'}
          placeholder={permissionsLoading ? 'Loading permissions...' : 'Select permissions'}
          disabled={permissionsLoading}
        />

        {/* Description Field */}
        {/* <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Description
          </label>
          <textarea
            name="description"
            value={form.description}
            onChange={handleChange}
            maxLength={MAX_DESCRIPTION_CHARS}
            rows={3}
            className={`w-full rounded-lg border shadow-sm focus:outline-none focus:ring-2 transition-all duration-200 ease-in-out px-4 py-3 text-base placeholder-gray-500 dark:placeholder-gray-400 ${validationErrors.description
              ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20'
              : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 hover:border-gray-400 dark:hover:border-gray-500'
              } text-gray-900 dark:text-white`}
            placeholder="Enter role description"
          />
          <div className="mt-2 flex items-center justify-end gap-3">
           
            <p className={`text-sm ${form.description.length >= MAX_DESCRIPTION_CHARS ? 'text-amber-600 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400'}`}>
              {form.description.length}/{MAX_DESCRIPTION_CHARS} 
            </p>
          </div>
          {validationErrors.description && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-start">
              <span className="mr-1">⚠</span>
              {validationErrors.description}
            </p>
          )}
        </div> */}

        {/* Inherited Role Field (single select from API) */}
        {/* <FormSelect
          label="Inherited Role"
          required
          value={form.inheritedRole}
          onChange={handleInheritedRoleChange}
          name="inheritedRole"
          options={roleOptions}
          placeholder={rolesLoading ? 'Loading roles...' : 'Select inherited role'}
          error={rolesError || validationErrors.inheritedRole}
          helpText={rolesError ? undefined : 'Choose a base role to inherit from'}
          disabled={rolesLoading}
        /> */}

        {/* Status Field */}
        {/* <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Status <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              className={`w-full rounded-lg border shadow-sm focus:outline-none focus:ring-2 transition-all duration-200 ease-in-out px-4 py-3 text-base min-h-[44px] appearance-none pr-12 cursor-pointer ${validationErrors.status
                ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20'
                : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 hover:border-gray-400 dark:hover:border-gray-500'
                } text-gray-900 dark:text-white`}
            >
              <option value="active" className="bg-white dark:bg-gray-700">Active</option>
              <option value="inactive" className="bg-white dark:bg-gray-700">Inactive</option>
            </select>
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
          {validationErrors.status && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-start">
              <span className="mr-1">⚠</span>
              {validationErrors.status}
            </p>
          )}
          <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <div className="flex items-center space-x-2">
              <StatusBadge
                status={form.status === 'active' ? 'Active' : 'Inactive'}
                variant={form.status === 'active' ? 'success' : 'error'}
              />
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {form.status === 'active' ? 'Role is active and can be assigned to users' : 'Role is inactive and cannot be assigned'}
              </p>
            </div>
          </div>
        </div> */}

        {/* Form Actions */}
        <div className="flex justify-end space-x-4 pt-6 border-t border-gray-200 dark:border-gray-600">
          <button
            type="button"
            onClick={() => {
              setForm({
                name: '',
                product: [],
                permission_ids: [],
                inheritedRole: '',
                status: 'active',
                description: ''
              })
              onClose()
            }}
            className="px-6 py-3 text-gray-700 dark:text-gray-300 bg-gray-200 dark:bg-gray-600 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors min-h-[44px] text-base font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[44px] text-base font-medium flex items-center justify-center"
          >
            {saving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Saving...
              </>
            ) : (
              editRole ? 'Update Role' : 'Add Role'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
