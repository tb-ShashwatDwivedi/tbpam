import axios from "axios";
import {
    TBPAM_BASE_URL,
    TBPAM_SESSION_VALIDATE_BASE_URL,
    TBPAM_VAULT_BASE_URL,
    X_API_KEY_TOKEN,
    HASHICORP_VAULT_BASE_URL,
    X_VAULT_TOKEN,
    BACKEND_API,
} from "../constants/backend_api.js";
import { X_API_KEY } from "../constants/constant.js";
import { query } from "../config/db.js";
import { normalizeClientIp } from "./ipUtils.js";
import https from "https";

const guacamoleHttpsAgent = new https.Agent({
    rejectUnauthorized: false,
    requestCert: false,
});

/**
 * Validate a Guacamole session token via HEAD /api/session/.
 * @returns {Promise<{ valid: boolean, status: number }>}
 */
export const validatePamSessionToken = async (token) => {
    const apiUrl = `${TBPAM_SESSION_VALIDATE_BASE_URL}${BACKEND_API.SESSION_VALIDATE}`;
    const response = await axios.head(apiUrl, {
        headers: { 'Guacamole-Token': token },
        httpsAgent: guacamoleHttpsAgent,
        timeout: 15000,
        validateStatus: () => true,
    });
    return {
        valid: response.status === 204,
        status: response.status,
    };
};

/**
 * Resolve an existing Guacamole session token via POST /api/tokens.
 * Returns auth metadata such as dataSource and availableDataSources.
 * @param {string} token - Guacamole auth token
 * @returns {Promise<object|null>}
 */
export const resolvePamTokenInfo = async (token) => {
    if (!token) return null;
    try {
        const apiUrl = `${TBPAM_BASE_URL}${BACKEND_API.GET_TOKENS}`;
        const urlEncodedData = new URLSearchParams({ token }).toString();
        const response = await axios.post(apiUrl, urlEncodedData, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            httpsAgent: guacamoleHttpsAgent,
            withCredentials: true,
            timeout: 15000,
        });
        return response.status === 200 ? response.data : null;
    } catch (error) {
        console.warn('[resolvePamTokenInfo] Failed to resolve token info:', error.message);
        return null;
    }
};

/**
 * Get current user information from Guacamole self endpoint
 * @param {string} token - Guacamole auth token
 * @returns {Promise<object>} - User info { username, disabled, attributes, lastActive }
 */
export const getCurrentUser = async (token) => {
    try {
        const response = await getHelperFunction({ 
            url: '/api/session/data/postgresql/self',
            token 
        });
        // console.log("------------response--------------------", response);
        return {
            username: response?.data?.username || 'unknown',
            disabled: response?.data?.disabled || false,
            attributes: response?.data?.attributes || {},
            lastActive: response?.lastActive || null
        };
    } catch (error) {
        console.warn('[getCurrentUser] Failed to get current user info:', error.message);
        return {
            username: 'unknown',
            disabled: false,
            attributes: {},
            lastActive: null
        };
    }
};

export const getAuthToken = async ({url, form_data, source_ip, raw_response=false}) =>{
    const clientIp = normalizeClientIp(source_ip);
    try {
        const api_url = `${TBPAM_BASE_URL}${url}`;
        const urlEncodedData = new URLSearchParams(form_data).toString();
        // console.log("------------source_ip--------------------", clientIp);
        const headers = {
            'X-Forwarded-For': clientIp
        };
        
        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const response = await axios.post(api_url, urlEncodedData, {
            httpsAgent: agent,
            withCredentials: true,
            headers
        });
        //totp authentication is being handled in catch block
   
        // Log successful login to database
        if (response.status === 200 && response.data.authToken) {
            try {
                const loginUsername = response.data.username;
                const insertLoginLogQuery = `
                    INSERT INTO login_logs (session_id, username, login_time, status, private_ip, public_ip, location)
                    VALUES ($1, $2, NOW(), $3, $4, $5, $6)
                `;
                await query(
                    insertLoginLogQuery,
                    [
                        response.data.authToken,
                        loginUsername,
                        'active',
                        clientIp,
                        null, // public_ip - can be added later
                        null, // location - can be added later
                    ],
                    { isWrite: true }
                );
               
            } catch (logError) {
                console.error('------------ERROR LOGGING LOGIN--------------------', logError.message);
                // Don't fail the login if logging fails
            }
        }
        
        
       
        
        return response.data

    } catch (error) {
        // console.log("error>>>>>>>>>>>" ,error.response.data)
        // if the error is of type INSUFFICIENT_CREDENTIALS, return the error message and data
        if(error?.response?.data?.type === "INSUFFICIENT_CREDENTIALS") {
            return {
                success: false,
                message: error?.response?.data?.message || error.message,
                data: error?.response?.data
            }
        }
        // Log failed/blocked login attempts
        try {
            const username = form_data?.username || 'unknown';
            let loginStatus = 'failed';
            let errorMessage = error?.response?.data?.message || error.message;
            
            // Determine status based on error response
            if (error?.response?.status === 403) {
                loginStatus = 'failed';
            } else if (error?.response?.status === 429) {
                loginStatus = 'rate_limited';
            } else if (error?.response?.status === 401) {
                loginStatus = 'invalid_credentials';
            }
            
            const insertFailedLoginLogQuery = `
                INSERT INTO login_logs (session_id, username, login_time, status, private_ip, public_ip, location)
                VALUES ($1, $2, NOW(), $3, $4, $5, $6)
            `;
            await query(
                insertFailedLoginLogQuery,
                [
                    null, // No session_id for failed logins
                    username,
                    loginStatus,
                    clientIp,
                    null, // public_ip - can be added later
                    null, // location - can be added later
                ],
                { isWrite: true }
            );
            
        } catch (logError) {
            console.error('------------ERROR LOGGING FAILED LOGIN--------------------', logError);
        }
        
        return {
            success: false,
            message: error?.response?.data?.message || error.message,
            data: null
        }
    }
}

