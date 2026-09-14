import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import {
  SharedThemeProvider as CustomThemeProvider,
  useSharedTheme as useTheme,
  SharedUserProvider as UserProvider,
  useSharedUser as useUser,
  SharedConfigProvider as ConfigProvider,
  useSharedConfig as useConfig,
  Loader, NotFound, CommonLayout
} from '@tb/cybersio-platform-shared';
import { Toaster } from 'react-hot-toast'
import { menuItems } from './components/menuItems';
const ThirdPartyIntegration = lazy(() => import('./pages/ThirdPartyIntegration'));

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info } = useUser();
  const handleNavigate = (path) => {
    navigate(path);
  };

  return (
    <CommonLayout
      navigation={menuItems}
      onNavigate={handleNavigate}
      currentPath={location.pathname}
      toolName="CyberSIO"
      userRole={user_info?.roles || []}
      productName=""
    >
      {children}
    </CommonLayout>
  );
}
const validRoutes = [
  "/thirdParty"
]

function App() {
  return (
    <CustomThemeProvider>
      <UserProvider>
        <ConfigProvider>
          <Router>
            <LayoutWithContext>
              <Suspense fallback={
                <div className="flex items-center justify-center min-h-screen">
                  <Loader />
                </div>
              }>
                <Routes>
                  <Route path="/thirdParty" element={<ThirdPartyIntegration/>} />
                  <Route path="*" element={<NotFound />} />
                </Routes>

              </Suspense>
            </LayoutWithContext>
          </Router>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                zIndex: 999999,

              },
              className:
                "bg-white text-black dark:bg-gray-900 dark:text-white shadow-lg rounded-lg",
            }}
          />
        </ConfigProvider>
      </UserProvider>
    </CustomThemeProvider>
  );
}

export default App;
