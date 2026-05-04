import { useState, useEffect, useRef } from 'react'
import { Plus, MoreVertical } from 'lucide-react'
import { deleteApiData, getApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import SecretEngineView from './SecretEngineView'
import EnableEngineForm from './EnableEngineForm'
import toast from 'react-hot-toast'

// Main Component with API Integration
const SecretsEngines = () => {
  const [selectedEngine, setSelectedEngine] = useState(null)
  const [engines, setEngines] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [openMenu, setOpenMenu] = useState(null)
  const [showEnableForm, setShowEnableForm] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    fetchEngines()
  }, [])

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenu(null)
      }
    }

    if (openMenu !== null) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [openMenu])

const fetchEngines = async () => {
  try {
    setLoading(true)
    setError(null)

    const response = await getApiData(PAM_BACKEND_API.SECRET_ENGINE)
    const result = response.data

    console.log('API Response:', result)

    if (result?.data && typeof result.data === 'object') {
      const enginesList = Object.entries(result.data)
        .filter(([key]) => key.endsWith('/'))
        .map(([key, engine]) => ({
          path: key,
          accessor: engine.accessor,
          description: engine.description || '-',
          type: engine.type,
          version:
            engine.running_plugin_version ||
            engine.plugin_version ||
            '-',
          local: engine.local,
          seal_wrap: engine.seal_wrap,
          config: engine.config,
        }))

      console.log('Parsed engines:', enginesList)
      setEngines(enginesList)
    } else {
      setEngines([])
    }
  } catch (err) {
    console.error('Error fetching engines:', err)
    setError(err.message || 'Failed to fetch engines')
  } finally {
    setLoading(false)
  }
}

const handleEnableEngine = async (formData) => {
  try {
    console.log('Engine enabled successfully with data:', formData)
    
    // Refresh the engines list after successful API call
    await fetchEngines()
    setShowEnableForm(false)
  } catch (err) {
    console.error('Error in handleEnableEngine:', err)
    throw err
  }
}

const handleDelete = async (engine) => {
  try {
const res=await deleteApiData(`${PAM_BACKEND_API.SECRET_ENGINE}/${engine.path}`)
      
        toast.success('Engine disabled successfully')
      await fetchEngines()
      setOpenMenu(null)
  } catch (err) {
    console.error('Error deleting engine:', err)
    alert('Failed to delete engine. Please try again.')
  }
}



  if (showEnableForm) {
    return (
      <EnableEngineForm 
        onBack={() => setShowEnableForm(false)}
        onSubmit={handleEnableEngine}
      />
    )
  }

  if (selectedEngine) {
    return (
      <SecretEngineView 
        engineData={selectedEngine}
        onBack={() => setSelectedEngine(null)}
      />
    )
  }

  return (
    <div className="p-8 min-h-screen bg-gray-50 dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Secrets Engines
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Configure and manage secrets storage backends
          </p>
        </div>

        <button 
          onClick={() => setShowEnableForm(true)}
          className="flex items-center gap-2 px-5 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
        >
          <Plus className="w-5 h-5" />
          Enable Engine
        </button>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex justify-center items-center py-12">
          <div className="text-gray-600 dark:text-gray-400">Loading...</div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-800 dark:text-red-400">Error loading engines: {error}</p>
          <button 
            onClick={fetchEngines}
            className="mt-2 text-sm text-red-600 hover:text-red-800 underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      {!loading && !error && engines.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-gray-200 dark:border-slate-800 overflow-x-auto">
          <div className="overflow-visible">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-medium text-gray-700 dark:text-white">
                    Engine path
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-gray-700 dark:text-white">
                    Accessor
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-gray-700 dark:text-white">
                    Description
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-gray-700 dark:text-white">
                    Version
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-gray-700 dark:text-white w-24">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {engines.map((engine, index) => (
                  <tr 
                    key={index}
                    className="border-b border-gray-200 dark:border-slate-800 last:border-b-0 hover:bg-gray-50 dark:hover:bg-slate-800"
                  >
                    <td className="px-6 py-4">
                      <button
                        onClick={() => setSelectedEngine(engine)}
                        className="text-blue-600 hover:text-blue-800 font-medium"
                      >
                        {engine.path}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-gray-700 dark:text-white">
                      {engine.accessor}
                    </td>
                    <td className="px-6 py-4 text-gray-700 dark:text-white">
                      {engine.description || '-'}
                    </td>
                    <td className="px-6 py-4 text-gray-700 dark:text-white">
                      {engine.version}
                    </td>
                    <td className="px-6 py-4">
                      <div className="relative" ref={openMenu === index ? menuRef : null}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenMenu(openMenu === index ? null : index)
                          }}
                          className="text-gray-500 dark:text-gray-400 hover:text-gray-700 p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800"
                        >
                          <MoreVertical className="w-5 h-5" />
                        </button>

                        {openMenu === index && (
                          <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-lg z-50">
                            <button
                              onClick={() => {
                                setSelectedEngine(engine)
                                setOpenMenu(null)
                              }}
                              className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-slate-800 rounded-t-lg"
                            >
                              View
                            </button>

                            <button
                              onClick={() => handleDelete(engine)}
                              className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-gray-100 dark:hover:bg-slate-800 border-t border-gray-100 dark:border-slate-800 rounded-b-lg"
                            >
                              Disable
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {/* Pagination */}
          <div className="px-6 py-4 border-t border-gray-200 dark:border-slate-800 flex items-center justify-between">
            <div className="text-sm text-gray-600">
              1-{engines.length} of {engines.length}
            </div>
            <div className="flex gap-2">
              <button className="px-3 py-1 border border-gray-300 dark:border-slate-800 rounded text-gray-400 dark:text-gray-400 cursor-not-allowed">
                &lt;
              </button>
              <button className="px-3 py-1 bg-blue-600 text-white dark:text-white rounded">
                1
              </button>
              <button className="px-3 py-1 border border-gray-300 dark:border-slate-800 rounded text-gray-400 dark:text-gray-400 cursor-not-allowed">
                &gt;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && engines.length === 0 && (
        <div className="flex flex-col items-center justify-center mt-24 text-center">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
            No secrets engines configured
          </h2>
          <p className="text-gray-600 dark:text-gray-400 max-w-md mb-6">
            Enable your first secrets engine to start managing secrets
          </p>
          <button 
            onClick={() => setShowEnableForm(true)}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white dark:text-white rounded-lg font-medium hover:bg-blue-700"
          >
            <Plus className="w-5 h-5" />
            Enable Engine
          </button>
        </div>
      )}
    </div>
  )
}

export default SecretsEngines 