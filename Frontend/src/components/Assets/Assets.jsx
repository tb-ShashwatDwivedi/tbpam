import {LinearAccordion, Card} from "@tb/cybersio-platform-shared"
import { getApiData } from "../../utils/api_new";
import { useEffect, useState } from "react";
import { createContext } from "react";
import Cloud from "./Cloud/Cloud";
import Database from "./Database/Database";
import Device from "./Device/Device";
import Host from "./Host/Host";
import Web from "./Web/Web";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const components = [
  {
    id: 1,
    label: "Assets",
    key: 'host',
    component: () => <Host />,
  },
  // {
  //   id: 2,
  //   label: "Device",
  //   key : "device",
  //   component:()=> <Device />,
  // },
  // {
  //   id: 3,
  //   label: "Database",
  //   key : "database",
  //   component: ()=> <Database />,
  // },
  // {
  //   id: 4,
  //   label: "Cloud",
  //   key : "cloud",
  //   component: ()=> <Cloud />,
  // },
  // {
  //   id: 5,
  //   label: "Web",
  //   key : "web",
  //   component: ()=> <Web/>,
  // },
];

export const HostPlatformsContext = createContext(null)

const Assets = () => {
  const [hostPlatforms, setHostPlatforms] = useState([])
  const [webPlatforms, setWebPlatforms] = useState([])
  const [databasePlatforms, setDatabasePlatforms] = useState([])
  const [devicePlatforms, setDevicePlatforms] = useState([])
  const [cloudPlatforms, setCloudPlatforms] = useState([])
  const [processing, setProcessing] = useState(false)
  const [nodes, setNodes] = useState([])

  const getNodesList = async () => {
    try {
      setProcessing(true)
      const response = await getApiData(PAM_BACKEND_API.NODES)
      setNodes(response?.data)
    } catch (error) {
      console.log("------------ERROR WHILE GETTING NODES LIST------------", error)
    }finally{
      setProcessing(false)
    }
  }
  const getPlatformsList = async () => {
    try {
      const response = await getApiData(PAM_BACKEND_API.ASSET_PLATFORM)
      setHostPlatforms(response?.data?.filter((item) => item?.category?.value === "host"))
      setWebPlatforms(response?.data?.filter((item) => item?.category?.value === "web"))
      setDatabasePlatforms(response?.data?.filter((item) => item?.category?.value === "database"))
      setDevicePlatforms(response?.data?.filter((item) => item?.category?.value === "device"))
      setCloudPlatforms(response?.data?.filter((item) => item?.category?.value === "cloud"))
    } catch (error) {
      console.log(error)
    }
    
  }

  useEffect(() => {
    getPlatformsList()
    getNodesList()
  }, [])


  return (
    <HostPlatformsContext.Provider value={{ hostPlatforms, nodes, processing, webPlatforms, devicePlatforms, cloudPlatforms, databasePlatforms }}>
      <LinearAccordion allOptions={components} />
    </HostPlatformsContext.Provider>
  );
};

export default Assets;
