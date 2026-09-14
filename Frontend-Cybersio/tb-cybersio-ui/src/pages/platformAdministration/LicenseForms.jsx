import React from 'react'
import { FormInput, FormSelect } from '@tb/cybersio-platform-shared'
import {
  getProductFields,
  getDefaultProductFieldValues,
  normalizeProductKey,
  YES_NO_OPTIONS,
} from './licenseProductFields'

const parseDateTime = (value) => {
  if (!value) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const startOfToday = () => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return today
}

const LICENSE_KEY_LENGTH = 16
const LICENSE_KEY_DISPLAY_MAX_LENGTH = 19
const sanitizeLicenseKey = (value = '') =>
  String(value).replace(/[^a-zA-Z0-9]/g, '').slice(0, LICENSE_KEY_LENGTH).toUpperCase()
const formatLicenseKey = (value = '') =>
  sanitizeLicenseKey(value).match(/.{1,4}/g)?.join('-') || ''
const isValidLicenseKey = (value = '') =>
  value.length === LICENSE_KEY_LENGTH && /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$/.test(value)

const REQUIRED_FIELD_MESSAGE = 'This field is required.'
const POSITIVE_VALUE_MESSAGE = 'Value must be greater than 0.'

const getRequiredDateError = (value) => (value ? null : REQUIRED_FIELD_MESSAGE)

const getNumberFieldError = (value, required = true) => {
  if (value === '' || value == null) {
    return required ? REQUIRED_FIELD_MESSAGE : null
  }
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) {
    return POSITIVE_VALUE_MESSAGE
  }
  return null
}

const statusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

export function PlatformLicenseForm({
  values,
  onChange,
  onSubmit,
  loading,
}) {
  const startDate = parseDateTime(values.start_date)
  const endDate = parseDateTime(values.end_date)
  const hasInvalidDateRange = Boolean(startDate && endDate && endDate <= startDate)
  const normalizedLicenseKey = sanitizeLicenseKey(values.license_key || '')
  const hasInvalidLicenseKey = !isValidLicenseKey(normalizedLicenseKey)
  const startIsPast = Boolean(startDate && startDate < startOfToday())

  const handleSubmit = (e) => {
    if (hasInvalidDateRange || hasInvalidLicenseKey || startIsPast) {
      e.preventDefault()
      return
    }
    onSubmit(e)
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <FormInput size="sm" type="number" min="0" label="Max Users *" value={values.max_users} onChange={(e) => onChange('max_users', e.target.value)} />
      <FormInput size="sm" type="number" min="1" label="Max Admins *" value={values.max_admins} onChange={(e) => onChange('max_admins', e.target.value)} />
      <FormInput size="sm" type="number" min="1" label="Max Assets *" value={values.max_assets} onChange={(e) => onChange('max_assets', e.target.value)} />
      <div>
        <FormInput size="sm" type="datetime-local" label="Start Date *" value={values.start_date} onChange={(e) => onChange('start_date', e.target.value)} />
        {startIsPast && (
          <p className="mt-1 text-xs text-rose-500">Start Date must not be a past date.</p>
        )}
      </div>
      <div>
        <FormInput
          size="sm"
          label="License Key * (format XXXX-XXXX-XXXX-XXXX)"
          value={formatLicenseKey(values.license_key)}
          maxLength={LICENSE_KEY_DISPLAY_MAX_LENGTH}
          onChange={(e) => onChange('license_key', sanitizeLicenseKey(e.target.value))}
          placeholder="AB12-CD34-EF56-GH78"
        />
        {hasInvalidLicenseKey && (
          <p className="mt-1 text-xs text-rose-500">License Key must be 16 uppercase alphanumeric characters with at least one letter and one digit.</p>
        )}
      </div>
      <div>
        <FormInput size="sm" type="datetime-local" label="End Date *" min={values.start_date || undefined} value={values.end_date} onChange={(e) => onChange('end_date', e.target.value)} />
        {hasInvalidDateRange && (
          <p className="mt-1 text-xs text-rose-500">End Date must be greater than Start Date.</p>
        )}
      </div>

      <FormSelect size="sm" label="Status" options={statusOptions} value={values.status} onChange={(e) => onChange('status', e.target.value)} />
      {/* <FormSelect label="Enforcement Mode" options={enforcementOptions} value={values.enforcement_mode} onChange={(e) => onChange('enforcement_mode', e.target.value)} /> */}
      <label className="md:col-span-2 flex items-center gap-3 rounded border border-gray-200 dark:border-gray-700 px-3 py-2">
        <input
          type="checkbox"
          checked={Boolean(values.mfa_capability)}
          onChange={(e) => onChange('mfa_capability', e.target.checked)}
          className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
        />
        <span className="text-sm text-gray-700 dark:text-gray-200">
          Enable MFA capability
        </span>
      </label>
      <div className="md:col-span-2">
        <button
          type="submit"
          disabled={loading || hasInvalidDateRange || hasInvalidLicenseKey || startIsPast}
          className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading ? 'Creating...' : 'Create Platform License'}
        </button>
      </div>
    </form>
  )
}

