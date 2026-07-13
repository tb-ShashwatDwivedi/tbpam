import { useState, useEffect } from 'react'
import { Modal, FormInput } from '@tb/cybersio-platform-shared'
import { Plus, Trash2, Info } from 'lucide-react'
import toast from 'react-hot-toast'
import { postApiData, patchApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'

const NAME_PATTERN = /^[a-zA-Z0-9._-]+$/

const createDefaultRows = (initialData = {}) => {
  const entries = Object.entries(initialData)

  if (!entries.length) {
    return [{ key: '', value: '', showValue: false, fixed: true }]
  }

  const [firstEntry, ...restEntries] = entries
  const rows = [
    { key: firstEntry[0], value: firstEntry[1], showValue: false, fixed: true },
  ]
  restEntries.forEach(([k, v]) => {
    rows.push({ key: k, value: v, showValue: false, fixed: false })
  })
  return rows
}

const buildFullPath = (pathPrefix, suffix) => {
  const prefix = (pathPrefix || '').trim()
  const name = (suffix || '').trim().replace(/^\/+/, '')
  if (!name) return prefix
  return `${prefix}${name}`
}

const validateSecretSuffix = (suffix, pathPrefix) => {
  const trimmed = (suffix || '').trim()

  if (!trimmed) {
    return { valid: false, error: 'Enter a folder or secret name.' }
  }

  if (trimmed.startsWith('/')) {
    return { valid: false, error: 'Do not start the name with /.' }
  }

  const isFolder = trimmed.endsWith('/')
  const prefixSegments = (pathPrefix || '').replace(/\/$/, '').split('/').filter(Boolean)
  const inFolder = prefixSegments.length >= 2

  if (isFolder) {
    const folderName = trimmed.slice(0, -1)
    if (!folderName || folderName.includes('/')) {
      return { valid: false, error: 'Enter a single folder name ending with /.' }
    }
    if (!NAME_PATTERN.test(folderName)) {
      return {
        valid: false,
        error: 'Folder name may only contain letters, numbers, dots, hyphens, and underscores.',
      }
    }
    return { valid: true, isFolder: true, fullPath: buildFullPath(pathPrefix, trimmed) }
  }

  // Secret (file)
  if (inFolder) {
    if (trimmed.includes('/')) {
      return {
        valid: false,
        error: 'Enter only the filename — folder path is already included.',
      }
    }
    if (!NAME_PATTERN.test(trimmed)) {
      return {
        valid: false,
        error: 'Filename may only contain letters, numbers, dots, hyphens, and underscores.',
      }
    }
    const fullSegments = [...prefixSegments, trimmed]
    if (fullSegments.length !== 3) {
      return {
        valid: false,
        error: 'Secret format: engine-name/folder-name/filename.',
      }
    }
    return { valid: true, isFolder: false, fullPath: buildFullPath(pathPrefix, trimmed) }
  }

  // At engine root — filename only or folder-name/filename
  if (!trimmed.includes('/')) {
    if (!NAME_PATTERN.test(trimmed)) {
      return {
        valid: false,
        error: 'Filename may only contain letters, numbers, dots, hyphens, and underscores.',
      }
    }
    return { valid: true, isFolder: false, fullPath: buildFullPath(pathPrefix, trimmed) }
  }

  const fileParts = trimmed.split('/')
  if (fileParts.length !== 2) {
    return {
      valid: false,
      error: 'Secret format: folder-name/filename (e.g. my-app/db-credentials).',
    }
  }

  const invalidPart = fileParts.find((part) => !part || !NAME_PATTERN.test(part))
  if (invalidPart !== undefined) {
    return {
      valid: false,
      error: 'Each name may only contain letters, numbers, dots, hyphens, and underscores.',
    }
  }

  return { valid: true, isFolder: false, fullPath: buildFullPath(pathPrefix, trimmed) }
}

const __validateSecretForm = (suffix, pathPrefix, rows) => {
  const pathResult = validateSecretSuffix(suffix, pathPrefix)
  if (!pathResult.valid) {
    toast.error(pathResult.error)
    return { valid: false }
  }

  const hasKey = rows.some((r) => r.key.trim())
  if (!hasKey) {
    toast.error('At least one key is required.')
    return { valid: false }
  }

  const extraRows = rows.filter((r) => !r.fixed)
  const hasEmptyKeyWithValue = extraRows.some((r) => !r.key.trim() && r.value.trim())
  if (hasEmptyKeyWithValue) {
    toast.error('Each added field must have a name (key).')
    return { valid: false }
  }

  const extraKeys = extraRows.filter((r) => r.key.trim()).map((r) => r.key.trim())
  const duplicateKey = extraKeys.some((k, i) => extraKeys.indexOf(k) !== i)
  if (duplicateKey) {
    toast.error('Duplicate key names are not allowed.')
    return { valid: false }
  }

  return { valid: true, ...pathResult }
}

const getPathHelpExamples = (pathPrefix) => {
  const segments = (pathPrefix || '').replace(/\/$/, '').split('/').filter(Boolean)
  const engineName = segments[0] || 'engine-name'
  const folderName = segments[1] || 'folder-name'

  const inFolder = segments.length >= 2

  return {
    engineName,
    folderName,
    inFolder,
    folderExample: inFolder ? `${pathPrefix}sub-folder/` : `${engineName}/my-app/`,
    fileExample: inFolder
      ? `${pathPrefix}db-credentials`
      : `${engineName}/my-app/db-credentials`,
    fileHint: inFolder
      ? 'Enter only the filename — folder path is already set.'
      : 'Format: folder-name/filename (e.g. my-app/db-credentials)',
  }
}

const CreateSecretModal = ({
  isOpen,
  setIsOpen,
  mode = 'create',
  initialPath = '',
  pathPrefix = '',
  initialData = {},
  reload,
}) => {
  const isEdit = mode === 'edit'

  const [pathSuffix, setPathSuffix] = useState('')
  const [pathTouched, setPathTouched] = useState(false)
  const [rows, setRows] = useState(() => createDefaultRows())
  const [loading, setLoading] = useState(false)

  const effectivePrefix = pathPrefix || initialPath

  useEffect(() => {
    if (!isOpen) return
    setPathSuffix('')
    setPathTouched(false)
    setRows(createDefaultRows(initialData))
  }, [isOpen, initialPath, initialData])

  const pathValidation = pathTouched
    ? validateSecretSuffix(pathSuffix, effectivePrefix)
    : { valid: true }
  const pathError = pathTouched && !pathValidation.valid
  const helpExamples = getPathHelpExamples(effectivePrefix)

  const updateRow = (index, field, value) =>
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, [field]: value } : r))
    )
