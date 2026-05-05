const TYPE_STYLES = {
  Bash: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  Python: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  PowerShell: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  Ruby: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
};

const ScriptTypeBadge = ({ type }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${TYPE_STYLES[type] || 'bg-gray-100 text-gray-600'}`}>
    {type}
  </span>
);

export default ScriptTypeBadge;