export function ProductLicenseForm({
  values,
  products,
  onChange,
  onSubmit,
  loading,
  isEdit = false,
  readOnly = false,
}) {
  const selectedProduct = products.find((item) => item.value === (values.product_id || ''))
  const selectedProductName = selectedProduct?.label || values.product_name || ''
  const productKey = normalizeProductKey(selectedProductName)
  const { capacity, features } = getProductFields(selectedProductName)

  const startDate = parseDateTime(values.start_date)
  const endDate = parseDateTime(values.end_date)
  const supportStartDate = parseDateTime(values.support_start_date)
  const supportEndDate = parseDateTime(values.support_end_date)
  const hasInvalidDateRange = Boolean(startDate && endDate && endDate <= startDate)
  const hasInvalidSupportDateRange = Boolean(
    supportStartDate && supportEndDate && supportEndDate <= supportStartDate
  )
  // Past-date rule applies on create only; existing licenses may already have started
  const startIsPast = !isEdit && Boolean(startDate && startDate < startOfToday())
  const supportStartIsPast = !isEdit && Boolean(supportStartDate && supportStartDate < startOfToday())
  const normalizedLicenseKey = sanitizeLicenseKey(values.license_key || '')
  const hasInvalidLicenseKey = !isEdit && !isValidLicenseKey(normalizedLicenseKey)

  const startDateError = getRequiredDateError(values.start_date)
  const endDateError = getRequiredDateError(values.end_date)
  const missingRequiredDates = Boolean(startDateError || endDateError)

  const capacityFieldErrors = Object.fromEntries(
    capacity.map((field) => [field.key, getNumberFieldError(values[field.key], field.required)])
  )
  const hasInvalidCapacity = capacity.some((field) => Boolean(capacityFieldErrors[field.key]))

  const handleProductChange = (productId) => {
    const product = products.find((item) => item.value === productId)
    const defaults = getDefaultProductFieldValues(product?.label || '')
    Object.entries(defaults).forEach(([key, val]) => onChange(key, val))
    onChange('product_id', productId)
  }

  const handleSubmit = (e) => {
    if (
      hasInvalidDateRange ||
      hasInvalidSupportDateRange ||
      hasInvalidLicenseKey ||
      startIsPast ||
      supportStartIsPast ||
      missingRequiredDates ||
      hasInvalidCapacity
    ) {
      e.preventDefault()
      return
    }
    onSubmit(e)
  }

  if (readOnly) {
    return null
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="md:col-span-2">
        <FormSelect
          size="sm"
          label="Product *"
          disabled={isEdit}
          options={products}
          value={values.product_id || ''}
          onChange={(e) => handleProductChange(e.target.value)}
        />
      </div>

      <div>
        <FormInput
          size="sm"
          disabled={isEdit}
          type="datetime-local"
          label="Start Date *"
          value={values.start_date}
          onChange={(e) => onChange('start_date', e.target.value)}
          error={startDateError || (startIsPast ? 'Start Date must not be a past date.' : undefined)}
        />
      </div>
      <div>
        <FormInput
          size="sm"
          type="datetime-local"
          label="End Date *"
          min={values.start_date || undefined}
          value={values.end_date}
          onChange={(e) => onChange('end_date', e.target.value)}
          error={endDateError || (hasInvalidDateRange ? 'End Date must be greater than Start Date.' : undefined)}
        />
      </div>

      {/* <div>
        <FormInput
          size="sm"
          disabled={isEdit}
          label="License Key * (format XXXX-XXXX-XXXX-XXXX)"
          value={formatLicenseKey(values.license_key)}
          maxLength={LICENSE_KEY_DISPLAY_MAX_LENGTH}
          onChange={(e) => onChange('license_key', sanitizeLicenseKey(e.target.value))}
          placeholder="AB12-CD34-EF56-GH78"
        />
        {hasInvalidLicenseKey && values.license_key && (
          <p className="mt-1 text-xs text-rose-500">License Key must be 16 uppercase alphanumeric characters with at least one letter and one digit.</p>
        )}
      </div> */}

      <div>
        <FormInput size="sm" disabled={isEdit} type="datetime-local" label="Support Start Date " value={values.support_start_date} onChange={(e) => onChange('support_start_date', e.target.value)} />
        {supportStartIsPast && (
          <p className="mt-1 text-xs text-rose-500">Support Start Date must not be a past date.</p>
        )}
      </div>
      <div>
        <FormInput size="sm" type="datetime-local" label="Support End Date " min={values.support_start_date || undefined} value={values.support_end_date} onChange={(e) => onChange('support_end_date', e.target.value)} />
        {hasInvalidSupportDateRange && (
          <p className="mt-1 text-xs text-rose-500">Support End Date must be greater than Support Start Date.</p>
        )}
      </div>
      <div>
        <FormInput
          size="sm"
          disabled={isEdit}
          label="License Key * (format XXXX-XXXX-XXXX-XXXX)"
          value={formatLicenseKey(values.license_key)}
          maxLength={LICENSE_KEY_DISPLAY_MAX_LENGTH}
          onChange={(e) => onChange('license_key', sanitizeLicenseKey(e.target.value))}
          placeholder="AB12-CD34-EF56-GH78"
        />
        {hasInvalidLicenseKey && values.license_key && (
          <p className="mt-1 text-xs text-rose-500">License Key must be 16 uppercase alphanumeric characters with at least one letter and one digit.</p>
        )}
      </div>

      {values.product_id && (
        <div className="md:col-span-2 pt-2 border-t border-gray-200 dark:border-gray-800 space-y-4">
          {/* <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
            Product-specific licensing attributes
          </p> */}

          {productKey === 'ASTRAAI' ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              No additional licensing attributes are required for Astra AI.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {capacity.map((field) => (
                <div key={field.key}>
                  <FormInput
                    type="number"
                    size="sm"
                    min={field.min || 1}
                    label={`${field.label}${field.required ? ' *' : ''}`}
                    value={values[field.key] ?? ''}
                    onChange={(e) => onChange(field.key, e.target.value)}
                    error={capacityFieldErrors[field.key] || undefined}
                  />
                  {field.description && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{field.description}</p>
                  )}
                </div>
              ))}

              {features.map((field) => (
                <div key={field.key}>
                  <FormSelect
                    size="sm"
                    label={`${field.label}${field.required ? ' *' : ''}`}
                    options={YES_NO_OPTIONS}
                    value={values[field.key] || 'No'}
                    onChange={(e) => onChange(field.key, e.target.value)}
                  />
                  {field.description && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{field.description}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="md:col-span-2">
        <button
          type="submit"
          disabled={
            loading ||
            hasInvalidDateRange ||
            hasInvalidSupportDateRange ||
            hasInvalidLicenseKey ||
            startIsPast ||
            supportStartIsPast ||
            missingRequiredDates ||
            hasInvalidCapacity
          }
          className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading ? 'Saving...' : isEdit ? 'Update Product License' : 'Create Product License'}
        </button>
      </div>
    </form>
  )
}
