import {
  ANOMALY_SEVERITY_OPTIONS,
  ANOMALY_STATUS_OPTIONS,
} from './anomalyTriageUtils'

const FilterGroup = ({ label, options, value, onChange }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mr-0.5">
      {label}
    </span>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        onClick={() => onChange(option.value)}
        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize transition-colors ${
          value === option.value
            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-500'
            : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-slate-600'
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
)

export const AnomalyFilterChips = ({
  severityFilter,
  statusFilter,
  onSeverityChange,
  onStatusChange,
}) => (
  <div className="flex flex-row sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-6">
    <FilterGroup
      label="Severity"
      options={ANOMALY_SEVERITY_OPTIONS}
      value={severityFilter}
      onChange={onSeverityChange}
    />
    <FilterGroup
      label="Status"
      options={ANOMALY_STATUS_OPTIONS}
      value={statusFilter}
      onChange={onStatusChange}
    />
  </div>
)
