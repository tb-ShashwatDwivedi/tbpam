import React, { useEffect } from 'react'
import { getApiData } from '../../../utils/api_new'
import { useContext, useState } from 'react'
import AssetsForm from '../AssetsForm'
import { HostPlatformsContext } from '../Assets'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'

const EditDb = ({ databaseId, setIsEdit, setReload, reload }) => {
  const [dbDetails, setDbDetails] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [open, setOpen] = useState(true)
  const { databasePlatforms, nodes, processing } = useContext(HostPlatformsContext)
  const getDbDetails = async () => {
    try {
      setIsLoading(true)
      const response = await getApiData(PAM_BACKEND_API.EDIT_DB(databaseId))
      setDbDetails(response?.data)
    } catch (error) {
      console.log("----------------ERROR WHILE GETTING Database DETAILS----IN---------", error)
    }
    finally {
      setIsLoading(false)
    }
  }
  useEffect(() => {
    getDbDetails()
  }, [databaseId])
  return (
    <AssetsForm
      type="database"
      platforms={databasePlatforms}
      nodes={nodes}
      processing={processing}
      isEdit={true}
      isOpen={open}
      setIsOpen={setOpen}
      hostDetails={dbDetails}
      isLoading={isLoading}
      setIsEdit={setIsEdit}
      setReload={setReload}
      reload={reload}
    />
  )
}

export default EditDb
