import React from "react";

const DateRangeFilter = ({ dateRange, setDateRange, size = "md" }) => {
  const sizeClasses = {
    sm: "px-3 py-2 text-sm min-h-[36px]",
    md: "px-4 py-3 text-base min-h-[44px]",
    lg: "px-4 py-4 text-lg min-h-[52px]",
  };

  const inputClasses = `
    w-full rounded-lg border transition-all duration-200
    ${sizeClasses[size]}
    border-gray-300 dark:border-gray-800
    bg-white dark:bg-gray-900
    text-gray-900 dark:text-white
    focus:border-blue-500 dark:focus:border-blue-400
    focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20
    hover:border-gray-400 dark:hover:border-gray-700
    focus:outline-none shadow-sm
    [color-scheme:dark]
  `.trim().replace(/\s+/g, " ");

  const handleChange = (key) => (e) => {
    const value = e.target.value;

    setDateRange((prev) => {
      if (key === "startDate" && prev.endDate && value > prev.endDate) {
        return { startDate: value, endDate: value };
      }

      if (key === "endDate" && prev.startDate && value < prev.startDate) {
        return { startDate: value, endDate: value };
      }

      return { ...prev, [key]: value };
    });
  };

  return (
    <div className="flex items-end gap-4 w-full">
      {/* Start Date */}
      <div className="space-y-2 w-full">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          Start Date
        </label>
        <input
          type="date"
          value={dateRange.startDate}
          onChange={handleChange("startDate")}
          max={dateRange.endDate || undefined}
          className={inputClasses}
        />
      </div>

      <span className="mb-2 text-gray-700 dark:text-gray-300">to</span>

      {/* End Date */}
      <div className="space-y-2 w-full">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          End Date
        </label>
        <input
          type="date"
          value={dateRange.endDate}
          onChange={handleChange("endDate")}
          min={dateRange.startDate || undefined}
          className={inputClasses}
        />
      </div>
    </div>
  );
};

export default DateRangeFilter;
