import React, { useEffect } from 'react'
import { getApiData } from '../../../utils/api_new'
import { useContext, useState } from 'react'
import AssetsForm from '../AssetsForm'
import { HostPlatformsContext } from '../Assets'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'

const EditWeb = ({ webId, setIsEdit, setReload, reload }) => {
    const [webDetails, setWebDetails] = useState(null)
    const [isLoading, setIsLoading] = useState(false)
    const [open, setOpen] = useState(true)
    const { webPlatforms, nodes, processing } = useContext(HostPlatformsContext)

    const getWebDetails = async () => {
        try {
            setIsLoading(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_WEB(webId))
            setWebDetails(response?.data)
        } catch (error) {
            console.log("----------------ERROR WHILE GETTING WEB DETAILS----IN---------", error)
        }
        finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        getWebDetails()
    }, [webId])

    return (
        <AssetsForm 
            type="web" 
            platforms={webPlatforms} 
            nodes={nodes} 
            processing={processing} 
            isEdit={true} 
            isOpen={open} 
            setIsOpen={setOpen} 
            hostDetails={webDetails} 
            isLoading={isLoading} 
            setIsEdit={setIsEdit} 
            setReload={setReload} 
            reload={reload}/>
    )
}

export default EditWeb