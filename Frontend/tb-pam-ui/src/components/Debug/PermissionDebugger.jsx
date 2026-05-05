import React, { useEffect, useState } from 'react';
import { getUserSystemPermissionsFromStorage } from '../../utils/userPermissions';
import { SYSTEM_PERMISSIONS } from '../../constants/constants';

const PermissionDebugger = () => {
  const [permissions, setPermissions] = useState([]);

  useEffect(() => {
    const loadPermissions = () => {
      const userPermissions = getUserSystemPermissionsFromStorage();
      setPermissions(userPermissions);
    };

    loadPermissions();
    
    const interval = setInterval(loadPermissions, 5000);
    
    return () => clearInterval(interval);
  }, []);

  const hasPermission = (permission) => {
    return permissions.includes(permission);
  };

  const getVisibleModules = () => {
    const hasAudit = hasPermission(SYSTEM_PERMISSIONS.AUDIT);
    const hasAdminister = hasPermission(SYSTEM_PERMISSIONS.ADMINISTER);

    const modules = ['Dashboard'];

    if (hasAdminister) {
      modules.push(
        'User Management',
        'Discovery',
        'Vault Credentials',
        'Access Control',
        'Threat Analysis',
        'Integration'
      );
    }

    if (hasAudit) {
      modules.push('Session', 'Audit Logs');
    }

    if (!hasAudit && !hasAdminister) {
      modules.push('Workbench');
    }

    return modules;
  };

  return (
    <div className="p-6 bg-white dark:bg-gray-800 rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4 text-gray-900 dark:text-white">
        Permission Debugger
      </h2>
      
      <div className="mb-6">
        <h3 className="text-lg font-semibold mb-2 text-gray-800 dark:text-gray-200">
          Current System Permissions:
        </h3>
        {permissions.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {permissions.map((permission) => (
              <span
                key={permission}
                className="px-3 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded-full text-sm font-medium"
              >
                {permission}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 dark:text-gray-400">
            No permissions loaded
          </p>
        )}
      </div>

      <div className="mb-6">
        <h3 className="text-lg font-semibold mb-2 text-gray-800 dark:text-gray-200">
          Permission Flags:
        </h3>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full ${
                hasPermission(SYSTEM_PERMISSIONS.AUDIT)
                  ? 'bg-green-500'
                  : 'bg-red-500'
              }`}
            />
            <span className="text-gray-700 dark:text-gray-300">
              Has AUDIT Permission
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full ${
                hasPermission(SYSTEM_PERMISSIONS.ADMINISTER)
                  ? 'bg-green-500'
                  : 'bg-red-500'
              }`}
            />
            <span className="text-gray-700 dark:text-gray-300">
              Has ADMINISTER Permission
            </span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold mb-2 text-gray-800 dark:text-gray-200">
          Visible Modules:
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {getVisibleModules().map((module) => (
            <div
              key={module}
              className="p-2 bg-gray-100 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300"
            >
              {module}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded border border-yellow-200 dark:border-yellow-800">
        <p className="text-sm text-yellow-800 dark:text-yellow-200">
          <strong>Note:</strong> This is a debug component. Remove it from
          production builds. Permissions are cached and refresh automatically.
        </p>
      </div>
    </div>
  );
};

export default PermissionDebugger;
