import React, { useEffect, useState } from 'react'
import CreateGroup from './CreateGroup';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { getApiData } from '../../utils/api_new';

const EditGroup = ({isOpen, setIsOpen, group_id, editGroup, setEditGroup, setReload, reload, onClose}) => {
    const [groupDetails, setGroupDetails] = useState(null)
    const [isLoading, setIsLoading] = useState(false)
    const getGroupDetails = async () => {
        if (!group_id) return
        try {
            setIsLoading(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_GROUP(group_id))
            setGroupDetails(response?.data)
        } catch (error) {
            console.error("Error while getting group details:", error)
        }
        finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        if (!isOpen || !group_id) return
        setGroupDetails(null)
        getGroupDetails()
    }, [group_id, isOpen])

  return (
    <>
        <CreateGroup
            setEditGroup={setEditGroup}
            isOpen={isOpen}
            setIsOpen={setIsOpen}
            editGroup={editGroup}
            groupDetails={groupDetails}
            isLoading={isLoading}
            onClose={onClose}
            onSuccess={() => setReload(!reload)}
        />
    </>
  )
}

export default EditGroup