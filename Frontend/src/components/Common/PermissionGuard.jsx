import React from 'react';
import { useUserPermissions } from '../../hooks/useUserPermissions';

const PermissionGuard = ({ 
  children, 
  permission, 
  permissions, 
  requireAll = false,
  fallback = null,
  loading = null 
}) => {
  const { 
    hasPermission, 
    hasAnyPermission, 
    hasAllPermissions, 
    loading: permissionsLoading 
  } = useUserPermissions();

  if (permissionsLoading) {
    return loading;
  }

  let hasAccess = false;

  if (permission) {
    hasAccess = hasPermission(permission);
  } else if (permissions && permissions.length > 0) {
    hasAccess = requireAll 
      ? hasAllPermissions(permissions) 
      : hasAnyPermission(permissions);
  } else {
    hasAccess = true;
  }

  if (!hasAccess) {
    return fallback;
  }

  return <>{children}</>;
};

export default PermissionGuard;
