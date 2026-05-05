import React, { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";

// pages
import Login from "./pages/login/Login";
import Signup from "./pages/login/Signup";
import AuthCallback from "./pages/login/AuthCallback";

// context
import { useSharedUser, fetchConfig } from "@tb/cybersio-platform-shared";

export default function App() {

  const { isAuthenticated } = useSharedUser();
  const [redirectPath, setRedirectPath] = useState(null);

  // console.log('prod env',process.env.REACT_APP_API_URL_ADI);

  // Fetch configuration and set redirect path
  // Re-run when authentication state changes so we redirect correctly after login
  useEffect(() => {

    const fetchDashboardRedirect = async () => {
      const configuration = await fetchConfig();
      const config = JSON.parse(configuration?.Configuration || '[]');
      const featureWithOne = config?.find(feature => Object.values(feature)[0] === "1");

      const isConfiguration = config?.[0]?.siem?.comprehensive == '1';
      const isDashboard = config?.[0]?.siem?.dashboard == '1';
      const isSyslog = config?.[0]?.siem?.syslog == '1';

      const siemWithOne = isConfiguration && (isDashboard || isSyslog);

      const featureName = featureWithOne ? Object.keys(featureWithOne)[0] : null;

      if (!isAuthenticated) {
        setRedirectPath('/login');
        return;
      }

      // Default authenticated landing
      let path = '/siem/dashboard';

      if (siemWithOne) {
        if (isDashboard) {
          path = '/siem/dashboard';
        }
        else if (isSyslog) {
          path = '/siem/syslog/search';
        }
      }
      else if (featureName) {
        path = `/${featureName}`;
      }
      // else if (featureName === 'nac') {
      //   path = '/nac';
      // }
      // else if (featureName === 'logs') {
      //   path = '/logs';
      // }

      setRedirectPath(path);
    };

    fetchDashboardRedirect();
  }, [isAuthenticated]);

  if (redirectPath === null) {
    // Wait for the async function to complete before rendering the routes
    return null; // Optionally, you can render a loading spinner or placeholder here
  }

  console.log("redirect path", redirectPath);


  return (
    <BrowserRouter>
      <Routes>
        {/* Default route redirect */}
        <Route path="/" element={<Navigate to={redirectPath} replace />} />

        {/* SSO CALLBACK ROUTE */}
        <Route path="/auth/callback" element={<AuthCallback />} />

        {/* Login route */}
        <Route
          path="/login"
          element={
            isAuthenticated ? (
              <Navigate to={redirectPath} replace />
            ) : (
              <Login />
            )
          }
        />

        {/* Signup route */}
        <Route
          path="/signup"
          element={
            isAuthenticated ? (
              <Navigate to={redirectPath} replace />
            ) : (
              <Signup />
            )
          }
        />

        {/* Catch-all redirect to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}


