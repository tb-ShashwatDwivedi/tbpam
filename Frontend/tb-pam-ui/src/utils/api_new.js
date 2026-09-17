import { api } from '@tb/cybersio-platform-shared'
import { BACKEND_BASE_URL } from '../constants/pam_backend_api'

// Use shared API client and base URL
const apiClient = api;

export const getApiData = async (apiUrl, params = {}, accessToken) => {
    const config = {
      params,
      ...(accessToken && {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }),
    };
  
    const response = await apiClient.get(`${BACKEND_BASE_URL}${apiUrl}`, config);
   
    return response.data;
  };
  

export const postApiData = async (apiUrl, data) => {
    const response = await apiClient.post(`${BACKEND_BASE_URL}${apiUrl}`, data);
    return response.data;
}

export const putApiData = async (apiUrl, data) => {
    const response = await apiClient.put(`${BACKEND_BASE_URL}${apiUrl}`, data);
    return response.data;
}

export const deleteApiData = async (apiUrl) => {
    const response = await apiClient.delete(`${BACKEND_BASE_URL}${apiUrl}`);
    return response.data;
}

export const patchApiData = async (apiUrl, data) => {
    const response = await apiClient.patch(`${BACKEND_BASE_URL}${apiUrl}`, data);
    return response.data;
}