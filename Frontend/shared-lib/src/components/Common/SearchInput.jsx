import React from "react";
import { Search, X } from "lucide-react";

const SearchInput = React.forwardRef(
  (
    {
      placeholder = "Search...",
      value,
      onChange,
      onClear,
      className = "",
      size = "md",
      showClearButton = true,
      disabled = false,
      ...props
    },
    ref
  ) => {
    const sizeClasses = {
      sm: "pr-3 py-2 text-sm min-h-[36px] pl-10",
      md: "pr-4 py-3 text-base min-h-[44px] pl-12",
      lg: "pr-4 py-4 text-lg min-h-[52px] pl-14",
    };

    const iconSizeClasses = {
      sm: "h-4 w-4",
      md: "h-5 w-5",
      lg: "h-6 w-6",
    };

    const iconPositionClasses = {
      sm: "left-3",
      md: "left-3",
      lg: "left-4",
    };

    const searchClasses = `
    w-full rounded-lg border transition-all duration-200 ease-in-out
    ${sizeClasses[size]}
    ${showClearButton && value ? "pr-12" : "pr-4"}
    ${
      disabled
        ? "opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950 border-gray-200 dark:border-gray-800"
        : "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-700"
    }
    text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400
    focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20
    focus:border-blue-500 dark:focus:border-blue-400 shadow-sm
    ${className}
  `
      .trim()
      .replace(/\s+/g, " ");

    const handleClear = () => {
      if (onClear) {
        onClear();
      } else if (onChange) {
        onChange({ target: { value: "" } });
      }
    };

    return (
      <div className="relative">
        <div
          className={`absolute inset-y-0 ${iconPositionClasses[size]} flex items-center pointer-events-none`}
        >
          <Search
            className={`${iconSizeClasses[size]} text-gray-400 dark:text-gray-500`}
          />
        </div>

        <input
          ref={ref}
          type="text"
          placeholder={placeholder}
          value={value !== null && value !== undefined ? value : ""}
          onChange={onChange}
          disabled={disabled}
          tabIndex={0}
          className={searchClasses}
          {...props}
        />

        {showClearButton && value && value !== "" && !disabled && (
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
            <button
              type="button"
              onClick={handleClear}
              className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-600"
              title="Clear search"
            >
              <X className={iconSizeClasses[size]} />
            </button>
          </div>
        )}
      </div>
    );
  }
);

SearchInput.displayName = "SearchInput";

export default SearchInput;
