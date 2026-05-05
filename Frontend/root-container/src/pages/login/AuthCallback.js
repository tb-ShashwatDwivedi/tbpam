// components/AuthCallback.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Loader, tb_logo, fetchConfig } from '@tb/cybersio-platform-shared';
import loginBg from '../../../public/login_bg2.png';

const AuthCallback = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // Extract code from URL
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state');

        if (!code) {
          throw new Error('No authorization code received');
        }

        // Fetch configuration to get backend URL
        const configuration = await fetchConfig();
        const backendUrl = configuration?.BACKEND_URL || 'http://localhost:8080';

        // Send code to your API
        const response = await axios.post(`${backendUrl}/api/auth/sso/tbiam/callback`, {
          code: code
        });

        // Store tokens in localStorage with the correct keys that UserContext expects
        localStorage.setItem('access_token', response.data.token);
        localStorage.setItem('refresh_token', response.data.refreshToken);
        localStorage.setItem('pam_token', response.data.tbpamToken || '');
        localStorage.setItem('keycloakAccessToken', response.data.keycloakAccessToken); 
        localStorage.setItem('keycloakRefreshToken', response.data.keycloakRefreshToken);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         
        // Store user info with the correct key and format that UserContext expects
        localStorage.setItem('user_info', JSON.stringify(response.data.user));
        
        // Set isAdmin based on user roles
        const isAdmin = response.data.user.roles?.includes('admin') || true;
        localStorage.setItem('isAdmin', isAdmin.toString());

        // Set configuration URLs similar to usersApi.js
        localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
        localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");

        // Force page reload to trigger UserContext re-evaluation
        // window.location.href = '/dashboard';
        navigate('/siem/dashboard');

      } catch (err) {
        setError('Login failed. Please try again.');
        console.error('Callback Error:', err);
        // Redirect to login page after 3 seconds
        setTimeout(() => {
          navigate('/login');
        }, 3000);
      } finally {
        setLoading(false);
      }
    };

    handleCallback();
  }, [navigate]);

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-2 bg-cover bg-center bg-no-repeat relative"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundColor: '#00272c', // Fallback color
        }}
      >
        {/* Optional overlay for better readability */}
        <div className="absolute inset-0 bg-opacity-10"></div>

        <div className="w-full max-w-sm relative z-10">
          <div className="bg-gray-900 bg-opacity-95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-700 overflow-hidden transition-all">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-500 to-blue-700 px-2 py-2 text-center">
              <div className="flex justify-center mb-2">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center">
                  <img src={tb_logo} alt="Logo" className="w-6 h-6 mr-2" />
                </div>
              </div>
              <h1 className="text-xl font-bold text-white mb-1">
                CyberSIO
              </h1>
              <p className="text-blue-100 text-sm">
                Build Together | Build Smarter
              </p>
            </div>

            {/* Loading Content */}
            <div className="px-7 py-8 text-center">
              <div className="flex flex-col items-center justify-center">
                {/* Loading Spinner */}
                <div className="relative mb-4">
                  <div className="w-12 h-12 animate-spin">
                    <div className="absolute inset-0 border-4 border-blue-200 dark:border-blue-900/30 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-transparent border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin"></div>
                  </div>
                  {/* Pulsing ring */}
                  <div className="w-12 h-12 absolute inset-0 border-2 border-blue-300 dark:border-blue-600 rounded-full animate-ping opacity-30"></div>
                </div>
                
                <h2 className="text-lg font-semibold text-white mb-2">
                  Completing Login...
                </h2>
                <p className="text-gray-300 text-sm animate-pulse">
                  Please wait while we process your authentication.
                </p>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="text-center mt-4">
            <p className="text-xs text-gray-500">
              © 2025, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-2 bg-cover bg-center bg-no-repeat relative"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundColor: '#00272c', // Fallback color
        }}
      >
        {/* Optional overlay for better readability */}
        <div className="absolute inset-0 bg-opacity-10"></div>

        <div className="w-full max-w-sm relative z-10">
          <div className="bg-gray-900 bg-opacity-95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-700 overflow-hidden transition-all">
            {/* Header */}
            <div className="bg-gradient-to-r from-red-500 to-red-700 px-2 py-2 text-center">
              <div className="flex justify-center mb-2">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center">
                  <img src={tb_logo} alt="Logo" className="w-6 h-6 mr-2" />
                </div>
              </div>
              <h1 className="text-xl font-bold text-white mb-1">
                CyberSIO
              </h1>
              <p className="text-red-100 text-sm">
                Authentication Error
              </p>
            </div>

            {/* Error Content */}
            <div className="px-7 py-8 text-center">
              <div className="flex flex-col items-center justify-center">
                {/* Error Icon */}
                <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                
                <h2 className="text-lg font-semibold text-white mb-2">
                  Login Failed
                </h2>
                <p className="text-red-300 text-sm mb-4">
                  {error}
                </p>
                <p className="text-gray-400 text-xs animate-pulse">
                  Redirecting to login page...
                </p>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="text-center mt-4">
            <p className="text-xs text-gray-500">
              © 2025, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

export default AuthCallback;