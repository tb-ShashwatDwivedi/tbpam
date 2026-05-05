import React, { useState, useEffect } from "react";
import { Search } from "lucide-react";

const DebouncedSearchBox = ({
    setSearchQuery,
    placeholder = "Search...",
    size = "md",
    disabled = false,
    className = "",
    searchableFields = []
  }) => {
    const [search, setSearch] = useState("");
  
    useEffect(() => {
      const timer = setTimeout(() => {
        setSearchQuery(search);
      }, 1000);
      return () => clearTimeout(timer);
    }, [search]);
  
    const sizeClasses = {
      sm: "text-sm h-10 px-3",
      md: "text-base h-10 px-4",
      lg: "text-lg h-12 px-4",
    };
  
    return (
      <div className="w-full max-w-md">
        <div
          className={`flex items-center rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm ${className}`}
        >
          <input
            type="text"
            placeholder={placeholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={disabled}
            className={`flex-1 bg-transparent border-none outline-none placeholder-gray-700 dark:placeholder-gray-300 ${sizeClasses[size]} ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
          />
          <div className="flex items-center px-3">
            <Search className="h-5 w-5 text-gray-700 dark:text-gray-300" />
          </div>
        </div>
  
        {searchableFields.length > 0 && (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Search by {searchableFields.join(", ")}
          </p>
        )}
      </div>
    );
  };

export default DebouncedSearchBox;
