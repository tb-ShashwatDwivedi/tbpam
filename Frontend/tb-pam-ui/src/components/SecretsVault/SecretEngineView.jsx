import { useEffect, useState, useRef } from 'react'
import { ArrowLeft, MoreVertical, File, Folder, Eye, EyeOff, Copy } from 'lucide-react'
import { Loader } from '@tb/cybersio-platform-shared'
import toast from 'react-hot-toast'
import { getApiData, deleteApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import CreateSecretModal from './CreateSecretModal'

const SecretEngineView = ({ engineData, onBack }) => {
  const [activeTab, setActiveTab] = useState('secrets')
  const basePath = (engineData?.path || '').replace(/\/$/, '')

  const [rootKeys, setRootKeys] = useState([])
  const [folderKeys, setFolderKeys] = useState([])
  const [selectedFolder, setSelectedFolder] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [openMenuIndex, setOpenMenuIndex] = useState(null)
  const [selectedSecretKey, setSelectedSecretKey] = useState(null)
  const [secretMeta, setSecretMeta] = useState(null)
  const [secretData, setSecretData] = useState(null) // key-value from combined response keys.data.data
  const [secretVisibleKeys, setSecretVisibleKeys] = useState({}) // { keyName: true } for eye toggle
  const [secretMetaTab, setSecretMetaTab] = useState('overview')
  const [secretMetaLoading, setSecretMetaLoading] = useState(false)
  const [secretMetaError, setSecretMetaError] = useState('')
  const menuRef = useRef(null)

  const [secretModal, setSecretModal] = useState({
    open: false,
    mode: 'create',
    initialPath: '',
    pathPrefix: '',
    initialData: {},
  })

  const isNested = !!selectedFolder

  // ── loaders ───────────────────────────────────────────────────────────────

  const loadRootKeys = async () => {
    if (!basePath) return
    try {
      setLoading(true)
      setError('')
      const response = await getApiData(PAM_BACKEND_API.VAULT_SECRETS(basePath))
      const keys = response?.data?.data?.keys || []
      setRootKeys(keys)
      setFolderKeys([])
      setSelectedFolder(null)
      setSelectedSecretKey(null)
      setSecretMeta(null)
      setSecretData(null)
      setSecretVisibleKeys({})
    } catch (err) {
      if (err?.response?.status === 404) {
        setRootKeys([])
        setFolderKeys([])
        setSelectedFolder(null)
        setError('')
      } else {
        const rawMessage = err?.response?.data?.message
        setError(
          typeof rawMessage === 'string' && rawMessage.trim()
            ? rawMessage
            : 'Failed to load secrets. Please try again later.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  // List folder contents (keys only). Use for paths that end with /.
  const loadFolderKeys = async (folderKey) => {
    if (!basePath || !folderKey) return
    try {
      setLoading(true)
      setError('')
      const cleanKey = folderKey.endsWith('/') ? folderKey.slice(0, -1) : folderKey
      const response = await getApiData(
        PAM_BACKEND_API.VAULT_SECRETS(`${basePath}/${cleanKey}`)
      )
      const keys = response?.data?.data?.keys || []
      setFolderKeys(keys)
      setSelectedFolder(folderKey)
      setSelectedSecretKey(null)
      setSecretMeta(null)
      setSecretData(null)
      setSecretVisibleKeys({})
    } catch (err) {
      if (err?.response?.status === 404) {
        setFolderKeys([])
        setSelectedSecretKey(null)
        setSecretMeta(null)
        setSecretData(null)
        setError('')
      } else {
        const rawMessage = err?.response?.data?.message
        setError(
          typeof rawMessage === 'string' && rawMessage.trim()
            ? rawMessage
            : 'Failed to load nested secrets. Please try again later.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  // Load a single secret (file) via combined API: metadata + secret key-value data.
  const loadSecretDetail = async (secretKey) => {
    const pathSegment = isNested
      ? `${selectedFolder.replace(/\/$/, '')}/${secretKey}`
      : secretKey
    if (!basePath || !pathSegment) return
    try {
      setSecretMetaLoading(true)
      setSecretMetaError('')
      setSelectedSecretKey(secretKey)
      const response = await getApiData(
        PAM_BACKEND_API.VAULT_SECRETS(`combined/${basePath}/${pathSegment}`)
      )
      // getApiData returns backend body { status, success, data }; payload is response.data
      const payload = response?.data || {}
      const data = payload?.data ?? payload
      const meta = data.metadata?.data ?? data.metadata ?? {}
      // Secret key-value data from keys.data.data (e.g. { "pawan": "pawan" })
      const keysData = data.keys?.data
      const keyValuesRaw = keysData?.data
      const keyValues =
        keyValuesRaw && typeof keyValuesRaw === 'object' && !Array.isArray(keyValuesRaw)
          ? keyValuesRaw
          : {}
      setSecretMeta(meta)
      setSecretData(keyValues)
      // First key visible by default, second and rest (e.g. password) hidden with eye toggle
      const dataKeys = Object.keys(keyValues)
      const initialVis = {}
      dataKeys.forEach((key, i) => { initialVis[key] = i === 0 })
      setSecretVisibleKeys(initialVis)
      setSecretMetaTab('overview')
    } catch (err) {
      console.error('Error loading secret detail:', err)
      setSecretMeta(null)
      setSecretData(null)
      setSecretMetaError(
        err?.response?.data?.message || 'Failed to load secret. Please try again later.'
      )
    } finally {
      setSecretMetaLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'secrets') {
      loadRootKeys()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, basePath])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuIndex(null)
      }
    }

    if (openMenuIndex !== null) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [openMenuIndex])

  const keysToRender = isNested ? folderKeys : rootKeys
  const currentPathLabel = isNested ? `${selectedFolder}` : `${basePath || ''}/`

  const toggleSecretValueVisibility = (keyName) => {
    setSecretVisibleKeys((prev) => ({ ...prev, [keyName]: !prev[keyName] }))
  }

  const copySecretValue = (value) => {
    if (value == null) return
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
    navigator.clipboard.writeText(text).then(
      () => toast.success('Copied to clipboard'),
      () => toast.error('Failed to copy')
    )
  }

  const goBackToList = () => {
    setSelectedSecretKey(null)
    setSecretMeta(null)
    setSecretData(null)
    setSecretVisibleKeys({})
    setSecretMetaTab('overview')
  }

  const secretDetailPath = selectedSecretKey
    ? (isNested
      ? `${basePath}/${selectedFolder.replace(/\/$/, '')}/${selectedSecretKey}`
      : `${basePath}/${selectedSecretKey}`)
    : ''

  // ── modal helpers ─────────────────────────────────────────────────────────

  const getCreatePathPrefix = () => {
    if (isNested) {
      const folder = selectedFolder.replace(/\/$/, '')
      return `${basePath}/${folder}/`
    }
    return `${basePath}/`
  }

  const openCreateModal = () => {
    const pathPrefix = getCreatePathPrefix()
    setSecretModal({
      open: true,
      mode: 'create',
      initialPath: pathPrefix,
      pathPrefix,
      initialData: {},
    })
  }

  const openEditModal = (secretKey) => {
    setSecretModal({
      open: true,
      mode: 'edit',
      initialPath: isNested
        ? `${basePath}/${selectedFolder.replace(/\/$/, '')}/${secretKey}`
        : `${basePath}/${secretKey}`,
      initialData: {},
    })
  }

  const handleSecretReload = () => {
    if (isNested) {
      loadFolderKeys(selectedFolder)
    } else {
      loadRootKeys()
    }
  }

  // ── delete ────────────────────────────────────────────────────────────────

  const handlePermanentDelete = async (key, isFolder) => {
    if (!basePath) return

    try {
      const encodedPath = isNested
        ? selectedFolder.replace(/\//g, '%2F')
        : ''

      let encodedSecretPath
      if (isFolder) {
        const folderName = key.endsWith('/') ? key.slice(0, -1) : key
        encodedSecretPath = `${folderName.replace(/\//g, '%2F')}/`
      } else {
        encodedSecretPath = key.replace(/\//g, '%2F')
      }

      await deleteApiData(
        PAM_BACKEND_API.VAULT_SECRET_DELETE(basePath, encodedPath, encodedSecretPath)
      )
      toast.success(isFolder ? 'Folder deleted permanently' : 'Secret deleted permanently')
      setOpenMenuIndex(null)

      if (isNested) {
        await loadFolderKeys(selectedFolder)
      } else {
        await loadRootKeys()
      }

      if (selectedSecretKey === key) {
        setSelectedSecretKey(null)
        setSecretMeta(null)
        setSecretData(null)
      }
    } catch (err) {
      console.error('Error deleting item:', err)
      const rawMessage = err?.response?.data?.message
      toast.error(
        typeof rawMessage === 'string' && rawMessage.trim()
          ? rawMessage
          : `Failed to delete ${isFolder ? 'folder' : 'secret'}. Please try again later.`
      )
    }
  }

  // ── render ────────────────────────────────────────────────────────────────

  // Dedicated secret detail page (file selected): show only this view, no list below.
  if (activeTab === 'secrets' && selectedSecretKey) {
    return (
      <div>
        <div className="flex items-center gap-2 mb-4">
          <button
            onClick={goBackToList}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800"
            title="Back to list"
          >
            <ArrowLeft size={18} />
          </button>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white truncate">
            {secretDetailPath}
          </h2>
        </div>

        <div className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex gap-4 border-b border-gray-200 dark:border-slate-700 px-4 pt-4">
            {['overview', 'metadata', 'versions'].map((tab) => (
              <button
                key={tab}
                className={`pb-2 text-xs font-medium border-b-2 transition-colors ${secretMetaTab === tab
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
                onClick={() => setSecretMetaTab(tab)}
              >
                {tab === 'versions' ? 'Version History' : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          <div className="p-4">
            {secretMetaLoading ? (
              <div className="flex justify-center py-8"><Loader /></div>
            ) : secretMetaError ? (
              <div className="py-4 text-sm text-red-500">{secretMetaError}</div>
            ) : (secretMeta || secretData) ? (
              <>
                {secretMetaTab === 'overview' && (
                  <div className="space-y-4">
                    <DetailRow
                      label="Current version"
                      sublabel="The current version of this secret."
                      value={secretMeta?.current_version ?? '-'}
                    />
                    <DetailRow
                      label="Secret age"
                      sublabel="Current secret version age."
                      value={
                        secretMeta?.updated_time
                          ? `${Math.max(0, Math.floor((Date.now() - new Date(secretMeta.updated_time).getTime()) / (1000 * 60 * 60 * 24)))} day(s) — Last updated ${new Date(secretMeta.updated_time).toLocaleString()}`
                          : '-'
                      }
                    />
                    <div className="mt-4">
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Secret data</p>
                      {secretData && Object.keys(secretData).length > 0 ? (
                        <div className="rounded-lg border border-gray-200 dark:border-slate-700 overflow-hidden">
                          {Object.entries(secretData).map(([k, v], idx) => {
                            const isVisible = secretVisibleKeys[k] ?? (idx === 0)
                            const displayValue = v != null ? String(v) : ''
                            return (
                              <div
                                key={k}
                                className="flex items-center justify-between gap-2 px-3 py-2 border-b border-gray-100 dark:border-slate-700 last:border-b-0"
                              >
                                <span className="text-sm text-gray-600 dark:text-gray-400 font-mono shrink-0">{k}</span>

                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 dark:text-gray-400 py-2">No key-value data for this secret.</p>
                      )}
                    </div>
                  </div>
                )}

                {secretMetaTab === 'metadata' && secretMeta && (
                  <div className="space-y-3">
                    <DetailRow label="Created time" value={secretMeta.created_time ? new Date(secretMeta.created_time).toLocaleString() : '—'} />
                    <DetailRow label="Updated time" value={secretMeta.updated_time ? new Date(secretMeta.updated_time).toLocaleString() : '—'} />
                    <DetailRow label="CAS required" value={secretMeta.cas_required ? 'Yes' : 'No'} />
                    <DetailRow label="Max versions" value={secretMeta.max_versions ?? '-'} />
                    <DetailRow label="Delete version after" value={secretMeta.delete_version_after ?? '—'} />
                    {secretMeta.last_updated_by && (
                      <DetailRow
                        label="Last updated by"
                        value={
                          [secretMeta.last_updated_by.actor, secretMeta.last_updated_by.operation].filter(Boolean).join(' · ') || '—'
                        }
                      />
                    )}
                  </div>
                )}

                {secretMetaTab === 'versions' && (
                  <div>
                    {secretMeta?.versions && Object.keys(secretMeta.versions).length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border border-gray-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <thead className="bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-gray-400">
                            <tr>
                              <th className="px-4 py-2 text-left font-medium">Version</th>
                              <th className="px-4 py-2 text-left font-medium">Created time</th>
                              <th className="px-4 py-2 text-left font-medium">Created by</th>
                              <th className="px-4 py-2 text-left font-medium">Destroyed</th>
                              <th className="px-4 py-2 text-left font-medium">Deletion time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                            {Object.entries(secretMeta.versions).map(([version, info]) => (
                              <tr key={version} className="text-gray-700 dark:text-gray-300">
                                <td className="px-4 py-2">{version}</td>
                                <td className="px-4 py-2">{info.created_time ? new Date(info.created_time).toLocaleString() : '—'}</td>
                                <td className="px-4 py-2">
                                  {info.created_by
                                    ? [info.created_by.actor, info.created_by.operation].filter(Boolean).join(' · ') || '—'
                                    : '—'}
                                </td>
                                <td className="px-4 py-2">{info.destroyed ? 'Yes' : 'No'}</td>
                                <td className="px-4 py-2">{info.deletion_time || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-400 dark:text-gray-500">No version information available.</p>
                    )}
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>

        <CreateSecretModal
          isOpen={secretModal.open}
          setIsOpen={(val) => setSecretModal((prev) => ({ ...prev, open: val }))}
          mode={secretModal.mode}
          initialData={secretModal.initialData}
          initialPath={secretModal.initialPath}
          pathPrefix={secretModal.pathPrefix}
          reload={handleSecretReload}
        />
      </div>
    )
  }

  // List view: header, tabs, table only (no detail below).
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <button onClick={onBack} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800">
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
          {engineData.path.replace('/', '')}
        </h2>
      </div>

      <div className="flex gap-4 border-b border-gray-200 dark:border-slate-700 mb-4">
        {['secrets', 'configuration'].map((tab) => (
          <button
            key={tab}
            className={`pb-2 text-sm font-medium border-b-2 capitalize transition-colors ${activeTab === tab
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            onClick={() => setActiveTab(tab)}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {activeTab === 'configuration' && engineData && (
        <div className="bg-white dark:bg-gray-900 border rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <tbody className="divide-y">
              <ConfigRow label="Type" value={engineData.type} />
              <ConfigRow label="Path" value={engineData.path} />
              <ConfigRow label="Description" value={engineData.description || '—'} />
              <ConfigRow label="Accessor" value={engineData.accessor} />
              <ConfigRow label="Local" value={<StatusBadge active={engineData.local} />} />
              <ConfigRow label="Seal Wrap" value={<StatusBadge active={engineData.seal_wrap} />} />
              <ConfigRow label="Default Lease TTL" value={engineData?.config?.default_lease_ttl ?? '—'} />
              <ConfigRow label="Max Lease TTL" value={engineData?.config?.max_lease_ttl ?? '—'} />
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'secrets' && (
        <div>
          {!isNested && (
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm text-gray-500 dark:text-gray-400">{currentPathLabel}</div>
              <button onClick={openCreateModal} className="btn btn-primary text-sm">
                Create secret
              </button>
            </div>
          )}
          {isNested && (
            <div className="flex items-center gap-1 text-sm mb-3 text-gray-500 dark:text-gray-400">
              <button
                className="hover:underline text-blue-600 dark:text-blue-400"
                onClick={() => {
                  setSelectedFolder(null)
                  setFolderKeys([])
                  setSelectedSecretKey(null)
                  setSecretMeta(null)
                  setSecretData(null)
                  setSecretVisibleKeys({})
                  setOpenMenuIndex(null)
                }}
              >
                {basePath || '/'}
              </button>
              <span>/</span>
              <span className="text-gray-700 dark:text-gray-300">{selectedFolder}</span>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-12">
              <Loader />
            </div>
          ) : error ? (
            <div className="py-8 text-center text-sm text-red-500">{error}</div>
          ) : keysToRender.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">
              No secrets found.
            </div>
          ) : (
            <div className="rounded-lg border border-gray-200 dark:border-slate-700 overflow-visible">
              {keysToRender.map((key, index) => {
                const isFolderKey = key.endsWith('/')
                const handleRowClick = () =>
                  isFolderKey ? loadFolderKeys(key) : loadSecretDetail(key)

                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/50 ${index !== 0 ? 'border-t border-gray-100 dark:border-slate-700' : ''}`}
                    onClick={handleRowClick}
                  >
                    <div className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200 min-w-0">
                      {isFolderKey ? (
                        <Folder size={15} className="text-gray-400 flex-shrink-0" />
                      ) : (
                        <File size={15} className="text-gray-400 flex-shrink-0" />
                      )}
                      <span className="truncate">{key}</span>
                    </div>

                    <div
                      className="relative flex-shrink-0 ml-2"
                      ref={openMenuIndex === index ? menuRef : null}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() =>
                          setOpenMenuIndex(openMenuIndex === index ? null : index)
                        }
                        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400"
                      >
                        <MoreVertical size={16} />
                      </button>

                      {openMenuIndex === index && (
                        <div
                          className={`absolute right-0 z-30 min-w-[160px] rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1 ${index >= keysToRender.length - 2
                              ? 'bottom-full mb-1'
                              : 'top-8'
                            }`}
                        >
                          <button
                            className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                            onClick={() => {
                              setOpenMenuIndex(null)
                              handleRowClick()
                            }}
                          >
                            Overview
                          </button>
                          {isNested && !isFolderKey && (
                            <>
                              <button
                                className="w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                                onClick={async () => {
                                  setOpenMenuIndex(null)
                                  await handlePermanentDelete(key)
                                }}
                              >
                                Permanent delete
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}

              <div className="flex items-center justify-end gap-2 px-4 py-2 border-t border-gray-100 dark:border-slate-700 text-xs text-gray-500 dark:text-gray-400">
                <span>1–{keysToRender.length} of {keysToRender.length}</span>
                <button className="px-1.5 py-0.5 rounded border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-40" disabled>&lt;</button>
                <button className="px-1.5 py-0.5 rounded border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-40" disabled>&gt;</button>
              </div>
            </div>
          )}
        </div>
      )}

      <CreateSecretModal
        isOpen={secretModal.open}
        setIsOpen={(val) => setSecretModal((prev) => ({ ...prev, open: val }))}
        mode={secretModal.mode}
        initialData={secretModal.initialData}
        initialPath={secretModal.initialPath}
        pathPrefix={secretModal.pathPrefix}
        reload={handleSecretReload}
      />
    </div>
  )
}

const DetailRow = ({ label, sublabel, value }) => (
  <div className="flex justify-between items-start gap-4 text-sm">
    <div>
      <p className="font-medium text-gray-700 dark:text-gray-300">{label}</p>
      {sublabel && <p className="text-xs text-gray-400 dark:text-gray-500">{sublabel}</p>}
    </div>
    <p className="text-gray-900 dark:text-white text-right">{value}</p>
  </div>
)

const ConfigRow = ({ label, value }) => (
  <tr className="hover:bg-gray-50 dark:hover:bg-gray-800">
    <td className="px-4 py-3 text-gray-500 w-1/3">
      {label}
    </td>
    <td className="px-4 py-3 font-medium break-all">
      {value}
    </td>
  </tr>
);


const StatusBadge = ({ active }) => (
  <span
    className={`px-3 py-1 text-xs rounded-full font-medium
      ${active
        ? "bg-green-100 text-green-700"
        : "bg-gray-200 text-gray-500"
      }`}
  >
    {active ? "Enabled" : "Disabled"}
  </span>
);

export default SecretEngineView