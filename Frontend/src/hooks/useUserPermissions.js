import { useState, useEffect } from 'react';
import { getUserSystemPermissionsFromStorage } from '../utils/userPermissions';
import { SYSTEM_PERMISSIONS } from '../constants/constants';

export const useUserPermissions = () => {
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadPermissions = () => {
      try {
        const userPermissions = getUserSystemPermissionsFromStorage();
        setPermissions(userPermissions || []);
      } catch (error) {
        console.error('Error loading permissions:', error);
        setPermissions([]);
      } finally {
        setLoading(false);
      }
    };

    loadPermissions();

    const handleStorageChange = (e) => {
      if (e.key === 'userSystemPermissions' && e.storageArea === sessionStorage) {
        loadPermissions();
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const hasPermission = (permission) => {
    return permissions.includes(permission);
  };

  const hasAnyPermission = (permissionList) => {
    return permissionList.some(permission => permissions.includes(permission));
  };

  const hasAllPermissions = (permissionList) => {
    return permissionList.every(permission => permissions.includes(permission));
  };

  const hasAuditPermission = () => {
    return hasPermission(SYSTEM_PERMISSIONS.AUDIT);
  };

  const hasAdministerPermission = () => {
    return hasPermission(SYSTEM_PERMISSIONS.ADMINISTER);
  };

  const isBasicUser = () => {
    return !hasAuditPermission() && !hasAdministerPermission();
  };

  return {
    permissions,
    loading,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    hasAuditPermission,
    hasAdministerPermission,
    isBasicUser,
  };
};
