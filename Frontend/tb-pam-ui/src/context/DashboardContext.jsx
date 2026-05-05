import React, { createContext, useContext, useState, useEffect } from "react";
import { getApiData } from "../utils/api_new";
import { PAM_BACKEND_API } from "../constants/pam_backend_api";

const DashboardContext = createContext();

export const useDashboard = () => useContext(DashboardContext);

export const DashboardProvider = ({ children }) => {
  const [realtimeData, setRealtimeData] = useState(null);
  const [assetTypeProportionData, setAssetTypeProportionData] = useState(null);
  const [usersAssetActivityData, setUsersAssetActivityData] = useState(null);
  const [loginAssetRankingData, setLoginAssetRankingData] = useState(null);
  const [loginUserRankingData, setLoginUserRankingData] = useState(null);
  const [fileTransferData, setFileTransferData] = useState({ uploads: [], downloads: [] });
  const [statusData, setStatusData] = useState({
    "total_count_online_sessions": 0,
    "total_count_user_login_logs": 0,
    "total_count_operate_logs": 0,
    "total_count_change_password_logs": 0,
    "total_count_history_sessions": 0,
    "total_count_ftp_logs": 0
  });
  const [donutData, setDonutData] = useState({
    "total_count_user_login_logs": 0,
    "total_count_user_login_success_logs": 0,
    "total_count_commands": 0,
    "total_count_commands_danger": 0
  })
  const [sessionConnectionTrendsData, setSessionConnectionTrendsData] = useState(null);
  const [recentSessionsData, setRecentSessionsData] = useState(null);

  
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const [realTimeRes, assetTypeRes, userAssetActivityRes, loginAssetRes, loginUserRes, fileTransferRes, statusRes, donutRes, sessionConnectionTrendsRes, recentSessionsRes ] =
        await Promise.all([
          getApiData(PAM_BACKEND_API.REAL_TIME_COUNT),
          getApiData(PAM_BACKEND_API.ASSET_TYPE_PROPORTION),
          getApiData(PAM_BACKEND_API.USERS_ASSET_ACTIVITY),
          getApiData(PAM_BACKEND_API.LOGIN_ASSET_RANKING),
          getApiData(PAM_BACKEND_API.LOGIN_USER_RANKING),
          getApiData(PAM_BACKEND_API.FILE_TRANSFERS),
          getApiData(PAM_BACKEND_API.AUDIT_STATUS, { period: 'monthly' }),
          getApiData(PAM_BACKEND_API.COMMAND_COUNT, { period: 'monthly' }),
          getApiData(PAM_BACKEND_API.EXECUTION_COUNT, { period: 'monthly' }),
          getApiData(PAM_BACKEND_API.HISTORICAL_SESSIONS, { page: 0, limit: 5 }),
        ]);

      setRealtimeData(realTimeRes.realTimeData);
      setAssetTypeProportionData(assetTypeRes?.data?.map(item => ({
        key: item.label,
        doc_count: item.total || 0
      })) || []);
      setUsersAssetActivityData(userAssetActivityRes?.data?.dates_metrics_date?.map((date, i) => ({
        date,
        active_users: userAssetActivityRes?.data?.dates_metrics_total_count_active_users[i] || 0,
        active_assets: userAssetActivityRes?.data?.dates_metrics_total_count_active_assets[i] || 0,
      })) || []);
      setLoginAssetRankingData(loginAssetRes?.data || []);
      setLoginUserRankingData(loginUserRes?.data || []);
      setFileTransferData({
        uploads: fileTransferRes?.data?.top5UploadUsers?.map(user => ({
          key: user.user,
          doc_count: user.upload_count,
        })) || [],
        downloads: fileTransferRes?.data?.top5DownloadUsers?.map(user => ({
          key: user.user,
          doc_count: user.download_count,
        })) || []
      });
      setStatusData(statusRes?.data || {
        "total_count_online_sessions": 0,
        "total_count_user_login_logs": 0,
        "total_count_operate_logs": 0,
        "total_count_change_password_logs": 0,
        "total_count_history_sessions": 0,
        "total_count_ftp_logs": 0
      });
      setDonutData(donutRes?.data || {
        "total_count_user_login_logs": 0,
        "total_count_user_login_success_logs": 0,
        "total_count_commands": 0,
        "total_count_commands_danger": 0
      });
      setSessionConnectionTrendsData(sessionConnectionTrendsRes?.data?.dates_metrics_date.map((date, index) => ({
        date,
        count: sessionConnectionTrendsRes?.data?.dates_metrics_total_count_session[index] || 0
      })));
      setRecentSessionsData(recentSessionsRes?.data.map((session) => ({
        id: session.id,
        userName: session.user,
        resourceName: session.asset,
        protocol: session.protocol?.toUpperCase() || '',
        duration: session.duration,
        status: session.is_success
          ? 'active'
          : session.is_finished
            ? 'closed'
            : 'inactive',
      })) || []);
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(); // initial fetch

    const interval = setInterval(fetchDashboardData, 30000); // polling every 30s
    return () => clearInterval(interval);
  }, []);

  return (
    <DashboardContext.Provider
      value={{
        realtimeData,
        assetTypeProportionData,
        usersAssetActivityData,
        loginUserRankingData,
        loginAssetRankingData,
        fileTransferData,
        statusData,
        donutData,
        sessionConnectionTrendsData, 
        recentSessionsData,
        loading,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
};
