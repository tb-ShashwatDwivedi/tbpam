import React from 'react'
import { formatLicenseStatus, getProductFields } from './licenseProductFields'
import { toDateTimeLocalValue } from './Administrations'

const formatDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

const formatLicenseKey = (value = '') => {
  const raw = String(value).replace(/[^a-zA-Z0-9]/g, '')
  return raw.match(/.{1,4}/g)?.join('-') || raw || '-'
}

function DetailRow({ label, value }) {
  return (
    <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
      <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
      <div className="text-sm font-medium text-gray-900 dark:text-gray-100 break-all">{value ?? '-'}</div>
    </div>
  )
}

export default function ProductLicenseView({ license }) {
  if (!license) return null

  const productName = license.product_name || ''
  const { capacity, features } = getProductFields(productName)

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
      <DetailRow label="Product" value={productName} />
      <DetailRow label="License Key" value={formatLicenseKey(license.license_key)} />
      <DetailRow label="Status" value={formatLicenseStatus(license.status)} />
      <DetailRow label="Start Date" value={formatDate(license.start_date)} />
      <DetailRow label="End Date" value={formatDate(license.end_date)} />
      <DetailRow label="Support Start Date" value={formatDate(license.support_start_date)} />
      <DetailRow label="Support End Date" value={formatDate(license.support_end_date)} />

      {capacity.map((field) => (
        <DetailRow
          key={field.key}
          label={field.label}
          value={
            field.key === 'storage_value'
              ? (license.storage_value_gb ?? license.storage_value ?? '-')
              : (license[field.key] ?? '-')
          }
        />
      ))}

      {features.map((field) => (
        <DetailRow
          key={field.key}
          label={field.label}
          value={license[field.key] ?? license.metadata?.[field.key] ?? '-'}
        />
      ))}
    </div>
  )
}

export function mapLicenseRowToView(row) {
  return {
    ...row,
    start_date: row?.start_date,
    end_date: row?.end_date,
    support_start_date: row?.support_start_date,
    support_end_date: row?.support_end_date,
  }
}

export function mapLicenseRowToProductForm(row) {
  const base = {
    product_id: row?.product_id != null ? String(row.product_id) : '',
    product_name: row?.product_name || '',
    license_key: row?.license_key != null ? String(row.license_key) : '',
    end_date: toDateTimeLocalValue(row?.end_date),
    start_date: toDateTimeLocalValue(row?.start_date),
    status: row?.status || 'issued',
    eps_value: row?.eps_value != null ? String(row.eps_value) : '',
    storage_value: row?.storage_value_gb != null
      ? String(row.storage_value_gb)
      : (row?.storage_value != null ? String(row.storage_value) : ''),
    support_start_date: toDateTimeLocalValue(row?.support_start_date),
    support_end_date: toDateTimeLocalValue(row?.support_end_date),
    id: row?.license_id,
    max_soc_analyst_users: row?.max_soc_analyst_users != null ? String(row.max_soc_analyst_users) : '',
    max_enterprise_users: row?.max_enterprise_users != null ? String(row.max_enterprise_users) : '',
    max_enterprise_entities: row?.max_enterprise_entities != null ? String(row.max_enterprise_entities) : '',
    max_enterprise_applications: row?.max_enterprise_applications != null ? String(row.max_enterprise_applications) : '',
    max_devices: row?.max_devices != null ? String(row.max_devices) : '',
    itdr_capability: row?.itdr_capability || 'No',
    password_vault_capability: row?.password_vault_capability || 'No',
    mfa_capability: row?.mfa_capability || 'No',
    aaa_capability: row?.aaa_capability || 'No',
    captive_portal_capability: row?.captive_portal_capability || 'No',
    va_capability: row?.va_capability || 'No',
  }
  return base
}
