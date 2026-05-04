import React, { useState, useContext, useEffect } from 'react'
import AssetsForm from '../AssetsForm'
import { HostPlatformsContext } from '../Assets'
import { getApiData } from '../../../utils/api_new'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'

const EditDevice = ({ deviceId, setReload, setIsEdit, isEdit }) => {
    const [deviceDetails, setDeviceDetails] = useState(null)
    const [processing, setProcessing] = useState(false)
    const { devicePlatforms, nodes } = useContext(HostPlatformsContext)

    const getDeviceDetails = async () => {
        try {
            setProcessing(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_DEVICE(deviceId))
            setDeviceDetails(response?.data)
        } catch (error) {
            console.log("----------------ERROR WHILE GETTING DEVICE DETAILS---------------", error)
        } finally {
            setProcessing(false)
        }
    }

    useEffect(() => {
        getDeviceDetails()
    }, [deviceId])

    return (
        <AssetsForm hostDetails={deviceDetails} type="Device" isOpen={isEdit} setIsOpen={setIsEdit} isEdit={isEdit} platforms={devicePlatforms} nodes={nodes} processing={processing} setReload={setReload} setIsEdit={setIsEdit}/>
    )
}

export default EditDevice