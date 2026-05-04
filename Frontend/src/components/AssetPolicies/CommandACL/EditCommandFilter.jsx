import React, { useState,useEffect } from 'react'
import { getApiData } from '../../../utils/api_new.js'
import CreateCommandFilter from './CreateCommandFilter.jsx'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api.js'

const EditCommandFilter = ({editId, setIsEdit, setReload}) => {
    
    const [commandACL, setCommandACL] = useState(null)
    const [isOpen, setIsOpen] = useState(true)
    const [processing, setProcessing] = useState(false)

    const getCommandACL = async (editId) => {
        try {
            setProcessing(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_COMMAND_ACL(editId))
            setCommandACL(response?.data)
            
        } catch (error) {
            console.log("---------------ERROR WHILE FETCHING COMMAND ACL---------------", error)
        } finally {
            setProcessing(false)
        }
    }

    useEffect(() => {
        getCommandACL(editId)
    }, [editId])
    

  return (
    <div>
        <CreateCommandFilter
            isOpen={isOpen}
            isEdit={true}
            setIsOpen={setIsOpen}
            commandACLData={commandACL}
            processing={processing}
            setIsEdit={setIsEdit}
            setReload={setReload}
        />
    </div>
  )
}

export default EditCommandFilter