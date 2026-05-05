import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const TablePagination = ({
  pagination,
  paginationModel,
  totalPages,
  currentTotal,
  startItem,
  endItem,
  onPageChange
}) => {

  // Generate page numbers for pagination
  const getPageNumbers = () => {
    const pages = [];
    const currentPage = paginationModel.page;
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      // Show all pages if total is small
      for (let i = 0; i < totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Show pages around current page
      const start = Math.max(0, currentPage - Math.floor(maxVisiblePages / 2));
      const end = Math.min(totalPages, start + maxVisiblePages);

      for (let i = start; i < end; i++) {
        pages.push(i);
      }
    }

    return pages;
  };

  if (!pagination) return null;

  return (
    <div className="px-6 py-4 border-t theme-border-primary">
      <div className="flex items-center justify-between">
        {/* Results info */}
        <div className="text-sm theme-text-secondary">
          Showing {startItem} to {endItem} of {currentTotal} results
        </div>

        {/* Pagination controls */}
        <div className="flex items-center space-x-2">
          {/* Previous page */}
          <button
            onClick={(e) => {
              e.preventDefault();
              onPageChange(paginationModel.page - 1);
            }}
            disabled={paginationModel.page === 0}
            className="p-2 rounded-md theme-text-secondary hover:theme-bg-tertiary disabled:opacity-50 disabled:cursor-not-allowed"
            title="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Page numbers */}
          <div className="flex items-center space-x-1">
            {getPageNumbers().map((pageNum) => (
              <button
                key={pageNum}
                onClick={(e) => {
                  e.preventDefault();
                  onPageChange(pageNum);
                }}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${pageNum === paginationModel.page
                  ? 'bg-blue-600 text-white'
                  : 'theme-text-secondary hover:theme-bg-tertiary'
                  }`}
              >
                {pageNum + 1}
              </button>
            ))}
          </div>

          {/* Next page */}
          <button
            onClick={(e) => {
              e.preventDefault();
              onPageChange(paginationModel.page + 1);
            }}
            disabled={paginationModel.page >= totalPages - 1}
            className="p-2 rounded-md theme-text-secondary hover:theme-bg-tertiary disabled:opacity-50 disabled:cursor-not-allowed"
            title="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default TablePagination; 