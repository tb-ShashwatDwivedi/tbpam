const CheckboxField = ({ 
  label, 
  checked, 
  onChange, 
  helpText = '' 
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 w-4 h-4 text-blue-600 bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-700 rounded focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex-1">
          <label className="text-sm font-medium text-gray-700 dark:text-white cursor-pointer">
            {label}
          </label>
          {helpText && (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{helpText}</p>
          )}
        </div>
      </div>
    </div>
  )
}

export default CheckboxField


