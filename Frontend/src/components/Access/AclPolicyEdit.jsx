import React, { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useParams, useNavigate } from 'react-router-dom'
import Editor from '@monaco-editor/react'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { getApiData, postApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { handleApiError } from '../../utils/errorHandler'

const AclPolicyEdit = () => {
  const { policyName } = useParams()
  const navigate = useNavigate()
  const [policy, setPolicy] = useState('')
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    getApiData(PAM_BACKEND_API.VIEW_POLICY(policyName))
      .then((res) => setPolicy(res.data.data.policy))
      .catch((error) => {
        handleApiError(error, toast.error, 'Failed to load policy')
      })
  }, [policyName])

  const validateJSON = (content) => {
    try {
      JSON.parse(content)
      return { isValid: true, error: null }
    } catch (error) {
      return { isValid: false, error: error.message }
    }
  }

  const validateForm = () => {
    const newErrors = {}

    if (!policy.trim()) {
      newErrors.policy = 'Policy content is required'
    } else {
      const validation = validateJSON(policy)
      if (!validation.isValid) {
        newErrors.policy = `Invalid JSON: ${validation.error}`
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleUpdate = async () => {
    if (!validateForm()) return

    setLoading(true)
    try {
      await postApiData(
        PAM_BACKEND_API.UPDATE_ACL_POLICIES(policyName),
        {
          name: policyName,
          policy: policy
        }
      )

      toast.success('Policy updated successfully')
      navigate('/pam/acl-policies')
    } catch (error) {
      handleApiError(error, toast.error, 'Failed to update policy')
    } finally {
      setLoading(false)
    }
  }

  const formatPolicy = () => {
    try {
      const formatted = JSON.stringify(JSON.parse(policy), null, 2)
      setPolicy(formatted)
      toast.success('JSON formatted successfully')
    } catch (error) {
      toast.error('Invalid JSON - cannot format')
    }
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={() => navigate('/pam/acl-policies')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white mb-4"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to Policies
        </button>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Edit Policy: {policyName}
        </h1>
      </div>

      {/* Policy Editor */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Policy <span className="text-red-500">*</span>
          </label>
          <button
            type="button"
            onClick={formatPolicy}
            className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 
                     bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 
                     dark:hover:bg-gray-600 transition-colors"
          >
            Format JSON
          </button>
        </div>

        <div className="border border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden">
          <Editor
            height="400px"
            language="json"
            value={policy}
            onChange={(value) => setPolicy(value || '')}
            theme="vs-dark"
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              lineNumbers: 'on',
              roundedSelection: false,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              formatOnPaste: true,
              formatOnType: true,
            }}
          />
        </div>

        {errors.policy && (
          <div className="flex items-center gap-2 mt-2 text-sm text-red-500">
            <AlertCircle className="w-4 h-4" />
            <span>{errors.policy}</span>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex justify-end gap-3 mt-6 pt-6 border-t dark:border-gray-700">
        <button
          type="button"
          onClick={() => navigate('/pam/acl-policies')}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 
                   bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 
                   dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleUpdate}
          disabled={loading}
          className="px-6 py-2 text-sm font-medium text-white bg-blue-600 
                   rounded-lg hover:bg-blue-700 transition-colors 
                   disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Updating...' : 'Update Policy'}
        </button>
      </div>
    </div>
  )
}

export default AclPolicyEdit
