import React from 'react'
import { ArrowLeft } from 'lucide-react'

const formatTTL = (seconds) => {
  if (!seconds) return '-'
  const days = Math.floor(seconds / 86400)
  return `${days} days`
}

const yesNo = (value) => (value ? 'Yes' : 'No')

const AuthMethodDetails = ({ method, onBack }) => {
  const {
    type,
    mountPath,
    accessor,
    description,
    local,
    seal_wrap,
    config = {},
  } = method

  return (
    <div className="p-8 max-w-4xl">
      {/* Back */}
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-sm text-blue-600 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Authentication Methods
      </button>

      {/* Breadcrumb */}
      <p className="text-sm text-gray-400 mb-2">
        Auth Methods / <span>{type}</span>
      </p>

      <h1 className="text-3xl font-bold mb-2 text-gray-700 dark:text-white">
        {type}
      </h1>

      <p className="text-slate-600 mb-6">
        {description ||
          'The Vault UI only supports configuration for this authentication method. For management, the API or CLI should be used.'}
      </p>

      {/* Configuration */}
      <div className="border rounded-md">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <p className="font-medium text-gray-700 dark:text-white">
            Configuration
          </p>
         
        </div>

        <DetailRow label="Type" value={type} />
        <DetailRow label="Path" value={mountPath} />
        <DetailRow label="Accessor" value={accessor} />
        <DetailRow label="Local" value={yesNo(local)} />
        <DetailRow label="Seal wrap" value={yesNo(seal_wrap)} />
        <DetailRow label="Preferred UI login" value="No" />
        <DetailRow
          label="Default Lease TTL"
          value={formatTTL(config.default_lease_ttl)}
        />
        <DetailRow
          label="Max Lease TTL"
          value={formatTTL(config.max_lease_ttl)}
        />
        {config.token_type && (
          <DetailRow
            label="Token type"
            value={config.token_type}
          />
        )}
      </div>
    </div>
  )
}

const DetailRow = ({ label, value }) => (
  <div className="flex justify-between px-4 py-3 border-b last:border-b-0">
    <span className="text-sm text-gray-500">{label}</span>
    <span className="text-sm text-gray-700 dark:text-white">
      {value}
    </span>
  </div>
)

export default AuthMethodDetails
