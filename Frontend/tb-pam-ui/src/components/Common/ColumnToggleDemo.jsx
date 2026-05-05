import React from 'react';
import DataTable from './DataTable';

// Sample data for demonstration
const sampleAssets = [
  {
    id: 1,
    name: 'Server-01',
    type: 'IT',
    criticality: 'High',
    owner: 'John Doe',
    status: 'Online',
    operatingSystem: 'Ubuntu 20.04',
    source: 'AD',
    ipAddress: '192.168.1.10'
  },
  {
    id: 2,
    name: 'Workstation-05',
    type: 'IT',
    criticality: 'Medium',
    owner: 'Jane Smith',
    status: 'Online',
    operatingSystem: 'Windows 11',
    source: 'Manual',
    ipAddress: '192.168.1.15'
  },
  {
    id: 3,
    name: 'Database-Server',
    type: 'IT',
    criticality: 'Critical',
    owner: 'Admin Team',
    status: 'Online',
    operatingSystem: 'CentOS 8',
    source: 'AD',
    ipAddress: '192.168.1.20'
  }
];

const columns = [
  { key: 'name', label: 'Asset Name', sortable: true },
  { key: 'type', label: 'Type', sortable: true },
  { key: 'criticality', label: 'Criticality', sortable: true },
  { key: 'owner', label: 'Owner', sortable: true },
  { key: 'status', label: 'Status', sortable: true },
  { key: 'operatingSystem', label: 'Operating System', sortable: true },
  { key: 'source', label: 'Source', sortable: true },
  { key: 'ipAddress', label: 'IP Address', sortable: true }
];

export default function ColumnToggleDemo() {
  return (
    <div className="space-y-8 p-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
          Column Toggle Feature Demo
        </h2>
        <p className="text-gray-600 dark:text-gray-400 mb-6">
          This demonstrates the new column visibility toggle feature. Click the "Columns" button to show/hide columns.
        </p>
      </div>

      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3">
            🎯 Basic Table with Column Toggle
          </h3>
          <DataTable
            data={sampleAssets}
            columns={columns}
            searchable
            searchKey="name"
            tableId="demo-basic-table"
            actions={(item) => (
              <div className="flex space-x-2">
                <button className="text-blue-600 hover:text-blue-800 text-sm">Edit</button>
                <button className="text-red-600 hover:text-red-800 text-sm">Delete</button>
              </div>
            )}
          />
        </div>

        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3">
            📊 Table Without Pagination (Column Toggle Enabled)
          </h3>
          <DataTable
            data={sampleAssets}
            columns={columns}
            searchable
            searchKey="name"
            paginated={false}
            tableId="demo-no-pagination"
          />
        </div>

        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3">
            🔒 Table Without Column Toggle (Traditional View)
          </h3>
          <DataTable
            data={sampleAssets}
            columns={columns}
            searchable
            searchKey="name"
            enableColumnToggle={false}
            tableId="demo-no-toggle"
          />
        </div>
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-6">
        <h4 className="text-lg font-semibold text-blue-900 dark:text-blue-100 mb-3">
          ✨ Feature Highlights
        </h4>
        <ul className="space-y-2 text-blue-800 dark:text-blue-200">
          <li className="flex items-start space-x-2">
            <span>🎛️</span>
            <span><strong>Column Toggle Button:</strong> Shows current visible columns count (e.g., "5/8")</span>
          </li>
          <li className="flex items-start space-x-2">
            <span>👁️</span>
            <span><strong>Visual Indicators:</strong> Eye icons show which columns are visible/hidden</span>
          </li>
          <li className="flex items-start space-x-2">
            <span>💾</span>
            <span><strong>Persistent Settings:</strong> Column preferences are saved per table in localStorage</span>
          </li>
          <li className="flex items-start space-x-2">
            <span>⚡</span>
            <span><strong>Quick Actions:</strong> "Show All" and "Hide All" buttons for bulk operations</span>
          </li>
          <li className="flex items-start space-x-2">
            <span>🎨</span>
            <span><strong>Smart Layout:</strong> Actions column always maintains proper width</span>
          </li>
          <li className="flex items-start space-x-2">
            <span>🔄</span>
            <span><strong>Flexible Integration:</strong> Can be enabled/disabled per table instance</span>
          </li>
        </ul>
      </div>
    </div>
  );
} 