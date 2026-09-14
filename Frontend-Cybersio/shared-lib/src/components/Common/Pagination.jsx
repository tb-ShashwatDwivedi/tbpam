import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Keyboard } from 'lucide-react';
import { usePaginationKeyboard } from '../../hooks/usePaginationKeyboard';

export default function Pagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  showPageSizeSelector = true,
  pageSizeOptions = [5, 10, 25, 50, 100],
  showFirstLast = true,
  showInfo = true,
  showKeyboardShortcuts = false,
  className = ''
}) {
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  // Enable keyboard navigation
  const { shortcuts } = usePaginationKeyboard(
    { currentPage, totalPages, onPageChange },
    totalPages > 1
  );

  // Calculate visible page numbers
  const getVisiblePages = () => {
    const maxVisiblePages = 5;
    const halfMaxVisiblePages = Math.floor(maxVisiblePages / 2);

    if (totalPages <= maxVisiblePages) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    let start = Math.max(1, currentPage - halfMaxVisiblePages);
    let end = Math.min(totalPages, start + maxVisiblePages - 1);

    if (end - start + 1 < maxVisiblePages) {
      start = Math.max(1, end - maxVisiblePages + 1);
    }

    const pages = [];

    // Add first page and ellipsis if needed
    if (start > 1) {
      pages.push(1);
      if (start > 2) {
        pages.push('ellipsis-start');
      }
    }

    // Add visible page range
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    // Add ellipsis and last page if needed
    if (end < totalPages) {
      if (end < totalPages - 1) {
        pages.push('ellipsis-end');
      }
      pages.push(totalPages);
    }

    return pages;
  };

  const visiblePages = getVisiblePages();

  const handlePageClick = (page) => {
    if (page !== currentPage && page >= 1 && page <= totalPages) {
      onPageChange?.(page);
    }
  };

  const handlePageSizeChange = (newPageSize) => {
    const newTotalPages = Math.ceil(totalItems / newPageSize);
    const newCurrentPage = Math.min(currentPage, newTotalPages);
    onPageSizeChange?.(newPageSize, newCurrentPage);
  };

  if (totalPages <= 1 && !showPageSizeSelector) {
    return null;
  }

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 px-3 sm:px-6 py-3 sm:py-4 bg-white/30 dark:bg-gray-950/30 border-t border-gray-200 dark:border-gray-800 min-w-0 ${className}`}>
      {/* Items info and page size selector */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-4 min-w-0">
        {showInfo && (
          <div className="text-sm text-gray-700 dark:text-gray-300 whitespace-nowrap">
            {totalItems > 0 ? (
              <span>
                Showing <span className="font-medium">{startItem}</span> to{' '}
                <span className="font-medium">{endItem}</span> of{' '}
                <span className="font-medium">{totalItems}</span> results
              </span>
            ) : (
              <span>No results found</span>
            )}
          </div>
        )}

        {showPageSizeSelector && totalItems > 0 && (
          <div className="flex items-center space-x-2 shrink-0">
            <label htmlFor="pageSize" className="text-sm text-gray-700 dark:text-gray-300">
              Show:
            </label>
            <select
              id="pageSize"
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              className="form-select form-input-sm min-w-[70px] py-1 px-2 text-sm rounded border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {pageSizeOptions.map((size, index) => (
                <option key={size || index} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span className="text-sm text-gray-700 dark:text-gray-300">per page</span>
          </div>
        )}
      </div>

      {/* Pagination controls */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1 max-w-full pr-14 sm:pr-0">
          {/* First page button */}
          {showFirstLast && (
            <button
              onClick={() => handlePageClick(1)}
              disabled={currentPage === 1}
              className="pagination-button p-2 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
              title="First page"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
          )}

          {/* Previous page button */}
          <button
            onClick={() => handlePageClick(currentPage - 1)}
            disabled={currentPage === 1}
            className="pagination-button p-2 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
            title="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {/* Page numbers */}
          <div className="flex flex-wrap items-center gap-1">
            {visiblePages.map((page, index) => {
              if (typeof page === 'string') {
                return (
                  <span
                    key={page || index}
                    className="px-2 sm:px-3 py-2 text-gray-400 dark:text-gray-500"
                  >
                    ...
                  </span>
                );
              }

              const isCurrentPage = page === currentPage;
              return (
                <button
                  key={page || index}
                  onClick={() => handlePageClick(page)}
                  className={`pagination-button min-w-[36px] sm:min-w-[40px] px-2 sm:px-3 py-2 text-sm font-medium rounded-md border ${isCurrentPage
                      ? 'border-blue-500 bg-blue-600 text-white shadow-sm transform-none shadow-none'
                      : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-gray-100'
                    }`}
                  title={`Go to page ${page}`}
                >
                  {page}
                </button>
              );
            })}
          </div>

          {/* Next page button */}
          <button
            onClick={() => handlePageClick(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="pagination-button p-2 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
            title="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Last page button */}
          {showFirstLast && (
            <button
              onClick={() => handlePageClick(totalPages)}
              disabled={currentPage === totalPages}
              className="pagination-button p-2 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
              title="Last page"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Keyboard shortcuts info */}
      {showKeyboardShortcuts && totalPages > 1 && (
        <div className="flex flex-wrap items-center text-xs text-gray-500 dark:text-gray-400 mt-2 pt-2 border-t border-gray-200 dark:border-gray-700 w-full">
          <Keyboard className="h-3 w-3 mr-2 shrink-0" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span><kbd className="px-1 py-0.5 bg-gray-100 dark:bg-gray-800 rounded">Ctrl+←→</kbd> Navigate</span>
            <span><kbd className="px-1 py-0.5 bg-gray-100 dark:bg-gray-800 rounded">PageUp/Down</kbd> Pages</span>
            <span><kbd className="px-1 py-0.5 bg-gray-100 dark:bg-gray-800 rounded">Ctrl+Home/End</kbd> First/Last</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Hook for pagination state management
export function usePagination(data, initialPageSize = 10) {
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(initialPageSize);

  const totalItems = data.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedData = data.slice(startIndex, endIndex);

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (newPageSize, newCurrentPage = 1) => {
    setPageSize(newPageSize);
    setCurrentPage(newCurrentPage);
  };

  // Reset to first page when data changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [data.length]);

  // Ensure current page is valid when data or page size changes
  React.useEffect(() => {
    const newTotalPages = Math.ceil(totalItems / pageSize);
    if (currentPage > newTotalPages && newTotalPages > 0) {
      setCurrentPage(newTotalPages);
    }
  }, [totalItems, pageSize, currentPage]);

  return {
    currentPage,
    pageSize,
    totalPages,
    totalItems,
    paginatedData,
    handlePageChange,
    handlePageSizeChange,
    pagination: {
      currentPage,
      totalPages,
      totalItems,
      pageSize,
      onPageChange: handlePageChange,
      onPageSizeChange: handlePageSizeChange
    }
  };
} 