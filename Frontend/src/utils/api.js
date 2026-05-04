import { api as sharedApi } from '@tb/cybersio-platform-shared';

// Get API base URL from config
const getApiBaseUrl = () => {
  return window.config?.REACT_APP_PUBLIC_API_URL || 'https://192.168.0.19:8084/v1/';
};

// Simple API client
class ApiClient {
  constructor() {
    this.baseURL = getApiBaseUrl();
    this.isRefreshing = false;
    this.failedQueue = [];
  }

  // Get authentication token from localStorage
  getAuthToken() {
    return localStorage.getItem('userJWT');
  }

  // Get default headers
  getHeaders(includeAuth = true) {
    const headers = {
      'Content-Type': 'application/json',
    };

    if (includeAuth) {
      const token = this.getAuthToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    return headers;
  }

  // Generic fetch wrapper
  async fetch(endpoint, options = {}) {
    const {
      method = 'GET',
      body,
      headers = {},
      includeAuth = true,
      ...otherOptions
    } = options;

    const url = endpoint.startsWith('http') ? endpoint : `${this.baseURL}${endpoint}`;
    
    const config = {
      method,
      headers: {
        ...this.getHeaders(includeAuth),
        ...headers,
      },
      ...otherOptions,
    };

    if (body && typeof body === 'object' && !(body instanceof FormData)) {
      config.body = JSON.stringify(body);
    } else if (body) {
      config.body = body;
    }

    try {
      // Prefer shared axios client to leverage centralized interceptors/refresh
      const axiosConfig = {
        method,
        url,
        headers: config.headers,
        data: config.body,
      };
      const res = await sharedApi(axiosConfig);
      return res?.data;
    } catch (error) {
      console.error(`API Error (${method} ${url}):`, error);
      throw error;
    }
  }

  // Convenience methods
  async get(endpoint, options = {}) {
    return this.fetch(endpoint, { ...options, method: 'GET' });
  }

  async post(endpoint, body, options = {}) {
    return this.fetch(endpoint, { ...options, method: 'POST', body });
  }

  async put(endpoint, body, options = {}) {
    return this.fetch(endpoint, { ...options, method: 'PUT', body });
  }

  async delete(endpoint, options = {}) {
    return this.fetch(endpoint, { ...options, method: 'DELETE' });
  }

  // Authentication methods
  async login(credentials) {
    try {
      const response = await this.post('users/login_user', credentials, { includeAuth: false });
      
      if (response?.accessToken && response?.[0]) {
        const { accessToken, lastlogin } = response;
        const { id, name, email, role } = response[0];
        
        // Store authentication data
        localStorage.setItem('userJWT', accessToken);
        localStorage.setItem('userId', id);
        localStorage.setItem('username', name);
        localStorage.setItem('email', email);
        localStorage.setItem('role', role);
        localStorage.setItem('lastLogin', lastlogin);
        
        return {
          success: true,
          user: { id, username: name, email, role },
          token: accessToken,
        };
      } else {
        throw new Error('Invalid credentials');
      }
    } catch (error) {
      throw new Error(error.message || 'Login failed');
    }
  }

  logout() {
    // Clear authentication data
    localStorage.removeItem('userJWT');
    localStorage.removeItem('userId');
    localStorage.removeItem('username');
    localStorage.removeItem('email');
    localStorage.removeItem('role');
    localStorage.removeItem('lastLogin');
    
    // Clear session permissions
    // sessionStorage.removeItem('userSystemPermissions');
    sessionStorage.clear();
    console.log('🚪 User logged out, all data cleared');
  }

  // Token refresh handling is centralized in shared api interceptors
  async refreshToken() { throw new Error('Not implemented: use shared api'); }
  async handleTokenRefresh() { throw new Error('Not implemented: use shared api'); }

  // Check if user is authenticated
  isAuthenticated() {
    const token = this.getAuthToken();
    const username = localStorage.getItem('username');
    
    if (!token || !username) return false;

    try {
      // Decode JWT token to check expiration
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Date.now() / 1000;
      
      // Check if token is expired
      if (payload.exp && payload.exp < currentTime) {
        this.logout(); // Clear expired token
        return false;
      }
      
      return true;
    } catch {
      this.logout(); // Clear invalid token
      return false;
    }
  }

  // Get current user info
  getCurrentUser() {
    return {
      id: localStorage.getItem('userId'),
      username: localStorage.getItem('username'),
      email: localStorage.getItem('email'),
      role: localStorage.getItem('role'),
      lastLogin: localStorage.getItem('lastLogin'),
    };
  }
}

// Create singleton instance
const apiClient = new ApiClient();

export default apiClient; 