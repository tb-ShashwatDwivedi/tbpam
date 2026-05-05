import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader } from '@tb/cybersio-platform-shared'
import { Box, CheckCircle, AlertCircle, Server, Backpack } from 'lucide-react'
import { getApiData } from '../../utils/api_new'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'

const STATUS_LINKS = {
  total_active_connections: '/pam/audit/active-connection',
  total_users: '/pam/users/',
  total_assets: '/pam/assets',
}

const initialStatusData = [
  { label: "Total Active Connection", key: "total_active_connections", color: "blue", Icon: Box },
  { label: "Total Users", key: "total_users", color: "green", Icon: CheckCircle },
  { label: "Total Assets", key: "total_assets", color: "orange", Icon: Backpack },
  // { label: "Total Switches", key: "total_switches", color: "yellow", Icon: Server },
];

const COLOR_MAP = {
  blue: { bg: "bg-blue-100", text: "text-blue-600 dark:text-blue-300" },
  green: { bg: "bg-green-100", text: "text-green-600 dark:text-green-300" },
  red: { bg: "bg-red-100", text: "text-red-600 dark:text-red-300" },
  amber: { bg: "bg-amber-100", text: "text-amber-600 dark:text-amber-300" },
  violet: { bg: "bg-violet-100", text: "text-violet-600 dark:text-violet-300" },
  indigo: { bg: "bg-indigo-100", text: "text-indigo-600 dark:text-indigo-300" },
};

const Status = () => {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [statusData, setStatusData] = useState({
    "total_active_connections": 0,
    "total_users": 0,
    "total_assets": 0,
    // "total_switches": 0,
  });
  
  useEffect(() => {
    const fetchStatusData = async () => {
      try {
        setLoading(true);
        const response = await getApiData(PAM_BACKEND_API.LOGS_DASHBOARD);
        const result =response
        console.log("Status data:", result?.data);
        
        if (result?.data) { 
          setStatusData({
            total_active_connections: result.data?.total_active_connections || 0,
            total_users: result.data?.total_users || 0,
            total_assets: result.data?.total_connections || 0,
          
          });
        }
      } catch (error) {
        console.log("Error fetching status data:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchStatusData();
  }, []);
  
  return loading ? <Loader /> : (
    <div className="flex flex-col gap-2 w-full">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {initialStatusData
          .filter(item =>
            ["total_active_connections", "total_users", "total_assets"].includes(item.key)
          )
          .map(({ label, key, color, Icon }) => {
            const colors = COLOR_MAP[color] || { bg: "bg-gray-100", text: "text-gray-600" };
            const path = STATUS_LINKS[key]
            return (
              <div
                key={key}
                role={path ? 'button' : undefined}
                tabIndex={path ? 0 : undefined}
                onClick={path ? () => navigate(path) : undefined}
                onKeyDown={path ? (e) => e.key === 'Enter' && navigate(path) : undefined}
                className={`bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/40 dark:to-indigo-900/40 p-6 rounded-lg shadow-sm border border-blue-300 dark:border-blue-800 flex items-center justify-between ${path ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''}`}
              >
                <div>
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</p>
                  <p className="text-2xl font-semibold text-gray-800 dark:text-white mt-2">{statusData[key] ?? 0}</p>
                </div>
                <div className={`p-3 rounded-lg ${colors.bg}`}>
                  <Icon className={`w-7 h-7 ${colors.text}`} />
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );  
}

export default Status
