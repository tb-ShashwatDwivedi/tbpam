import { fetchConfig } from "../config";

export const getBackendAPI = async () =>{

    let backendUrl = localStorage.getItem('BACKEND_URL');
    let pamLunaUrl = localStorage.getItem('PAM_LUNA_URL');

    if (!backendUrl) {
        // If no BACKEND_URL exists, prefer BACKEND_URL from microfrontends.json via fetchConfig
        const allConfig = await fetchConfig();
        backendUrl = allConfig.BACKEND_URL;
        pamLunaUrl = allConfig.TB_PAM_LUNA_URL;
        localStorage.setItem('BACKEND_URL', backendUrl);
        localStorage.setItem('PAM_LUNA_URL', pamLunaUrl || "");
    }

    // Return the backend URL (either fetched from localStorage or the default)
    return backendUrl;
}


export const getBackendAPIDemo = async () =>{

    // if(process.env.NODE_ENV === 'development')return "https://192.168.1.88:9001";

    let backendUrl = localStorage.getItem('BACKEND_URL');
    
    if (!backendUrl) {
        // If no BACKEND_URL exists, prefer BACKEND_URL from microfrontends.json via fetchConfig
        const allConfig = await fetchConfig();
        backendUrl = allConfig.BACKEND_URL;
        localStorage.setItem('BACKEND_URL', backendUrl);
    }

    // Return the backend URL (either fetched from localStorage or the default)
    return backendUrl;
}