/**
 * Log user logout and update logout_time in login_logs table
 * @param {string} authToken - The session token/auth token to mark as logged out
 * @param {string} status - The logout status (default: 'logged_out')
 * @returns {Promise<Object>} Result of the logout logging operation
 */
export const logLogout = async (authToken, status = 'logged_out') => {
    try {
        if (!authToken) {
            return {
                success: false,
                message: 'Auth token is required for logout logging'
            };
        }

        const updateLogoutQuery = `
            UPDATE login_logs 
            SET logout_time = NOW(), 
                status = $1
            WHERE session_id = $2 
            AND logout_time IS NULL
        `;
        
        const result = await query(
            updateLogoutQuery, 
            [status, authToken],
            { isWrite: true }
        );

        if (result.rowCount > 0) {
            console.log(`------------LOGOUT LOG UPDATED FOR SESSION: ${authToken}--------------------`);
            return {
                success: true,
                message: 'Logout logged successfully'
            };
        } else {
            console.log(`------------NO ACTIVE SESSION FOUND FOR TOKEN: ${authToken}--------------------`);
            return {
                success: false,
                message: 'No active session found'
            };
        }
    } catch (error) {
        console.error('------------ERROR LOGGING LOGOUT--------------------', error.message);
        return {
            success: false,
            message: error.message
        };
    }
}

export const vaultPostHelperFunction = async ({url, data, raw_response=false}) => {
    try {
        const api_url = `${TBPAM_VAULT_BASE_URL}${url}`;

        const headers = {
            [X_API_KEY]: X_API_KEY_TOKEN
        }

         const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const response = await axios.post(api_url, null, {
            headers,
            httpsAgent: agent,
            withCredentials: true,
        });
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    }
    catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data || error?.message,
            data: null
        }
    }
}

export const getHelperFunction = async ({url, token, raw_response=false}) =>{
    try {

        const api_url = `${TBPAM_BASE_URL}${url}`;

        // console.log("------------API_URL--------------------", api_url);
        
        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'Guacamole-Token': token
        };


        const response = await axios.get(api_url, {
            headers,
            httpsAgent: agent,
            withCredentials: true,
        });
        
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data,
            data: null
        }
    }
}

export const postHelperFunction = async ({url, data, token, raw_response=false}) => {
    try {
        console.log("------------data--------------------", data);
        const api_url = `${TBPAM_BASE_URL}${url}`;

        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'Guacamole-Token': token
        };

        const response = await axios.post(api_url, data, {
            headers,
            httpsAgent: agent,
            withCredentials: true,
        });
        
        
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    }
catch (error) {
        return {
            status: error.status || error.response.status || 500,
            success: error.response.status || 500,
            message: error.response.data || error.message,
            data: null
        }
    }
}

export const putHelperFunction = async ({url, data, token, raw_response=false}) => {
    try {

        const api_url = `${TBPAM_BASE_URL}${url}`;

        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'Guacamole-Token': token
        };

        const response = await axios.put(api_url, data, {
            headers,
            httpsAgent: agent,
            withCredentials: true,
        });

        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            success: error.response.status || 500,
            message: error.response.data.message || error.message,
            data: null
        }
    }
}

export const deleteHelperFunction = async ({url, token, raw_response=false}) => {
    try {

        const api_url = `${TBPAM_BASE_URL}${url}`;

        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'Guacamole-Token': token
        };

        const response = await axios.delete(api_url, {
            headers,
            httpsAgent: agent,
            withCredentials: true,
        });

        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status: error?.status || error?.response?.status || 500,
            success: error?.response?.status || 500,
            message: error?.response?.data?.message || error?.response?.data,
            data: null
        }
    }
}

