import React, { Suspense, useEffect, useState } from "react"
import { Toaster } from 'react-hot-toast'
import { CommonLayout, Loader, SharedThemeProvider, useSharedUser as useUser, SharedUserProvider, SharedConfigProvider } from "@tb/cybersio-platform-shared"
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { pamNavigation as navigation, pamNavigationRoutes, PermissionProtectedRoute, filterNavigationByPermissions } from './constants/pam_navigation.js'
import { normalizePamRoles } from './constants/constants.js'
import { Command } from 'lucide-react';
import { fetchUserSystemPermissions, setUserSystemPermissionsToStorage, getUserSystemPermissionsFromStorage } from './utils/userPermissions.js'
import './App.css'

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info } = useUser();
  const [filteredNavigation, setFilteredNavigation] = useState(navigation);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadUserPermissions = async () => {
      // Get user_info from localStorage
      const userInfoString = localStorage.getItem('user_info');
      const token = localStorage.getItem('access_token');
      const backendUrl = localStorage.getItem('BACKEND_URL');
        
      if (!userInfoString || !token || !backendUrl) {
       setFilteredNavigation(filterNavigationByPermissions([]));
        setLoading(false);
        return;
      }

      try {
        // Parse user_info JSON
        const userInfo = JSON.parse(userInfoString);
        const username = userInfo?.username;
        
        console.log('User Info:', userInfo);
        console.log('Username:', username);
        
        if (!username) {
          console.error(' No username found in user_info');
          setFilteredNavigation(filterNavigationByPermissions([]));
          setLoading(false);
          return;
        }

        let systemPermissions = getUserSystemPermissionsFromStorage();
        
        console.log('Cached permissions:', systemPermissions);
        
        if (!systemPermissions || systemPermissions.length === 0) {
          systemPermissions = await fetchUserSystemPermissions(username);
          
          if (systemPermissions && systemPermissions.length > 0) {
            setUserSystemPermissionsToStorage(systemPermissions);
          } else {
            console.warn('No permissions returned from API');
          }
        } else {
          console.log('Using cached permissions');
        }

        const filtered = filterNavigationByPermissions(systemPermissions);
        setFilteredNavigation(filtered);
      } catch (error) {
        console.error('Error loading user permissions:', error);
        setFilteredNavigation(filterNavigationByPermissions([]));
      } finally {
        setLoading(false);
      }
    };

    loadUserPermissions();
  }, []);

  const handleNavigate = (path) => {
    navigate(path);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader />
      </div>
    );
  }

  return (
    <CommonLayout
      navigation={filteredNavigation}
      onNavigate={handleNavigate}
      currentPath={location.pathname}
      userRole={normalizePamRoles(
        user_info?.iam_roles?.length ? user_info.iam_roles : user_info?.roles || []
      )}
    >
      {children}
    </CommonLayout>
  );
}

function AppRoutes() {
  const { user_info } = useUser();
  return (
    <LayoutWithContext>
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader />
        </div>
      }>
        <Routes>
          {pamNavigationRoutes.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={
                <PermissionProtectedRoute
                  element={route.element}
                  permissionType={route.permissionType}
                  roles={route.roles}
                  workbenchRequestOnly={route.workbenchRequestOnly}
                />
              }
            />
          ))}
        </Routes>
      </Suspense>
    </LayoutWithContext>
  );
}

function App() {
  return (
    <>
      <SharedThemeProvider>
        <SharedUserProvider>
          <SharedConfigProvider>
            <Router>
              <AppRoutes />
              <Toaster
                position="top-right"
                toastOptions={{
                  className:
                    "bg-white text-black dark:bg-gray-900 dark:text-white shadow-lg rounded-lg",
                }}
              />
            </Router>
          </SharedConfigProvider>
        </SharedUserProvider>
      </SharedThemeProvider>
    </>
  )
}

export default App
