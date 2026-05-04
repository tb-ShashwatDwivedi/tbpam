const STYLES = {
  success: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  failed: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  partial: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  running: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  online: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  offline: 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400',
};

const LABELS = {
  success: 'Success',
  failed: 'Failed',
  partial: 'Partial',
  running: 'Running',
  online: 'Online',
  offline: 'Offline',
};

const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold ${STYLES[status] || 'bg-gray-100 text-gray-600'}`}>
    <span className={`w-1.5 h-1.5 rounded-full ${status === 'running' ? 'animate-pulse bg-blue-500' : 'bg-current'}`} />
    {LABELS[status] || status}
  </span>
);

export default StatusBadge;
