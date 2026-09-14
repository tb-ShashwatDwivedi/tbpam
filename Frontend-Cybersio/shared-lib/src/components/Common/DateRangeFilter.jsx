import React from "react";

const DateRangeFilter = ({ dateRange, setDateRange, size = "md" }) => {
  const handleStartDateChange = (e) => {
    const newStart = e.target.value;
    setDateRange({ ...dateRange, startDate: newStart });

    if (dateRange.endDate && newStart > dateRange.endDate) {
      setDateRange({ ...dateRange, endDate: newStart });
    }
  };

  const handleEndDateChange = (e) => {
    const newEnd = e.target.value;
    setDateRange({ ...dateRange, endDate: newEnd });

    if (dateRange.startDate && newEnd < dateRange.startDate) {
      setDateRange({ ...dateRange, startDate: newEnd });
    }
  };
  const sizeClasses = {
    sm: "px-3 py-2 text-sm min-h-[36px]",
    md: "px-4 py-3 text-base min-h-[44px]",
    lg: "px-4 py-4 text-lg min-h-[52px]",
  };

  const inputClasses = `
    w-full rounded-lg border transition-all duration-200 ease-in-out
    ${sizeClasses[size]}
    border-gray-300 dark:border-gray-800 
    bg-white dark:bg-gray-900 
    focus:border-blue-500 dark:focus:border-blue-400 
    focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20
    text-gray-900 dark:text-white 
    placeholder-gray-500 dark:placeholder-gray-900
    hover:border-gray-400 dark:hover:border-gray-900
    focus:outline-none shadow-sm
  `.trim().replace(/\s+/g, " ");

  return (
    <div className="flex items-end gap-4 w-1/2">
      {/* Start Date */}
      <div className="space-y-2 w-full">
        <input
          type="date"
          value={dateRange.startDate}
          onChange={handleStartDateChange}
          max={dateRange.endDate || undefined}
          className={inputClasses}
        />
      </div>

      <span className="mb-2 text-gray-500 dark:text-gray-400">to</span>

      {/* End Date */}
      <div className="space-y-2 w-full">
        <input
          type="date"
          value={dateRange.endDate}
          onChange={handleEndDateChange}
          min={dateRange.startDate || undefined}
          className={inputClasses}
        />
      </div>
    </div>
  );
};

export default DateRangeFilter;
