import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import SearchInput from './SearchInput';

const ITEM_HEIGHT = 57; // Height of each table row in pixels
const OVERSCAN = 5; // Number of items to render outside visible area

export default function VirtualizedTable({
  data,
  columns,
  searchable = false,
  searchKey,
  onRowClick,
  actions,
  height = 400,
  itemHeight = ITEM_HEIGHT,
  overscan = OVERSCAN,
  className = ''
}) {
  const [sortKey, setSortKey] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');
  const [searchTerm, setSearchTerm] = useState('');
  const [scrollTop, setScrollTop] = useState(0);
  
  const containerRef = useRef(null);
  const scrollElementRef = useRef(null);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  // Filter and sort data
  const processedData = useMemo(() => {
    let filtered = searchable && searchKey && searchTerm
      ? data.filter(item =>
          String(item[searchKey]).toLowerCase().includes(searchTerm.toLowerCase())
        )
      : data;

    if (sortKey) {
      filtered = [...filtered].sort((a, b) => {
        const aVal = String(a[sortKey]);
        const bVal = String(b[sortKey]);
        const comparison = aVal.localeCompare(bVal);
        return sortDirection === 'asc' ? comparison : -comparison;
      });
    }

    return filtered;
  }, [data, searchKey, searchTerm, sortKey, sortDirection]);

  // Calculate virtual list properties
  const totalHeight = processedData.length * itemHeight;
  const visibleCount = Math.ceil(height / itemHeight);
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const endIndex = Math.min(
    processedData.length,
    startIndex + visibleCount + overscan * 2
  );
  const visibleItems = processedData.slice(startIndex, endIndex);
  const offsetY = startIndex * itemHeight;

  // Handle scroll events
  useEffect(() => {
    const scrollElement = scrollElementRef.current;
    if (!scrollElement) return;

    const handleScroll = () => {
      setScrollTop(scrollElement.scrollTop);
    };

    scrollElement.addEventListener('scroll', handleScroll, { passive: true });
    return () => scrollElement.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className={`bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 shadow-sm rounded-lg border border-blue-200 dark:border-blue-800 ${className}`}>
      {searchable && searchKey && (
        <div className="p-6 border-b border-gray-200 dark:border-gray-800">
          <SearchInput
            placeholder={`Search ${searchKey}...`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onClear={() => setSearchTerm('')}
            size="md"
          />
        </div>
      )}
      
      {/* Table Header - Fixed */}
      <div className="border-b border-gray-200 dark:border-gray-800">
        <table className="min-w-full">
          <thead className="bg-white/50 dark:bg-gray-950/70">
            <tr>
              {columns.map((column) => (
                <th
                  key={String(column.key)}
                  className={`px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider ${
                    column.sortable ? 'cursor-pointer hover:bg-white/70 dark:hover:bg-gray-900/80' : ''
                  }`}
                  onClick={() => column.sortable && handleSort(column.key)}
                  style={{ height: itemHeight }}
                >
                  <div className="flex items-center space-x-1">
                    <span>{column.label}</span>
                    {column.sortable && sortKey === column.key && (
                      sortDirection === 'asc' ? 
                        <ChevronUp className="h-4 w-4" /> : 
                        <ChevronDown className="h-4 w-4" />
                    )}
                  </div>
                </th>
              ))}
              {actions && (
                <th 
                  className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider"
                  style={{ height: itemHeight }}
                >
                  Actions
                </th>
              )}
            </tr>
          </thead>
        </table>
      </div>

      {/* Virtual Scrolling Container */}
      <div 
        ref={scrollElementRef}
        className="overflow-auto scrollbar-thin"
        style={{ height }}
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          <div style={{ transform: `translateY(${offsetY}px)` }}>
            <table className="min-w-full">
              <tbody className="bg-white/30 dark:bg-gray-950/50 divide-y divide-gray-200 dark:divide-gray-800">
                {visibleItems.length > 0 ? (
                  visibleItems.map((item, index) => (
                    <tr
                      key={item.id || startIndex + index}
                      className={`${onRowClick ? 'cursor-pointer hover:bg-white/60 dark:hover:bg-gray-900/70' : ''} transition-colors`}
                      onClick={() => onRowClick?.(item)}
                      style={{ height: itemHeight }}
                    >
                      {columns.map((column) => (
                        <td 
                          key={String(column.key)} 
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100"
                        >
                          {column.render ? column.render(item[column.key], item) : String(item[column.key])}
                        </td>
                      ))}
                      {actions && (
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          {actions(item)}
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr style={{ height: itemHeight }}>
                    <td 
                      colSpan={columns.length + (actions ? 1 : 0)} 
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
        </div>
      </div>

      {/* Footer with performance info */}
      <div className="px-6 py-3 bg-white/30 dark:bg-gray-950/30 border-t border-gray-200 dark:border-gray-800">
        <div className="flex justify-between items-center text-sm text-gray-600 dark:text-gray-400">
          <div>
            Showing {visibleItems.length} of {processedData.length} items
            {searchTerm && ` (filtered from ${data.length})`}
          </div>
          <div className="text-xs">
            Virtualized • Rendering {endIndex - startIndex} rows
          </div>
        </div>
      </div>
    </div>
  );
}

// Hook for determining when to use virtualization
export function useVirtualization(data, threshold = 1000) {
  return {
    shouldVirtualize: data.length > threshold,
    itemCount: data.length,
    recommendedHeight: Math.min(600, Math.max(300, data.length * 57))
  };
} 