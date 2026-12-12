const STORAGE_KEYS = {
  grant: 'PAM_LAUNCH_GRANT',
  connectionId: 'PAM_LAUNCH_CONNECTION_ID',
  pamSessionId: 'PAM_LAUNCH_PAM_SESSION_ID',
};

export const storePamLaunchContext = ({ launchGrant, connectionId, pamSessionId }) => {
  try {
    sessionStorage.setItem(STORAGE_KEYS.grant, launchGrant);
    sessionStorage.setItem(STORAGE_KEYS.connectionId, String(connectionId));
    sessionStorage.setItem(STORAGE_KEYS.pamSessionId, String(pamSessionId));
  } catch {
  }
};

export const clearPamLaunchContext = () => {
  try {
    Object.values(STORAGE_KEYS).forEach((key) => sessionStorage.removeItem(key));
  } catch {
  }
};