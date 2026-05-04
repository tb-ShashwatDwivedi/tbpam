import React, { useEffect, useState } from 'react'
import { MoreVertical, Plus, User, Key } from 'lucide-react'
import { deleteApiData, getApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import AuthMethodDetails from './AuthMethodDetails'
import toast from 'react-hot-toast'



/* ---------- MAIN COMPONENT ---------- */
const AuthenticationMethods = () => {
  const [methods, setMethods] = useState([])
  const [loading, setLoading] = useState(true)
  const [openMenu, setOpenMenu] = useState(null)
  const [selectedMethod, setSelectedMethod] = useState(null)

  /* ---------- API CALL ---------- */
  useEffect(() => {
    const fetchAuthMethods = async () => {
      try {
        const res = await getApiData(
          PAM_BACKEND_API.AUTHENTICATION_METHODS
        )

        const authObject = res?.data?.data?.auth || {}

        /**
         * Convert object → array
         * Keep FULL method payload
         */
        const parsedMethods = Object.entries(authObject).map(
          ([mountPath, method]) => ({
            mountPath,
            ...method,
          })
        )

        setMethods(parsedMethods)
      } catch (error) {
        console.error('Failed to fetch authentication methods', error)
      } finally {
        setLoading(false)
      }
    }

    fetchAuthMethods()
  }, [])

  const deleteMethod= async(type)=>{
    const res= await deleteApiData(PAM_BACKEND_API.DELETE_AUTHENTICATION_METHODS(type))
    if(
      res.status===204){
        setMethods(methods.filter((method) => method.mountPath !== type))
      toast.success('Authentication method disabled successfully')
   } else {
    toast.error('Failed to delete authentication method')  
   }
   
  }

  /* ---------- DETAILS VIEW ---------- */
  if (selectedMethod) {
    return (
      <AuthMethodDetails
        method={selectedMethod}
        onBack={() => setSelectedMethod(null)}
      />
    )
  }
  /* ---------- LOADING ---------- */
  if (loading) {
    return (
      <div className="p-8 text-gray-500">
        Loading authentication methods...
      </div>
    )
  }

  /* ---------- LIST VIEW ---------- */
  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-700 dark:text-white">
          Authentication Methods
        </h1>
      </div>

      {/* Filters (UI only)
      <div className="flex gap-4 mb-6">
        <input
          placeholder="Filter by auth type"
          className="border rounded-md px-3 py-2 text-sm w-56 dark:bg-transparent"
        />
        <input
          placeholder="Filter by auth name"
          className="border rounded-md px-3 py-2 text-sm w-56 dark:bg-transparent"
        />
      </div> */}

      {/* List */}
      <div className="border rounded-md divide-y">
        {methods.map((method) => {

          return (
            <div
              key={method.accessor}
              className="flex items-center justify-between px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <User className="w-4 h-4 text-slate-600" />
                <div>
                  <p className="font-medium text-gray-700 dark:text-white">
                    {method.mountPath}
                  </p>
                  <p className="text-sm text-slate-500">
                    {method.accessor}
                  </p>
                </div>
              </div>

              {/* Context Menu */}
              <div className="relative">
                <button
                  onClick={() =>
                    setOpenMenu(
                      openMenu === method.accessor
                        ? null
                        : method.accessor
                    )
                  }
                  className="p-2 rounded"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {openMenu === method.accessor && (
                  <div className="absolute right-0 mt-2 w-28 border rounded shadow z-10 bg-white dark:bg-gray-800">
                    <button
                      onClick={() => {
                        setSelectedMethod(method)
                        setOpenMenu(null)
                      }}
                      className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-gray-700"
                    >
                      View
                    </button>
                     <button
                      onClick={() => {
                       deleteMethod(method.mountPath)
                      }}
                      className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-gray-700"
                    >
                      disable
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default AuthenticationMethods
