import React from 'react'
import { useSharedUser as useUser , Loader  , NotFound } from '@tb/cybersio-platform-shared';

function ProtectedRoutes({ allowedRoles, children }) {
  const { user_info, loading, isAuthenticated } = useUser();
  const userRoles = user_info?.roles || [];
  const hasAccess = allowedRoles.some((role) => userRoles.includes(role));

  if (loading) {
    return <Loader />;
  }
  return (
    <div>
        {hasAccess ? children : <NotFound />}
    </div>
  )
}

export default ProtectedRoutes