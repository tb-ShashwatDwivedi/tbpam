import { useState, useEffect } from 'react';
import { getUserSystemPermissionsFromStorage } from '../utils/userPermissions';
import { SYSTEM_PERMISSIONS } from '../constants/constants';
import { ADMINISTER_KEYS, AUDIT_KEYS } from '../utils/navPermissions';

/**
 * The stored permission list holds the CyberSIO IAM keys (`tbpam.*`). The
 * admin/audit system permissions are recognised under every key spelling so
 * `hasPermission('ADMINISTER')` keeps working.
 */
const ADMINISTER_CODES = new Set([...ADMINISTER_KEYS, SYSTEM_PERMISSIONS.ADMINISTER]);
const AUDIT_CODES = new Set([...AUDIT_KEYS, SYSTEM_PERMISSIONS.AUDIT]);

/** The stored keys that satisfy a requested permission, or null for a plain key. */
const satisfiedBy = (requested) => {
  if (ADMINISTER_CODES.has(requested)) return ADMINISTER_CODES;
  if (AUDIT_CODES.has(requested)) return AUDIT_CODES;
  return null;
};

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
    const codes = satisfiedBy(permission);
    if (codes) return permissions.some((held) => codes.has(held));
    return permissions.includes(permission);
  };


  const hasAnyPermission = (permissionList) => {
    return permissionList.some(permission => hasPermission(permission));
  };

  const hasAllPermissions = (permissionList) => {
    return permissionList.every(permission => hasPermission(permission));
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
