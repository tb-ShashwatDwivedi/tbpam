import React, { useEffect, useState } from 'react'
import CreateGroup from './CreateGroup';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { getApiData } from '../../utils/api_new';

const EditGroup = ({isOpen, setIsOpen, group_id, editGroup, setEditGroup, setReload, reload}) => {
    const [groupDetails, setGroupDetails] = useState(null)
    const [isLoading, setIsLoading] = useState(false)
    const getGroupDetails = async () => {
        try {
            setIsLoading(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_GROUP(group_id))
            console.log(response?.data)
            setGroupDetails(response?.data)
        } catch (error) {
            console.log("---------------ERROR WHILE GETTING GROUP DETAILS----IN---------", error)
        }
        finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        getGroupDetails()
    }, [group_id])

  return (
    <>
        <CreateGroup
            setEditGroup={setEditGroup}
            isOpen={isOpen}
            setIsOpen={setIsOpen}
            editGroup={editGroup}
            groupDetails={groupDetails}
            isLoading={isLoading}
            onSuccess={() => setReload(!reload)}
        />
    </>
  )
}

export default EditGroup