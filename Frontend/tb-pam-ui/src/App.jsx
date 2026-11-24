import React, { Suspense, useEffect, useState } from "react"
import { Toaster } from 'react-hot-toast'
import { CommonLayout, Loader, SharedThemeProvider, SharedUserProvider, SharedConfigProvider } from "@tb/cybersio-platform-shared"
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { pamNavigation as navigation, pamNavigationRoutes, PermissionProtectedRoute, filterNavigationByPermissions } from './constants/pam_navigation.js'
import { SIDEBAR_USER_ROLE } from './constants/constants.js'
import { fetchUserSystemPermissions, setUserSystemPermissionsToStorage, getUserSystemPermissionsFromStorage } from './utils/userPermissions.js'
import './App.css'

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [filteredNavigation, setFilteredNavigation] = useState(navigation);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadUserPermissions = async () => {
      try {
        const systemPermissions = await fetchUserSystemPermissions();
        setUserSystemPermissionsToStorage(systemPermissions);
        setFilteredNavigation(filterNavigationByPermissions(systemPermissions));
      } catch (error) {
        console.error('Error loading user permissions:', error);
        const cached = getUserSystemPermissionsFromStorage().filter(
          (permission) => String(permission).startsWith('tbpam.'),
        );
        setFilteredNavigation(filterNavigationByPermissions(cached));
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
      userRole={SIDEBAR_USER_ROLE}
    >
      {children}
    </CommonLayout>
  );
}

function AppRoutes() {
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
                  path={route.path}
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
