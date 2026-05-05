import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import TextInputField from './FormFields/TextInputField'
import { FormInput } from '@tb/cybersio-platform-shared'
import NumberInputField from './FormFields/NumberInputField'
import SelectField from './FormFields/SelectField'
import TextAreaField from './FormFields/TextAreaField'
import CheckboxField from './FormFields/CheckboxField'
import KeyValueListField from './FormFields/KeyValueListField'
import { postApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { parseErrorMessage } from '../../utils/errorHandler'
import toast from 'react-hot-toast'

const EnableEngineForm = ({ onBack, onSubmit }) => {
  const [formData, setFormData] = useState({
    path: '',
    type: 'kv',
    maxVersions: '',
    version: '2',
    description: '',
    local: false,
    sealWrap: false,
    forceNoCache: false,
    maxLeaseTTL: '',
    defaultLeaseTTL: '',
    allowedManagedKeys: [],
    requestKeysExcluded: [],
    responseKeysExcluded: [],
    allowedPassthroughHeaders: [],
    allowedResponseHeaders: []
  })

  const [showMethodOptions, setShowMethodOptions] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const transformFormDataToPayload = () => {
    const payload = {
      type: "kv",
      description: formData.description,
      local: formData.local,
      options: {
        version: parseInt(formData.version)
      },
      config: {
        listing_visibility: "hidden",
        force_no_cache: formData.forceNoCache
      }
    }

    // Add optional config fields if they have values
    if (formData.allowedManagedKeys.length > 0) {
      payload.config.allowed_managed_keys = formData.allowedManagedKeys
    }

    if (formData.requestKeysExcluded.length > 0) {
      payload.config.audit_non_hmac_request_keys = formData.requestKeysExcluded
    }

    if (formData.responseKeysExcluded.length > 0) {
      payload.config.audit_non_hmac_response_keys = formData.responseKeysExcluded
    }

    if (formData.allowedPassthroughHeaders.length > 0) {
      payload.config.passthrough_request_headers = formData.allowedPassthroughHeaders
    }

    if (formData.allowedResponseHeaders.length > 0) {
      payload.config.allowed_response_headers = formData.allowedResponseHeaders
    }

    if (formData.maxLeaseTTL) {
      payload.config.max_lease_ttl = `${formData.maxLeaseTTL}s`
    }

    if (formData.defaultLeaseTTL) {
      payload.config.default_lease_ttl = `${formData.defaultLeaseTTL}s`
    }

    if (formData.maxVersions) {
      payload.config.max_versions = parseInt(formData.maxVersions)
    }

    return payload
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      if(!formData.path.trim()) {
        toast.error('Path is required could not be empty or blank')
        return
      }
      const payload = transformFormDataToPayload()
      console.log('Submitting payload:', payload)
      
      // Call the API with the path parameter
      await postApiData(PAM_BACKEND_API.CREATE_SECRET_ENGINE(formData.path), payload)
      
      // Call parent onSubmit callback
      await onSubmit(formData)
      toast.success('Secret engine created successfully')
    } catch (err) {
      console.error('Error enabling engine:', err)
      const errorMessage = parseErrorMessage(err, 'Failed to enable engine')
      setError(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 min-h-screen bg-gray-50 dark:bg-slate-900">
      {/* Header */}
      <div className="mb-8">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white mb-4"
        >
          <ArrowLeft className="w-5 h-5" />
          Back
        </button>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Enable Engine</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-2">
          Configure a new secrets engine
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-lg border border-gray-200 dark:border-slate-800 p-6">
        <div className="space-y-6">
          {/* Path Field */}
          <TextInputField
            label="Path"
            value={formData.path}
            onChange={(value) => handleChange('path', value)}
            placeholder="kv"
            required
            helpText="The path where the secrets engine will be mounted (e.g., 'kv', 'secret', 'myapp')"
          />

          {/* Maximum Number of Versions */}
      <FormInput
      label="Maximum Number of Versions"
  type="number"
  value={formData.maxVersions}
  onWheel={(e) => e.target.blur()}
  onChange={(e) =>
    handleChange(
      'maxVersions',
      e?.target?.value === '' ? '' : Number(e.target.value)
    )
  }
/>

          {/* Version Select */}
          <SelectField
            label="Version"
            value={formData.version}
            onChange={(value) => handleChange('version', value)}
            options={[
              { value: '1', label: 'Version 1' },
              { value: '2', label: 'Version 2' }
            ]}
            helpText="Version is the original version. Secrets Engine Version 2 allows the ability to store multiple key/value pairs. Version 2 added features include: data versioning, TTLs, and check-and-set."
          />

          {/* Description */}
          <TextAreaField
            label="Description"
            value={formData.description}
            onChange={(value) => handleChange('description', value)}
            rows={4}
          />

          {/* Checkboxes */}
          <div className="space-y-4">
            <CheckboxField
              label="Local"
              checked={formData.local}
              onChange={(checked) => handleChange('local', checked)}
              helpText="When replication is enabled, a local mount will not be replicated across clusters. This can only be specified at mount time."
            />

            <CheckboxField
              label="Seal wrap"
              checked={formData.sealWrap}
              onChange={(checked) => handleChange('sealWrap', checked)}
              helpText="When enabled - if a seal supporting seal wrapping is specified in the configuration, all critical security parameters (CSPs) in this backend will be seal wrapped. (For K/V secrets engine, the seal wrapping will be applied to secret data.)"
            />
          </div>

          {/* Hide Method Options Toggle */}
          <div className="border-t border-gray-200 dark:border-slate-700 pt-6">
            <button
              type="button"
              onClick={() => setShowMethodOptions(!showMethodOptions)}
              className="flex items-center gap-2 text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 font-medium"
            >
              <span>{showMethodOptions ? '▼' : '▶'}</span>
              Hide Method Options
            </button>
          </div>

          {/* Method Options Section */}
          {showMethodOptions && (
            <div className="space-y-6 pl-6 border-l-2 border-gray-200 dark:border-slate-700">
              <CheckboxField
                label="Force No Cache"
                checked={formData.forceNoCache}
                onChange={(checked) => handleChange('forceNoCache', checked)}
                helpText="When enabled, the backend will not cache responses for this engine."
              />

              <NumberInputField
                label="Max Lease TTL (seconds)"
                value={formData.maxLeaseTTL}
                onChange={(value) => handleChange('maxLeaseTTL', value)}
                helpText="The maximum lease duration in seconds. All mount/auth duration will be capped at mount time."
              />

              <NumberInputField
                label="Default Lease TTL (seconds)"
                value={formData.defaultLeaseTTL}
                onChange={(value) => handleChange('defaultLeaseTTL', value)}
                helpText="The default lease duration in seconds."
              />

              {/* Key Value Lists */}
              <KeyValueListField
                label="Allowed managed keys"
                values={formData.allowedManagedKeys}
                onChange={(values) => handleChange('allowedManagedKeys', values)}
                helpText="Add one item per row."
              />

              <KeyValueListField
                label="Request keys excluded from HMACing to audit"
                values={formData.requestKeysExcluded}
                onChange={(values) => handleChange('requestKeysExcluded', values)}
                helpText="Add one item per row."
              />

              <KeyValueListField
                label="Response keys excluded from HMACing to audit"
                values={formData.responseKeysExcluded}
                onChange={(values) => handleChange('responseKeysExcluded', values)}
                helpText="Add one item per row."
              />

              <KeyValueListField
                label="Allowed passthrough request headers"
                values={formData.allowedPassthroughHeaders}
                onChange={(values) => handleChange('allowedPassthroughHeaders', values)}
                helpText="Add one item per row."
              />

              <KeyValueListField
                label="Allowed response headers"
                values={formData.allowedResponseHeaders}
                onChange={(values) => handleChange('allowedResponseHeaders', values)}
                helpText="Add one item per row."
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-4 pt-6 border-t border-gray-200 dark:border-slate-700">
            <button
              type="submit"
              disabled={loading || !formData.path}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed"
            >
              {loading ? 'Enabling...' : 'Enable plugin'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="px-6 py-3 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-300 rounded-lg font-medium hover:bg-gray-50 dark:hover:bg-slate-800"
            >
              Back
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

export default EnableEngineForm

