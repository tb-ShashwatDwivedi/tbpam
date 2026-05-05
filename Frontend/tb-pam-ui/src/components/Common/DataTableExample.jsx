import React from 'react';
import DataTable from './DataTable';
import StatusBadge from './StatusBadge';
import { Edit, Trash2, Eye } from 'lucide-react';

// Example usage of the new paginated DataTable
export default function DataTableExample() {
  // Sample data - in real use, this would come from props or API
  const sampleData = Array.from({ length: 127 }, (_, index) => ({
    id: index + 1,
    name: `Asset ${index + 1}`,
    type: ['Server', 'Workstation', 'Mobile', 'IoT'][index % 4],
    status: ['Active', 'Inactive', 'Maintenance', 'Error'][index % 4],
    lastSeen: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
    owner: `User ${Math.floor(index / 10) + 1}`,
    location: ['Building A', 'Building B', 'Remote', 'Data Center'][index % 4]
  }));

  const columns = [
    {
      key: 'name',
      label: 'Asset Name',
      sortable: true
    },
    {
      key: 'type',
      label: 'Type',
      sortable: true
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (value) => <StatusBadge status={value} />
    },
    {
      key: 'owner',
      label: 'Owner',
      sortable: true
    },
    {
      key: 'location',
      label: 'Location',
      sortable: true
    },
    {
      key: 'lastSeen',
      label: 'Last Seen',
      sortable: true,
      render: (value) => new Date(value).toLocaleDateString()
    }
  ];

  const handleRowClick = (item) => {
    console.log('Row clicked:', item);
  };

  const renderActions = (item) => (
    <div className="flex space-x-2">
      <button
        onClick={(e) => {
          e.stopPropagation();
          console.log('View:', item);
        }}
        className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
        title="View Details"
      >
        <Eye className="h-4 w-4" />
      </button>
      <button
        onClick={(e) => {
          e.stopPropagation();
          console.log('Edit:', item);
        }}
        className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
        title="Edit"
      >
        <Edit className="h-4 w-4" />
      </button>
      <button
        onClick={(e) => {
          e.stopPropagation();
          console.log('Delete:', item);
        }}
        className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 transition-colors"
        title="Delete"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
          Paginated DataTable Example
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          This table shows {sampleData.length} items with pagination, search, and sorting.
        </p>
      </div>

      {/* Example 1: Full-featured table */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Full-Featured Table
        </h3>
        <DataTable
          data={sampleData}
          columns={columns}
          searchable={true}
          searchKey="name"
          onRowClick={handleRowClick}
          actions={renderActions}
          paginated={true}
          pageSize={10}
          pageSizeOptions={[5, 10, 25, 50]}
          showPageSizeSelector={true}
          showFirstLast={true}
          showInfo={true}
        />
      </div>

      {/* Example 2: Simple table without pagination */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Simple Table (No Pagination)
        </h3>
        <DataTable
          data={sampleData.slice(0, 5)}
          columns={columns.slice(0, 4)}
          searchable={false}
          paginated={false}
        />
      </div>

      {/* Example 3: Compact table with smaller page sizes */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Compact Table
        </h3>
        <DataTable
          data={sampleData}
          columns={columns.slice(0, 3)}
          searchable={true}
          searchKey="name"
          paginated={true}
          pageSize={5}
          pageSizeOptions={[5, 10, 15]}
          showFirstLast={false}
        />
      </div>
    </div>
  );
}

// Usage examples for different scenarios:

/*
// Basic usage - minimal props
<DataTable
  data={yourData}
  columns={yourColumns}
/>

// With search and pagination
<DataTable
  data={yourData}
  columns={yourColumns}
  searchable={true}
  searchKey="name"
  paginated={true}
  pageSize={25}
/>

// Fully customized
<DataTable
  data={yourData}
  columns={yourColumns}
  searchable={true}
  searchKey="name"
  onRowClick={handleRowClick}
  actions={renderActions}
  paginated={true}
  pageSize={10}
  pageSizeOptions={[10, 25, 50, 100]}
  showPageSizeSelector={true}
  showFirstLast={true}
  showInfo={true}
/>

// Without pagination (for small datasets)
<DataTable
  data={smallDataset}
  columns={yourColumns}
  paginated={false}
/>
*/ 