import { getBackendAPI } from '@tb/cybersio-platform-shared';
import { PAM_BACKEND_API } from '../constants/pam_backend_api';
import { getApiData } from './api_new';
import { extractTbpamPermissions } from './navPermissions';

// Login keeps the JWT in an HttpOnly cookie (auth_scheme=v2-cookie) and
// removes access_token. The shared client sends that cookie.
export const fetchUserSystemPermissions = async () => {
  if (!localStorage.getItem('BACKEND_URL')) {
    const backendUrl = await getBackendAPI();
    if (backendUrl) localStorage.setItem('BACKEND_URL', backendUrl);
  }
  const data = await getApiData(PAM_BACKEND_API.SESSION_ME);
  if (!data?.success) return [];
  return extractTbpamPermissions(data);
};

export const getUserSystemPermissionsFromStorage = () => {
  try {
    const permissions = sessionStorage.getItem('userSystemPermissions');
    return permissions ? JSON.parse(permissions) : [];
  } catch (error) {
    console.error('Error reading permissions from storage:', error);
    return [];
  }
};

export const setUserSystemPermissionsToStorage = (permissions) => {
  try {
    sessionStorage.setItem('userSystemPermissions', JSON.stringify(permissions));
  } catch (error) {
    console.error('Error saving permissions to storage:', error);
  }
};

export const clearUserSystemPermissions = () => {
  try {
    sessionStorage.removeItem('userSystemPermissions');
  } catch (error) {
    console.error('Error clearing permissions from storage:', error);
  }
};
