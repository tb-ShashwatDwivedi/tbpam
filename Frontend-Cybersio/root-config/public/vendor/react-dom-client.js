/**
 * Import-map entry for `react-dom/client`.
 */
import client from "/react-dom@18.3.1/es2022/client.mjs";

const api = client?.default ?? client;

export const createRoot = api.createRoot;
export const hydrateRoot = api.hydrateRoot;

export default api;
