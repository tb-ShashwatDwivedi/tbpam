import { getBackendAPI, api } from '@tb/cybersio-platform-shared';
export const apiClient = api;
export const postData = async (apiUrl, payload) => {
    const backend = await getBackendAPI();
    const response = await apiClient.post(`${backend}${apiUrl}`, payload, {
        headers: {
            'Content-Type': 'application/json'
        }
    })
    return response;
}
export const getData = async (apiUrl, params = {}) => {
    const backend = await getBackendAPI();
    const response = await apiClient.get(`${backend}${apiUrl}`, { params });
    return response?.data;
}
export const putData = async (apiUrl, payload, id) => {
    const backend = await getBackendAPI();
    const url = id ? `${backend}${apiUrl}/${id}` : `${backend}${apiUrl}`;
    const response = await apiClient.put(url, payload, {
        headers: {
            'Content-Type': 'application/json'
        }
    })
    return response;
}
export const deleteData = async (apiUrl, id) => {
    const backend = await getBackendAPI();
    const url = id ? `${backend}${apiUrl}/${id}` : `${backend}${apiUrl}`;
    const response = await apiClient.delete(url);
    return response;
};