import React, { useState, useEffect } from 'react';
import { Modal, StatusBadge, FormMultiSelect, FormInput } from '@tb/cybersio-platform-shared';
import { Eye, EyeOff } from 'lucide-react';
import Swal from 'sweetalert2';

// Validation functions
const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const validatePassword = (password) => {
  const minLength = password.length >= 8;
  const maxLength = password.length <= 64;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasDigits = /[0-9]/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);

  return {
    isValid: minLength && maxLength && hasUppercase && hasLowercase && hasDigits && hasSpecialChar,
    errors: {
      minLength: !minLength ? 'Password must be at least 8 characters long' : '',
      maxLength: !maxLength ? 'Password must not exceed 64 characters' : '',
      uppercase: !hasUppercase ? 'Password must contain at least one uppercase letter' : '',
      lowercase: !hasLowercase ? 'Password must contain at least one lowercase letter' : '',
      digits: !hasDigits ? 'Password must contain at least one digit' : '',
      specialChar: !hasSpecialChar ? 'Password must contain at least one special character' : ''
    }
  };
};

export default function UserModal({
  isOpen,
  onClose,
  editUser,
  onSubmit,
  saving = false,
  roles = [] // Accept roles as prop with default empty array
}) {
  
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    roles: [],
    status: 'active'
  });
  const [showPassword, setShowPassword] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});

  // Initialize form when editUser changes
  useEffect(() => {
    if (editUser) {
      const userRoles = Array.isArray(editUser.roles)
        ? editUser.roles
        : editUser.role != null && editUser.role !== ''
          ? [editUser.role]
          : [];
      setForm({
        name: editUser.name,
        email: editUser.email,
        password: '',
        roles: userRoles.map((id) => Number(id)).filter((n) => !Number.isNaN(n)),
        status: editUser.status || 'active'
      });
    } else {
      setForm({ name: '', email: '', password: '', roles: [], status: 'active' });
    }
    setValidationErrors({});
    setShowPassword(false);
  }, [editUser]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: value }));

    // Clear validation errors when user starts typing
    if (validationErrors[name]) {
      setValidationErrors(prev => ({ ...prev, [name]: '' }));
    }
  }

  function validateForm() {
    const errors = {};

    // Name validation
    if (!form.name.trim()) {
      errors.name = 'Name is required';
    } else if (form.name.trim().length < 3) {
      errors.name = 'Name must be at least 3 characters long';
    } else if (form.name.trim().length > 100) {
      errors.name = 'Name must not exceed 100 characters';
    }

    // Email validation
    if (!form.email.trim()) {
      errors.email = 'Email is required';
    } else if (!validateEmail(form.email)) {
      errors.email = 'Please enter a valid email address';
    }

    // Password validation
    if (!editUser && !form.password) {
      errors.password = 'Password is required';
    } else if (form.password) {
      const passwordValidation = validatePassword(form.password);
      if (!passwordValidation.isValid) {
        const passwordErrors = Object.values(passwordValidation.errors).filter(err => err);
        errors.password = passwordErrors.join('. ');
      }
    }

    // Role validation
    if (!Array.isArray(form.roles) || form.roles.length === 0) {
      errors.roles = 'At least one role is required';
    }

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
      setForm({ name: '', email: '', password: '', roles: [], status: 'active' });
      setValidationErrors({});
      setShowPassword(false);
    } catch {
      // Keep form data on API failure; parent shows the error message.
    }
  }

  const roleOptions = roles.map((r) => ({ value: r.id, label: r.label }));
  const selectedRoles = roleOptions.filter((opt) =>
    form.roles.some((id) => Number(id) === Number(opt.value))
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setForm({ name: '', email: '', password: '', roles: [], status: 'active' });
        onClose();
      }}
      title={editUser ? 'Edit User' : 'Add User'}
    >
      <form className="space-y-6" onSubmit={handleSubmit}>
        <FormInput
          label="Name"
          name="name"
          value={form.name}
          onChange={handleChange}
          disabled={!!editUser}
          maxLength={100}
          required
          error={validationErrors.name}
          placeholder="Enter full name"
        />

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Email <span className="text-red-500">*</span>
          </label>
          <input
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            className={`w-full rounded-lg border shadow-sm focus:outline-none focus:ring-2 transition-all duration-200 ease-in-out px-4 py-3 text-base min-h-[44px] placeholder-gray-500 dark:placeholder-gray-400 ${validationErrors.email
              ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20'
              : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 hover:border-gray-400 dark:hover:border-gray-500'
              } text-gray-900 dark:text-white`}
            placeholder="Enter email address"
          />
          {validationErrors.email && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-start">
              <span className="mr-1">⚠</span>
              {validationErrors.email}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Password {!editUser && <span className="text-red-500">*</span>}
            {editUser && <span className="text-sm text-gray-500 dark:text-gray-400">(leave blank to keep current)</span>}
          </label>
          <div className="relative">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={handleChange}
              className={`w-full rounded-lg border shadow-sm focus:outline-none focus:ring-2 transition-all duration-200 ease-in-out px-4 py-3 pr-12 text-base min-h-[44px] placeholder-gray-500 dark:placeholder-gray-400 ${validationErrors.password
                ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20'
                : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 hover:border-gray-400 dark:hover:border-gray-500'
                } text-gray-900 dark:text-white`}
              placeholder="Enter password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {validationErrors.password && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-start">
              <span className="mr-1">⚠</span>
              {validationErrors.password}
            </p>
          )}
          <div className="mt-3 text-sm text-gray-500 dark:text-gray-400">
            Password must contain:
            <ul className="list-disc list-inside mt-2 space-y-1">
              <li>At least 8 characters</li>
              <li>At most 64 characters</li>
              <li>One uppercase letter</li>
              <li>One lowercase letter</li>
              <li>One digit</li>
              <li>One special character</li>
            </ul>
          </div>
        </div>
        <FormMultiSelect
          label="Roles"
          required
          options={roleOptions}
          value={selectedRoles}
          onChange={(selected) => {
            const next = selected
              .map((o) => Number(o.value))
              .filter((n) => !Number.isNaN(n));
            setForm((prev) => ({ ...prev, roles: next }));
            if (validationErrors.roles) {
              setValidationErrors((prev) => ({ ...prev, roles: '' }));
            }
          }}
          error={validationErrors.roles}
          placeholder={roles.length === 0 ? 'Loading roles...' : 'Select roles'}
          disabled={roles.length === 0}
          loading={roles.length === 0}
        />
        {roles.length === 0 && (
          <p className="mt-2 text-sm text-yellow-600 dark:text-yellow-400 flex items-start">
            <span className="mr-1">⚠</span>
            No roles available. Please try again later.
          </p>
        )}

        <div>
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
                {form.status === 'active' ? 'User can login and access the system' : 'User cannot login or access the system'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end space-x-4 pt-6 border-t border-gray-200 dark:border-gray-600">
          <button
            type="button"
            onClick={() => {
              setForm({ name: '', email: '', password: '', roles: [], status: 'active' });
              onClose();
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
              editUser ? 'Update User' : 'Add User'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
