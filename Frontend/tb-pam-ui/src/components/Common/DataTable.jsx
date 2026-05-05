import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronUp, ChevronDown, Filter, Eye, EyeOff } from 'lucide-react';
import SearchInput from './SearchInput';
import Pagination, { usePagination } from './Pagination';
import { usePaginationKeyboard } from '../../hooks/usePaginationKeyboard';

export default function DataTable({
  data=[],
  columns=[],
  searchable = false,
  searchKey,
  onRowClick,
  actions,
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
  tableId = 'default-table',
  // Search props
  onSearch = null
}) {
  const [sortKey, setSortKey] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  
  // Column visibility state
  const [visibleColumns, setVisibleColumns] = useState(() => {
    if (enableColumnToggle) {
      const saved = localStorage.getItem(`${tableId}-visible-columns`);
      if (saved) {
        try {
          const parsedColumns = JSON.parse(saved);
          // Ensure all current columns are in the saved state
          const columnKeys = columns.map((col, index) => col.key || index);
          const hasAllColumns = columnKeys.every(key => key in parsedColumns);
          if (hasAllColumns) {
            return parsedColumns;
          }
        } catch (e) {
          console.warn('Failed to parse saved column visibility:', e);
        }
      }
    }
    // Default: all columns visible
    return columns.reduce((acc, col) => ({ ...acc, [col.key]: true }), {});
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
    }, 300);

    return () => clearTimeout(timerId);
  }, [searchTerm, onSearch, searchable]);

  // Save column visibility to localStorage
  useEffect(() => {
    if (enableColumnToggle) {
      localStorage.setItem(`${tableId}-visible-columns`, JSON.stringify(visibleColumns));
    }
  }, [visibleColumns, enableColumnToggle, tableId]);

  // Close filter dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (filterRef.current && !filterRef.current.contains(event.target)) {
        setIsColumnFilterOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  // Column visibility functions
  const toggleColumnVisibility = (columnKey) => {
    setVisibleColumns(prev => ({
      ...prev,
      [columnKey]: !prev[columnKey]
    }));
  };

  const showAllColumns = () => {
    setVisibleColumns(columns.reduce((acc, col) => ({ ...acc, [col.key]: true }), {}));
  };

  const hideAllColumns = () => {
    setVisibleColumns(columns.reduce((acc, col) => ({ ...acc, [col.key]: false }), {}));
  };

  // Filter columns based on visibility
  const displayColumns = columns.filter(col => visibleColumns[col.key]);

  // Filter data based on search (only for client-side search)
  const filteredData = searchable && searchKey && debouncedSearchTerm && !onSearch
    ? data.filter(item =>
        String(item[searchKey] || '').toLowerCase().includes(debouncedSearchTerm.toLowerCase())
      )
    : data;

  // Sort the filtered data
  const sortedData = sortKey
    ? [...filteredData].sort((a, b) => {
        const aVal = String(a[sortKey] || '');
        const bVal = String(b[sortKey] || '');
        const comparison = aVal.localeCompare(bVal);
        return sortDirection === 'asc' ? comparison : -comparison;
      })
    : filteredData;

  // Create pagination object for external pagination
  const pagination = {
    currentPage,
    totalPages,
    totalItems: totalRows,
    pageSize,
    onPageChange,
    onPageSizeChange
  };

  // Determine which data to display
  // For server-side search and pagination, use data directly
  // For client-side search or sorting, use the filtered and sorted data
  const isServerPaginated = paginated && onPageChange;
  const isServerSearched = !!onSearch;
  
  // If we have server pagination but client-side search, use filteredData
  // Otherwise for full server-side handling, use data directly
  const displayData = isServerPaginated && !isServerSearched && debouncedSearchTerm
    ? sortedData // Client-side search with server pagination
    : isServerPaginated
      ? data // Full server-side handling
      : sortedData; // Client-side everything

  // Handle search input change
  const handleSearchChange = useCallback((e) => {
    const newSearchTerm = e.target.value;
    setSearchTerm(newSearchTerm);
    
    // If using server-side pagination, reset to page 1 when search changes
    if (isServerPaginated && onPageChange && !onSearch) {
      onPageChange(1);
    }
  }, [isServerPaginated, onPageChange, onSearch]);

  // Add keyboard navigation for pagination
  const tableRef = useRef(null);
  const { shortcuts } = usePaginationKeyboard(pagination, paginated && sortedData.length > 0);

  return (
    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 shadow-sm rounded-lg border border-blue-200 dark:border-blue-800">
      {((searchable && searchKey) || enableColumnToggle) && (
        <div className="p-6 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between gap-4">
            {searchable && searchKey && (
              <div className="flex-1">
                <SearchInput
                  placeholder={`Search ${searchKey}...`}
                  value={searchTerm}
                  onChange={handleSearchChange}
                  onClear={() => {
                    setSearchTerm('');
                    if (onSearch) {
                      onSearch('');
                    }
                  }}
                  size="md"
                />
              </div>
            )}
            
            {enableColumnToggle && (
              <div className="relative" ref={filterRef}>
                <button
                  onClick={() => setIsColumnFilterOpen(!isColumnFilterOpen)}
                  className="flex items-center space-x-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors text-sm font-medium text-gray-700 dark:text-gray-200"
                  title="Column Visibility"
                >
                  <Filter className="h-4 w-4" />
                  <span>Columns</span>
                  <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full">
                    {displayColumns.length}/{columns.length}
                  </span>
                </button>

                {isColumnFilterOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg z-50 max-h-80 overflow-y-auto">
                    <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          Column Visibility
                        </h3>
                        <div className="flex space-x-2">
                          <button
                            onClick={showAllColumns}
                            className="text-xs px-2 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                          >
                            Show All
                          </button>
                          <button
                            onClick={hideAllColumns}
                            className="text-xs px-2 py-1 bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-400 rounded hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                          >
                            Hide All
                          </button>
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        {columns.map((column, index) => (
                          <label
                            key={column?.key || index}
                            className="flex items-center space-x-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 p-2 rounded"
                          >
                            <input
                              type="checkbox"
                              checked={visibleColumns[column?.key]}
                              onChange={() => toggleColumnVisibility(column?.key)}
                              className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 dark:focus:ring-blue-400"
                            />
                            <div className="flex items-center space-x-2 flex-1">
                              {visibleColumns[column?.key] ? (
                                <Eye className="h-4 w-4 text-green-500" />
                              ) : (
                                <EyeOff className="h-4 w-4 text-gray-400" />
                              )}
                              <span className="text-sm text-gray-700 dark:text-gray-300">
                                {column.label}
                              </span>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      
      <div className="overflow-x-auto">
        <table ref={tableRef} className="min-w-full divide-y divide-gray-200 dark:divide-gray-800">
          <thead className="bg-white/50 dark:bg-gray-950/70">
            <tr>
              {displayColumns.map((column, index) => (
                <th
                  key={String(column?.key) || index}
                  className={`px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider ${
                    column.sortable ? 'cursor-pointer hover:bg-white/70 dark:hover:bg-gray-900/80' : ''
                  }`}
                  onClick={() => column.sortable && handleSort(column?.key)}
                >
                  <div className="flex items-center space-x-1">
                    <span>{column.label}</span>
                    {column.sortable && sortKey === column?.key && (
                      sortDirection === 'asc' ? 
                        <ChevronUp className="h-4 w-4" /> : 
                        <ChevronDown className="h-4 w-4" />
                    )}
                  </div>
                </th>
              ))}
              {actions && (
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider w-40 min-w-[10rem]">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="bg-white/30 dark:bg-gray-950/50 divide-y divide-gray-200 dark:divide-gray-800">
            {displayData.length > 0 ? (
              displayData.map((item, index) => (
                <tr
                  key={item.id || index}
                  className={`${onRowClick ? 'cursor-pointer hover:bg-white/60 dark:hover:bg-gray-900/70' : ''} transition-colors`}
                  onClick={() => onRowClick?.(item)}
                >
                  {displayColumns.map((column, index) => (
                    <td key={String(column?.key) || index} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                      {column.render ? column.render(item[column?.key], item) : String(item[column?.key] || '')}
                    </td>
                  ))}
                  {actions && (
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium w-40 min-w-[10rem]">
                      {actions(item)}
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td 
                  colSpan={displayColumns.length + (actions ? 1 : 0)} 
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
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {paginated && totalRows > 0 && (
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