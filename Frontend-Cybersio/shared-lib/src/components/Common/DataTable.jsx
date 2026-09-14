import React, { useState, useRef, useEffect, useCallback } from "react";
import { ChevronUp, ChevronDown, Filter, Eye, EyeOff } from "lucide-react";
import SearchInput from "./SearchInput";
import Pagination, { usePagination } from "./Pagination";
import { usePaginationKeyboard } from "../../hooks/usePaginationKeyboard";

export default function DataTable({
  data = [],
  columns = [],
  searchable = false,
  searchKey,
  searchPlaceholder = "Search...",
  onRowClick,
  actions,
  // Row selection props
  selectable = false,
  selectionKey = "id",
  selectedRowIds: controlledSelectedRowIds,
  onSelectionChange,
  // Pagination props
  paginated = true,
  pageSize = 10,
  pageSizeOptions = [5, 10, 25, 50, 100],
  currentPage = 1,
  totalRows = 0,
  totalPages = 1,
  onPageChange,
  onPageSizeChange,
  showPageSizeSelector = true,
  showFirstLast = true,
  showInfo = true,
  // Column visibility props
  enableColumnToggle = true,
  tableId = "default-table",
  // Search props
  onSearch = null,
  // Display props
  wrapCells = false,
  scrollable = true,
}) {
  // Validate columns prop
  if (!Array.isArray(columns)) {
    console.error("DataTable: columns prop must be an array");
    return (
      <div className="p-6 text-center text-red-600">
        Error: Invalid columns configuration
      </div>
    );
  }

  // Validate each column has required properties
  const validColumns = columns.filter((col, index) => {
    if (!col || typeof col !== "object") {
      console.warn(`DataTable: Invalid column at index ${index}:`, col);
      return false;
    }
    if (!col.key && !col.label) {
      console.warn(
        `DataTable: Column at index ${index} missing both key and label:`,
        col
      );
      return false;
    }
    return true;
  });

  if (validColumns.length === 0) {
    console.error("DataTable: No valid columns found");
    return (
      <div className="p-6 text-center text-red-600">
        Error: No valid columns configured
      </div>
    );
  }
  const [sortKey, setSortKey] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [uncontrolledSelectedRowIds, setUncontrolledSelectedRowIds] = useState(
    () => new Set()
  );
  const selectedRowIds = controlledSelectedRowIds
    ? new Set(controlledSelectedRowIds)
    : uncontrolledSelectedRowIds;

  // Column visibility state
  const [visibleColumns, setVisibleColumns] = useState(() => {
    if (enableColumnToggle) {
      const saved = localStorage.getItem(`${tableId}-visible-columns`);
      if (saved) {
        try {
          const parsedColumns = JSON.parse(saved);
          // Ensure all current columns are in the saved state
          const columnKeys = validColumns.map(
            (col, index) => col?.key || `col-${index}`
          );
          const hasAllColumns = columnKeys.every((key) => key in parsedColumns);
          if (hasAllColumns) {
            return parsedColumns;
          }
        } catch (e) {
          console.warn("Failed to parse saved column visibility:", e);
        }
      }
    }
    // Default: all columns visible
    return validColumns.reduce(
      (acc, col, index) => ({
        ...acc,
        [col?.key || `col-${index}`]: true,
      }),
      {}
    );
  });

  const [isColumnFilterOpen, setIsColumnFilterOpen] = useState(false);
  const filterRef = useRef(null);

  // Debounce search term to avoid excessive filtering/API calls
  useEffect(() => {
    const timerId = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);

      // If onSearch is provided, call it with the new search term
      if (onSearch && searchable) {
        onSearch(searchTerm);
      }
    }, 500);

    return () => clearTimeout(timerId);
  }, [searchTerm, onSearch, searchable]);

  // Save column visibility to localStorage
  useEffect(() => {
    if (enableColumnToggle) {
      localStorage.setItem(
        `${tableId}-visible-columns`,
        JSON.stringify(visibleColumns)
      );
    }
  }, [visibleColumns, enableColumnToggle, tableId]);

  // Close filter dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (filterRef.current && !filterRef.current.contains(event.target)) {
        setIsColumnFilterOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  // Selection helpers
  const emitSelectionChange = (nextSet) => {
    onSelectionChange?.(Array.from(nextSet));
  };

  const toggleSelectOne = (row) => {
    if (!selectable) return;
    const key = row?.[selectionKey];
    if (key === undefined || key === null) return;
    const next = new Set(selectedRowIds);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    if (controlledSelectedRowIds) {
      emitSelectionChange(next);
    } else {
      setUncontrolledSelectedRowIds(next);
      emitSelectionChange(next);
    }
  };

  const toggleSelectAll = (rows) => {
    if (!selectable) return;
    const currentPageKeys = rows
      .map((r) => r?.[selectionKey])
      .filter((v) => v !== undefined && v !== null);
    const allSelected = currentPageKeys.every((k) => selectedRowIds.has(k));
    const next = new Set(selectedRowIds);
    if (allSelected) {
      currentPageKeys.forEach((k) => next.delete(k));
    } else {
      currentPageKeys.forEach((k) => next.add(k));
    }
    if (controlledSelectedRowIds) {
      emitSelectionChange(next);
    } else {
      setUncontrolledSelectedRowIds(next);
      emitSelectionChange(next);
    }
  };

  // Column visibility functions
  const toggleColumnVisibility = (columnKey) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [columnKey]: !prev[columnKey],
    }));
  };

  const showAllColumns = () => {
    setVisibleColumns(
      validColumns.reduce((acc, col) => ({ ...acc, [col.key]: true }), {})
    );
  };

  const hideAllColumns = () => {
    setVisibleColumns(
      validColumns.reduce((acc, col) => ({ ...acc, [col.key]: false }), {})
    );
  };

  // Filter columns based on visibility and validate column structure
  const displayColumns = columns.filter((col, index) => {
    // Skip columns without valid keys
    if (!col || typeof col !== "object") {
      console.warn(`Invalid column at index ${index}:`, col);
      return false;
    }

    const columnKey = col.key || `col-${index}`;

    // Ensure column has required properties
    if (!col.label) {
      console.warn(`Column at index ${index} missing label:`, col);
      return false;
    }

    return visibleColumns[columnKey];
  });

  const showActions = Boolean(actions) && displayColumns.length > 0;

  // Filter data based on search (only for client-side search)
  const filteredData =
    searchable && searchKey && debouncedSearchTerm && !onSearch
      ? data.filter((item) => {
          const keys = Array.isArray(searchKey) ? searchKey : [searchKey];
          const haystack = keys
            .map((k) => String((item && item[k]) ?? ""))
            .join(" ")
            .toLowerCase();
          return haystack.includes(debouncedSearchTerm.toLowerCase());
        })
      : data;

  // Sort the filtered data
  const sortedData = sortKey
    ? [...filteredData].sort((a, b) => {
        const aVal = a[sortKey];
        const bVal = b[sortKey];
        const aStr = String(aVal || "");
        const bStr = String(bVal || "");
        const comparison = aStr.localeCompare(bStr);
        return sortDirection === "asc" ? comparison : -comparison;
      })
    : filteredData;

  // Create pagination object for external pagination
  const pagination = {
    currentPage,
    totalPages,
    totalItems: totalRows,
    pageSize,
    onPageChange,
    onPageSizeChange,
  };

  // Determine which data to display
  // For server-side search and pagination, use data directly
  // For client-side search or sorting, use the filtered and sorted data
  const isServerPaginated = paginated && onPageChange;
  const isServerSearched = !!onSearch;

  // If we have server pagination but client-side search, use filteredData
  // Otherwise for full server-side handling, use data directly
  const displayData =
    isServerPaginated && !isServerSearched && debouncedSearchTerm
      ? sortedData // Client-side search with server pagination
      : isServerPaginated
      ? data // Full server-side handling
      : sortedData; // Client-side everything

  // Handle search input change
  const handleSearchChange = useCallback(
    (e) => {
      const newSearchTerm = e.target.value;
      setSearchTerm(newSearchTerm);

      // If using server-side pagination, reset to page 1 when search changes
      if (isServerPaginated && onPageChange && !onSearch) {
        onPageChange(1);
      }
    },
    [isServerPaginated, onPageChange, onSearch]
  );

  // Add keyboard navigation for pagination
  const tableRef = useRef(null);
  const { shortcuts } = usePaginationKeyboard(
    pagination,
    paginated && sortedData.length > 0
  );

  return (
    <div
      className="shadow-sm rounded-lg border border-blue-200 dark:border-blue-800 
             bg-gradient-to-r from-blue-50 to-indigo-50 
             dark:from-blue-950/40 dark:to-indigo-950/40 overflow-hidden min-w-0"
    >
      {((searchable && searchKey) || enableColumnToggle) && (
        <div className="relative z-20 p-4 sm:p-6 border-b border-gray-200 dark:border-gray-800 overflow-visible">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            {searchable && searchKey && (
              <div className="flex-1 min-w-[12rem]">
                <SearchInput
                  placeholder={
                    searchPlaceholder ||
                    `Search ${
                      Array.isArray(searchKey)
                        ? searchKey.join(", ")
                        : searchKey
                    }...`
                  }
                  value={searchTerm}
                  onChange={handleSearchChange}
                  onClear={() => {
                    setSearchTerm("");
                    if (onSearch) {
                      onSearch("");
                    }
                  }}
                  size="md"
                />
              </div>
            )}

            {enableColumnToggle && (
              <div className="relative shrink-0" ref={filterRef}>
                <button
                  onClick={() => setIsColumnFilterOpen(!isColumnFilterOpen)}
                  className="flex items-center space-x-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors text-sm font-medium text-gray-700 dark:text-gray-200"
                  title="Column Visibility"
                >
                  <Filter className="h-4 w-4" />
                  <span>Columns</span>
                  <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full">
                    {displayColumns.length}/{validColumns.length}
                  </span>
                </button>

                {isColumnFilterOpen && (
                  <div
                    className={`absolute ${
                      searchable ? "right-0" : "left-0"
                    } top-full mt-2 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg max-h-80 overflow-y-auto z-50`}
                  >
                    <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                      <div className="flex items-center justify-between space-x-4 mb-3">
                        <h3 className="text-sm font-medium whitespace-nowrap text-gray-900 dark:text-gray-100">
                          Column Visibility
                        </h3>
                        <div className="flex space-x-2">
                          <button
                            onClick={showAllColumns}
                            className="text-xs px-2 py-1 whitespace-nowrap bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                          >
                            Show All
                          </button>
                          <button
                            onClick={hideAllColumns}
                            className="text-xs px-2 py-1 whitespace-nowrap bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-400 rounded hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                          >
                            Hide All
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {validColumns.map((column, index) => {
                          const columnKey = column?.key || `col-${index}`;
                          return (
                            <label
                              key={columnKey}
                              className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 p-2 rounded"
                            >
                              <input
                                type="checkbox"
                                checked={visibleColumns[columnKey] || false}
                                onChange={() =>
                                  toggleColumnVisibility(columnKey)
                                }
                                className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 dark:focus:ring-blue-400"
                              />
                              <div className="flex items-center space-x-2 flex-1">
                                {visibleColumns[columnKey] ? (
                                  <Eye className="h-4 w-4 text-green-500" />
                                ) : (
                                  <EyeOff className="h-4 w-4 text-gray-400" />
                                )}
                                <span className="text-sm text-gray-700 dark:text-gray-300">
                                  {column?.label || `Column ${index + 1}`}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div className={`${scrollable ? "overflow-x-auto" : ""} rounded-b-lg`}>
        <table
          ref={tableRef}
          className="min-w-full divide-y divide-gray-200 dark:divide-gray-800"
        >
          <thead className="bg-white/50 dark:bg-gray-950/70">
            <tr>
              {selectable && (
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                  <input
                    type="checkbox"
                    className="h-5 w-5 rounded-md border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 accent-blue-600 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-blue-400/40 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-gray-950 hover:border-blue-400 dark:hover:border-blue-400"
                    onChange={() => toggleSelectAll(displayData)}
                    checked={
                      displayData.length > 0 &&
                      displayData.every((r) =>
                        selectedRowIds.has(r?.[selectionKey])
                      )
                    }
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {displayColumns.map((column, index) => (
                <th
                  key={String(column?.key) || index}
                  className={`px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider ${
                    column.sortable === true
                      ? "cursor-pointer hover:bg-white/70 dark:hover:bg-gray-900/80"
                      : ""
                  }`}
                  onClick={() =>
                    column.sortable === true && handleSort(column?.key)
                  }
                >
                  <div className="flex items-center space-x-1">
                    <span>{column.label}</span>
                    {column.sortable === true &&
                      sortKey === column?.key &&
                      (sortDirection === "asc" ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      ))}
                  </div>
                </th>
              ))}
              {showActions && (
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap min-w-[11rem]">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="bg-white/30 dark:bg-gray-950/50 divide-y divide-gray-200 dark:divide-gray-800">
            {displayData.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(
                    displayColumns.length +
                      (showActions ? 1 : 0) +
                      (selectable ? 1 : 0),
                    1
                  )}
                  className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                >
                  <div className="flex flex-col items-center space-y-2">
                    <div className="text-lg">📄</div>
                    <div>No data available</div>
                    {searchTerm && (
                      <div className="text-sm">
                        Try adjusting your search: "{searchTerm}"
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ) : displayColumns.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max((selectable ? 1 : 0), 1)}
                  className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                >
                  <div className="flex flex-col items-center space-y-2">
                    <div>No columns visible</div>
                    <div className="text-sm">
                      Use the Columns menu to show table columns.
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              displayData.map((item, index) => (
                <tr
                  key={item.id || index}
                  className={`${
                    onRowClick
                      ? "cursor-pointer hover:bg-white/60 dark:hover:bg-gray-900/70"
                      : ""
                  } transition-colors`}
                  onClick={() => onRowClick?.(item)}
                >
                  {selectable && (
                    <td
                      className={`px-6 py-4 ${
                        wrapCells
                          ? "whitespace-normal break-words"
                          : "whitespace-nowrap"
                      } text-sm text-gray-900 dark:text-gray-100`}
                    >
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded-md border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 accent-blue-600 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-blue-400/40 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-gray-950 hover:border-blue-400 dark:hover:border-blue-400"
                        checked={selectedRowIds.has(item?.[selectionKey])}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleSelectOne(item);
                        }}
                        aria-label={`Select row ${String(
                          item?.[selectionKey]
                        )}`}
                      />
                    </td>
                  )}
                  {displayColumns.map((column, index) => {
                    const columnKey = column?.key;
                    const cellValue = columnKey ? item[columnKey] : "";

                    return (
                      <td
                        key={String(columnKey) || index}
                        className={`px-6 py-4 ${
                          wrapCells
                            ? "whitespace-normal break-words"
                            : "whitespace-nowrap"
                        } text-sm text-gray-900 dark:text-gray-100`}
                      >
                        {typeof column.render === "function"
                          ? (() => {
                              try {
                                return column.render(cellValue, item);
                              } catch (error) {
                                console.error(
                                  `Error rendering column ${columnKey}:`,
                                  error
                                );
                                return String(cellValue || "");
                              }
                            })()
                          : String(cellValue || "")}
                      </td>
                    );
                  })}
                  {showActions && (
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium align-middle">
                      <div className="inline-flex shrink-0 items-center justify-end gap-2">
                        {actions(item)}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {paginated && totalRows > 0 && displayColumns.length > 0 && (
        <Pagination
          {...pagination}
          pageSizeOptions={pageSizeOptions}
          showPageSizeSelector={showPageSizeSelector}
          showFirstLast={showFirstLast}
          showInfo={showInfo}
        />
      )}
    </div>
  );
}
