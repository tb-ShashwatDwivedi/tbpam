import React, { useEffect, useState } from 'react'
import {
  Plus,
  FileText,
  MoreVertical,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { getApiData, deleteApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import CreateAclPolicy from './CreateAclPolicies'

const PAGE_SIZE = 4

const AclPolicies = () => {
  const navigate = useNavigate()
  const [policies, setPolicies] = useState([])
  const [openMenu, setOpenMenu] = useState(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [showCreateModal, setShowCreateModal] = useState(false)

  /* ---------- API ---------- */
  const fetchPolicies = async () => {
    const res = await getApiData(PAM_BACKEND_API.ACL_POLICIES)
    const keys = res?.data?.data?.keys || []
    setPolicies(keys)
  }

  useEffect(() => {
    fetchPolicies()
  }, [])

  /* ---------- DELETE ---------- */
  const deletePolicy = async (name) => {
    await deleteApiData(PAM_BACKEND_API.DELETE_ACL_POLICIES(name))
    toast.success('Policy deleted')
    setOpenMenu(null)
    fetchPolicies()
  }

  /* ---------- PAGINATION ---------- */
  const totalPages = Math.ceil(policies.length / PAGE_SIZE)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const currentPolicies = policies.slice(
    startIndex,
    startIndex + PAGE_SIZE
  )

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex justify-between mb-6">
        <h1 className="text-2xl font-bold">ACL Policies</h1>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded"
        >
          Create Policy <Plus size={16} />
        </button>
      </div>

      {/* List */}
      <div className="border rounded divide-y">
        {currentPolicies.length === 0 ? (
          <div className="px-4 py-8 text-center text-gray-500">
            No policies found
          </div>
        ) : (
          currentPolicies.map((name) => (
            <div
              key={name}
              className="flex justify-between items-center px-4 py-3 "
            >
              {/* Policy Name */}
              <div className="flex gap-2 items-center">
                <FileText size={16} />
                <span className="font-medium">{name}</span>
              </div>

              {/* Actions */}
              <div className="relative">
                <button
                  onClick={() =>
                    setOpenMenu(openMenu === name ? null : name)
                  }
                  className="p-2 rounded"
                >
                  <MoreVertical size={16} />
                </button>

                {openMenu === name && (
                  <>
                    {/* Backdrop */}
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setOpenMenu(null)}
                    />

                    {/* Dropdown */}
                    <div className="absolute right-0 mt-2 w-32 bg-slate-100 dark:bg-slate-900 border rounded shadow-lg z-20">
                      <button
                        onClick={() => {
                          navigate(`/pam/view/acl-policies/${name}`)
                          setOpenMenu(null)
                        }}
                        className="w-full text-left px-4 py-2 text-sm"
                      >
                        View
                      </button>

                      {name !== 'root' && name !== 'default' && (
                        <button
                          onClick={() => deletePolicy(name)}
                          className="w-full text-left px-4 py-2 text-sm text-red-600 "
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {policies.length > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-4 mt-6 text-sm text-gray-600">
          <span>
            {startIndex + 1}–
            {Math.min(startIndex + PAGE_SIZE, policies.length)} of{' '}
            {policies.length}
          </span>

          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="p-1 disabled:opacity-40 hover:bg-gray-100 rounded"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="text-blue-600 font-medium">
            {currentPage}
          </span>

          <button
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            className="p-1 disabled:opacity-40 hover:bg-gray-100 rounded"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create Policy Modal */}
      <CreateAclPolicy
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={() => {
          fetchPolicies()
          setShowCreateModal(false)
        }}
      />
    </div>
  )
}

export default AclPolicies
