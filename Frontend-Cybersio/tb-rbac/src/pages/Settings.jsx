import React from 'react';
import { LinearAccordion } from '@tb/cybersio-platform-shared';
import UserManagement from './UserManagement';
import RolesManagement from './RolesManagement';

export default function Settings() {
  const allOptions = [
    {
      id: 1,
      key: 'user-management',
      label: 'Users',
      component: () => <UserManagement />
    },
    {
      id: 2,
      key: 'roles-management',
      label: 'Roles',
      component: () => <RolesManagement />
    }
  ];

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 sm:space-y-6 overflow-x-hidden">
      <LinearAccordion allOptions={allOptions} />
    </div>
  );
}
