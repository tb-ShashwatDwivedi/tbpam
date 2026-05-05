import { useState, useEffect } from 'react'
import { Modal, FormInput } from '@tb/cybersio-platform-shared'
import { Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { postApiData, patchApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'

const __validateSecretForm = (path, rows) => {
  if (!path.trim()) {
    toast.error("Path can't be blank.")
    return false
  }
  const hasKey = rows.some((r) => r.key.trim())
  if (!hasKey) {
    toast.error("At least one key is required.")
    return false
  }
  return true
}

const CreateSecretModal = ({
  isOpen,
  setIsOpen,
  mode = 'create',
  initialPath = '',
  initialData = {},
  reload,
}) => {
  const isEdit = mode === 'edit'

  const [path, setPath] = useState(initialPath)
  const [pathTouched, setPathTouched] = useState(false)
  const [rows, setRows] = useState([{ key: '', value: '', showValue: false }])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setPath(initialPath)
    setPathTouched(false)
    const entries = Object.entries(initialData)
    setRows(
      entries.length
        ? entries.map(([k, v]) => ({ key: k, value: v, showValue: false }))
        : [{ key: '', value: '', showValue: false }]
    )
  }, [isOpen, initialPath, initialData])

  const pathError = pathTouched && !path.trim()

  const updateRow = (index, field, value) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)))

  const toggleVisibility = (index) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, showValue: !r.showValue } : r)))

  const addRow = () =>
    setRows((prev) => [...prev, { key: '', value: '', showValue: false }])

  const removeRow = (index) =>
    setRows((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)))

  const handleSubmit = async () => {
    setPathTouched(true)
    if (!__validateSecretForm(path, rows)) return

    const data = rows
      .filter((r) => r.key.trim())
      .reduce((acc, { key, value }) => {
        acc[key.trim()] = value
        return acc
      }, {})

    const normalizedPath = path.trim().replace(/^\/|\/$/g, '')
    const parts = normalizedPath.split('/')
    const secret = parts[0] || ''
    const pathSegment = parts.slice(1).join('/')

    if (!secret || !pathSegment) {
      toast.error('Path must be in the form: secret/path (e.g. secret/my-engine/my-key)')
      return
    }

    // Encode / as %2F so path segments (e.g. pawan/pawanfile) are sent as one segment
    const pathSegmentEncoded = pathSegment.replace(/\//g, '%2F')

    try {
      setLoading(true)
      const apiUrl = PAM_BACKEND_API.CREATE_SECRET(secret, pathSegmentEncoded)
      if (isEdit) {
        await patchApiData(apiUrl, { data })
      } else {
        await postApiData(apiUrl, { data })
      }
      toast.success(isEdit ? 'Secret updated successfully' : 'Secret created successfully')
      setIsOpen(false)
      reload?.()
    } catch (err) {
      const apiMsg = err?.response?.data?.message

      const errorText =
        typeof apiMsg === "string"
          ? apiMsg
          : apiMsg?.errors?.join(", ") ||
          apiMsg?.message ||
          (isEdit ? "Failed to update secret" : "Failed to create secret")

      toast.error(errorText)
    }
    finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Edit Secret' : 'Create Secret'}
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
    >
      {/* Path */}
      <FormInput
        className="w-full mb-4"
        label="Path for this secret"
        placeholder="e.g. my-app/db-credentials"
        type="text"
        disabled={isEdit}
        value={path}
        required
        error={pathError}
        onChange={(e) => {
          setPath(e.target.value)
          setPathTouched(true)
        }}
        onBlur={() => setPathTouched(true)}
      />
      {pathError && (
        <p className="text-xs text-red-500 -mt-3 mb-4">Path can't be blank.</p>
      )}

      {/* Secret data heading + Add row */}
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Secret data</p>
        <button
          type="button"
          onClick={addRow}
          className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
        >
          <Plus size={13} />
          Add row
        </button>
      </div>

      {/* Key / Value rows */}
      <div className="space-y-2 mb-6">
        {rows.map((row, index) => (
          <div key={index} className="flex gap-2 items-end">
            <div className="w-2/5">
              <FormInput
                label={index === 0 ? 'Key' : ''}
                placeholder="key"
                type="text"
                value={row.key}
                onChange={(e) => updateRow(index, 'key', e.target.value)}
              />
            </div>
            <div className="flex-1">
              <FormInput
                label={index === 0 ? 'Value' : ''}
                placeholder="value"
                type={row.showValue ? 'text' : 'password'}
                value={row.value}
                showPasswordToggle
                showPassword={row.showValue}
                onTogglePassword={() => toggleVisibility(index)}
                onChange={(e) => updateRow(index, 'value', e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={() => removeRow(index)}
              disabled={rows.length === 1}
              className="mb-2 p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>

      {/* Footer actions */}
      <div className="flex justify-end gap-2">
        <button
          onClick={() => setIsOpen(false)}
          className="btn btn-secondary"
          disabled={loading}
        >
      Cancel
        </button>
        <button
          onClick={handleSubmit}
          className="btn btn-primary"
          disabled={loading}
        >
          {loading
            ? isEdit ? 'Updating...' : 'Saving...'
            : isEdit ? 'Update' : 'Save'}
        </button>
      </div>
    </Modal>
  )
}

export default CreateSecretModal