export const pathcHelperFunction = async ({url, data, token, raw_response=false}) => {
    try {
        const api_url = `${TBPAM_BASE_URL}${url}`;

        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'Guacamole-Token': token
        };

        const response = await axios.patch(api_url, data, {
            headers,
            httpsAgent: agent,
            withCredentials: true,
        });

        if(raw_response) return response;

        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status:  error.response.status || 500,
            success: error.response.status || 500,
            message: error.response.data || error.message,
            data: null
        }
    }
}

export const vaultGetHelperFunction = async ({url, raw_response=false}) => {
    try {
        const api_url = `${HASHICORP_VAULT_BASE_URL}${url}`;
      
        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'X-Vault-Token': X_VAULT_TOKEN,
            'accept': 'application/json'
        };

        const response = await axios.get(api_url, {
            headers,
            httpsAgent: agent,
        });
       
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data || error?.message,
            data: null
        }
    }
}

export const vaultPutHelperFunction = async ({url, data, raw_response=false}) => {
    try {
        const api_url = `${HASHICORP_VAULT_BASE_URL}${url}`;
    
        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'X-Vault-Token': X_VAULT_TOKEN,
            'accept': '*/*',
            'Content-Type': 'application/json'
        };

        const response = await axios.put(api_url, data, {
            headers,
            httpsAgent: agent,
        });
        
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data || error?.message,
            data: null
        }
    }
}

export const vaultDeleteHelperFunction = async ({url, raw_response=false}) => {
    try {
        const api_url = `${HASHICORP_VAULT_BASE_URL}${url}`;
        // console.log("----------api_url--------------", api_url);
    
        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'X-Vault-Token': X_VAULT_TOKEN,
            'accept': '*/*'
        };

        const response = await axios.delete(api_url, {
            headers,
            httpsAgent: agent,
        });
        
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data || error?.message,
            data: null
        }
    }
}

export const vaultPostJsonHelperFunction = async ({url, data, raw_response=false}) => {
    try {
        const api_url = `${HASHICORP_VAULT_BASE_URL}${url}`;
    
        const agent = new https.Agent({
            rejectUnauthorized: false,
            requestCert: false,
        });

        const headers = {
            'X-Vault-Token': X_VAULT_TOKEN,
            'accept': '*/*',
            'Content-Type': 'application/json'
        };

        const response = await axios.post(api_url, data, {
            headers,
            httpsAgent: agent,
        });
        
        if(raw_response) return response;
        return {
            status: response.status,
            data: response.data
        };
    } catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data || error?.message,
            data: null
        }
    }
}

/**
 * Generic pagination and search helper for API responses
 * Since Guacamole core doesn't support pagination, this helper fetches all data
 * and implements pagination at the backend level
 * 
 * @param {Object} params - Parameters object
 * @param {string} params.url - API endpoint URL
 * @param {string} params.token - Authentication token
 * @param {number} params.page - Page number (0-indexed)
 * @param {number} params.limit - Items per page
 * @param {string} params.search - Search query string
 * @param {Array} params.searchable - Array of field names to search in
 * @param {Function} params.helperFunction - HTTP helper function to use (getHelperFunction by default)
 * @returns {Promise<Object>} Paginated response with data and pagination metadata
 */
export const paginatedGetHelper = async ({
    url, 
    token, 
    page = 0, 
    limit = 10, 
    search = '', 
    searchable = [],
    helperFunction = getHelperFunction
}) => {
    try {
        // Fetch all data from Guacamole
        const response = await helperFunction({url, token});
        
        if(response.status !== 200) return response;
        
        // Convert object to array if needed (Guacamole often returns objects)
        let dataArray = response?.data;
        if (!Array.isArray(dataArray)) {
            dataArray = Object.values(dataArray || {});
        }
        
        // Apply search filter if search query provided
        let filteredData = dataArray;
        if (search && searchable.length > 0) {
            const lowerSearch = search.toLowerCase();
            filteredData = dataArray.filter(item =>
                searchable.some(key => {
                    const value = item[key];
                    return value && String(value).toLowerCase().includes(lowerSearch);
                })
            );
        }
        
        // Calculate pagination metadata
        const totalRecords = filteredData.length;
        const totalPages = Math.ceil(totalRecords / limit);
        const currentPage = page;
        
        // Slice data for current page
        const startIndex = currentPage * limit;
        const endIndex = startIndex + limit;
        const paginatedData = filteredData.slice(startIndex, endIndex);
        
        return {
            status: 200,
            data: paginatedData,
            pagination: {
                totalRecords,
                totalPages,
                currentPage,
                limit,
                hasNextPage: currentPage + 1 < totalPages,
                hasPreviousPage: currentPage > 0
            }
        };
    } catch (error) {
        return {
            status: error?.response?.status || error?.status || 500,
            success: false,
            message: error?.response?.data || error?.message,
            data: null
        }
    }
}