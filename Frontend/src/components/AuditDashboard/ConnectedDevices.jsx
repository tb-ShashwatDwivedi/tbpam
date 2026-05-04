import React, { useState, useEffect } from 'react'
import { DoughnutChart, Loader, Card } from '@tb/cybersio-platform-shared'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { getApiData } from '../../utils/api_new'


const ConnectedDevices = () => {
  const [loading, setLoading] = useState(false)
  const [data,  setData] = useState([])
  useEffect(()=>{
    const fetchData = async () => {
      try {
        setLoading(true)
        const response = await getApiData(PAM_BACKEND_API.CONNECTED_DEVICES)

        setData(response?.data?.label?.map((item, index) => ({
          key: item,
          doc_count: response?.data?.value[index]
        })))
      } catch (error) {
        console.log("-------ERROR WHILE FETCHING CONNECTED DEVICES DATA-------", error)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  },[])

  if(loading) return <Card fullHeight fullWidth className="flex flex-col min-h-[300px]"><Loader /></Card>

  return (
    <DoughnutChart 
    title='Connected Devices'
    className='w-full min-h-[300px]'
    data={data}
    dataKey='doc_count'
    />
  )
}

export default ConnectedDevices