import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Editor from '@monaco-editor/react'
import { getApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'

const AclPolicyView = () => {
  const { policyName } = useParams()
  const navigate = useNavigate()
  const [policy, setPolicy] = useState('')

  useEffect(() => {
    getApiData(PAM_BACKEND_API.VIEW_POLICY(policyName))
      .then((res) => setPolicy(res.data.data.policy))
  }, [policyName])

  return (
    <div className="p-8">
      <div className="flex justify-between mb-4">
        <h1 className="text-2xl font-bold">{policyName}</h1>
        <button
          onClick={() => navigate(`/pam/acl-policies/${policyName}/edit`)}
          className="px-4 py-2 bg-blue-600 text-white rounded"
        >
          Edit
        </button>
      </div>

      <Editor
        height="400px"
        language="json"
        theme="vs-dark"
        value={policy}
        options={{ readOnly: true }}
      />
    </div>
  )
}

export default AclPolicyView
