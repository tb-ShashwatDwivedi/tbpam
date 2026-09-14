// components/SSOLoginButton.jsx
import React, { useState } from 'react';

const SSOLoginButton = ({ onClick }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSSOLogin = async () => {
    try {
      setLoading(true);
      setError('');
      if (typeof onClick === 'function') {
        await onClick();
      } else {
        console.warn('SSOLoginButton onClick not provided');
      }

    } catch (err) {
      setError(err?.message || 'Failed to sign in with SSO');
      console.error('SSO Login Error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <button
        onClick={handleSSOLogin}
        disabled={loading}
        type="button"
        className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed min-h-[40px] text-sm flex items-center justify-center"
      >
        {loading ? (
          <div className="flex items-center">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
            Signing in with SSO...
          </div>
        ) : (
          <div className="flex items-center">
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            Login with SSO
          </div>
        )}
      </button>

      {error && (
        <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg">
          <div className="flex items-center">
            <svg className="w-5 h-5 text-red-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <span className="text-red-700 dark:text-red-300 text-sm font-medium">
              {error}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default SSOLoginButton;