const StatCard = ({ label, value, active, onClick, accent }) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-xl border p-4 text-left transition-all w-full ${
      active
        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-500'
        : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600'
    }`}
  >
    <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
      {label}
    </p>
    <p className={`mt-1 text-2xl font-bold ${accent || 'text-gray-900 dark:text-white'}`}>
      {value}
    </p>
  </button>
);

export const REQUEST_STATUS_FILTER_ALL = 'all';
export const REQUEST_STATUS_FILTER_PENDING = 'pending';
export const REQUEST_STATUS_FILTER_APPROVED = 'approved';
export const REQUEST_STATUS_FILTER_REJECTED = 'rejected';
export const REQUEST_STATUS_FILTER_HOLD = 'hold';

export const RequestStatsCards = ({ stats, statusFilter, onFilterChange }) => (
  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
    <StatCard
      label="Total Requests"
      value={stats.total}
      active={statusFilter === REQUEST_STATUS_FILTER_ALL}
      onClick={() => onFilterChange(REQUEST_STATUS_FILTER_ALL)}
    />
    <StatCard
      label="Pending"
      value={stats.pending}
      active={statusFilter === REQUEST_STATUS_FILTER_PENDING}
      onClick={() => onFilterChange(REQUEST_STATUS_FILTER_PENDING)}
      accent="text-yellow-600 dark:text-yellow-400"
    />
    <StatCard
      label="Approved"
      value={stats.approved}
      active={statusFilter === REQUEST_STATUS_FILTER_APPROVED}
      onClick={() => onFilterChange(REQUEST_STATUS_FILTER_APPROVED)}
      accent="text-green-600 dark:text-green-400"
    />
    <StatCard
      label="Rejected"
      value={stats.rejected}
      active={statusFilter === REQUEST_STATUS_FILTER_REJECTED}
      onClick={() => onFilterChange(REQUEST_STATUS_FILTER_REJECTED)}
      accent="text-red-600 dark:text-red-400"
    />
    <StatCard
      label="On Hold"
      value={stats.hold}
      active={statusFilter === REQUEST_STATUS_FILTER_HOLD}
      onClick={() => onFilterChange(REQUEST_STATUS_FILTER_HOLD)}
      accent="text-orange-600 dark:text-orange-400"
    />
  </div>
);

export const AssetStatsCards = ({ stats, statusFilter, onFilterChange }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
    <StatCard
      label="Total Assets"
      value={stats.total}
      active={statusFilter === 'all'}
      onClick={() => onFilterChange('all')}
    />
    <StatCard
      label="Available"
      value={stats.available}
      active={statusFilter === 'available'}
      onClick={() => onFilterChange('available')}
      accent="text-blue-600 dark:text-blue-400"
    />
    <StatCard
      label="Pending"
      value={stats.pending}
      active={statusFilter === 'pending'}
      onClick={() => onFilterChange('pending')}
      accent="text-yellow-600 dark:text-yellow-400"
    />
    <StatCard
      label="Approved"
      value={stats.approved}
      active={statusFilter === 'approved'}
      onClick={() => onFilterChange('approved')}
      accent="text-green-600 dark:text-green-400"
    />
  </div>
);