5
  const toggleVisibility = (index) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, showValue: !r.showValue } : r)))

  const addRow = () =>
    setRows((prev) => [...prev, { key: '', value: '', showValue: false, fixed: false }])

  const removeRow = (index) =>
    setRows((prev) => {
      if (prev[index]?.fixed) return prev
      const removable = prev.filter((r) => !r.fixed)
      if (removable.length <= 0) return prev
      return prev.filter((_, i) => i !== index)
    })

  const handleSubmit = async () => {
    setPathTouched(true)

    const formResult = isEdit
      ? { valid: true, fullPath: initialPath, isFolder: initialPath.endsWith('/') }
      : __validateSecretForm(pathSuffix, effectivePrefix, rows)

    if (!formResult.valid) return

    const data = rows
      .filter((r) => r.key.trim())
      .reduce((acc, { key, value }) => {
        acc[key.trim()] = value
        return acc
      }, {})

    const fullPath = isEdit ? initialPath.trim() : formResult.fullPath
    const isFolder = fullPath.endsWith('/')
    const normalizedPath = fullPath.replace(/^\/+|\/+$/g, '')
    const parts = normalizedPath.split('/')
    const secret = parts[0] || ''
    const pathSegment = parts.slice(1).join('/')

    if (!secret || !pathSegment) {
      toast.error('Invalid path. Please check the folder or secret name.')
      return
    }

    const pathSegmentEncoded = isFolder
      ? `${pathSegment.replace(/\//g, '%2F')}/`
      : pathSegment.replace(/\//g, '%2F')

    try {
      setLoading(true)
      const apiUrl = PAM_BACKEND_API.CREATE_SECRET(secret, pathSegmentEncoded)
      if (isEdit) {
        await patchApiData(apiUrl, { data })
      } else {
        await postApiData(apiUrl, { data })
      }
      toast.success(
        isEdit
          ? 'Secret updated successfully'
          : isFolder
            ? 'Folder created successfully'
            : 'Secret created successfully'
      )
      setIsOpen(false)
      reload?.()
    } catch (err) {
      const apiMsg = err?.response?.data?.message

      const errorText =
        typeof apiMsg === 'string'
          ? apiMsg
          : apiMsg?.errors?.join(', ') ||
            apiMsg?.message ||
            (isEdit ? 'Failed to update secret' : 'Failed to create secret')

      toast.error(errorText)
    } finally {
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
      <div className="mb-2">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Path for this secret <span className="text-red-500">*</span>
        </label>
        {isEdit ? (
          <FormInput
            className="w-full"
            type="text"
            disabled
            value={initialPath}
          />
        ) : (
          <div
            className={`flex items-stretch w-full rounded-lg border overflow-hidden ${
              pathError
                ? 'border-red-500'
                : 'border-gray-300 dark:border-slate-600'
            }`}
          >
            <span className="inline-flex items-center px-3 text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-slate-800 border-r border-gray-300 dark:border-slate-600 whitespace-nowrap select-none">
              {effectivePrefix}
            </span>
            <input
              type="text"
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-white outline-none"
              placeholder={helpExamples.inFolder ? 'filename' : 'folder-name/ or folder-name/filename'}
              value={pathSuffix}
              onChange={(e) => {
                setPathSuffix(e.target.value)
                setPathTouched(true)
              }}
              onBlur={() => setPathTouched(true)}
            />
          </div>
        )}
      </div>
      {pathError && (
        <p className="text-xs text-red-500 mb-3">{pathValidation.error}</p>
      )}

      {!isEdit && (
        <div className="flex gap-2 p-3 mb-4 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40">
          <Info size={15} className="text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-blue-800 dark:text-blue-300 space-y-1">
            <p className="font-medium">How to enter the path</p>
            <p>
              The engine path <span className="font-mono">{effectivePrefix}</span> is set automatically.
              Type only the new name below.
            </p>
            <p>
              <span className="font-medium">Folder:</span> name ending with{' '}
              <code className="px-1 rounded bg-blue-100 dark:bg-blue-900/40">/</code>
            </p>
            <p className="text-blue-700 dark:text-blue-400 font-mono">{helpExamples.folderExample}</p>
            <p>
              <span className="font-medium">Secret (file):</span> {helpExamples.fileHint}
            </p>
            <p className="text-blue-700 dark:text-blue-400 font-mono">{helpExamples.fileExample}</p>
          </div>
        </div>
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
          Add field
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
            {!row.fixed && (
              <button
                type="button"
                onClick={() => removeRow(index)}
                className="mb-2 p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              >
                <Trash2 size={15} />
              </button>
            )}
            {row.fixed && <div className="w-9 mb-2" />}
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
            ? isEdit
              ? 'Updating...'
              : 'Saving...'
            : isEdit
              ? 'Update'
              : 'Save'}
        </button>
      </div>
    </Modal>
  )
}

export default CreateSecretModal
