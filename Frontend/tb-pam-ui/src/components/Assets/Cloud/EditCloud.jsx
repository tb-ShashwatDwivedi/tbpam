import React, { useEffect, useState, useContext } from 'react'
import { getApiData } from '../../../utils/api_new'
import { HostPlatformsContext } from '../Assets'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'
import AssetsForm from '../AssetsForm'

const EditCloud = ({ cloudId, setIsEdit, setReload, reload }) => {
    const [cloudDetails, setCloudDetails] = useState(null)
    const [isLoading, setIsLoading] = useState(false)
    const { cloudPlatforms, nodes, processing } = useContext(HostPlatformsContext)

    const getCloudDetails = async () => {
        try {
            setIsLoading(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_CLOUD(cloudId))
            setCloudDetails(response?.data)
        } catch (error) {
            console.log("---------------ERROR WHILE GETTING CLOUD DETAILS----IN---------", error)
        } finally {
            setIsLoading(false)
        }
    }
    
    useEffect(() => {
        getCloudDetails()
    }, [cloudId])
    
    return (
        <AssetsForm
            type="Cloud"
            isOpen={true}
            setIsOpen={setIsEdit}
            platforms={cloudPlatforms}
            nodes={nodes}
            processing={processing || isLoading}
            hostDetails={cloudDetails}
            isLoading={isLoading}
            isEdit={true}
            setIsEdit={setIsEdit}
            setReload={setReload}
        />
    )
}

export default EditCloud