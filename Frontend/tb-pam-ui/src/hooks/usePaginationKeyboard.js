import { useEffect } from 'react';

export function usePaginationKeyboard(pagination, isVisible = true) {
  const { currentPage, totalPages, onPageChange } = pagination;

  useEffect(() => {
    if (!isVisible) return;

    const handleKeyDown = (e) => {
      // Only handle pagination shortcuts when no input/textarea is focused
      if (
        document.activeElement.tagName === 'INPUT' ||
        document.activeElement.tagName === 'TEXTAREA' ||
        document.activeElement.contentEditable === 'true'
      ) {
        return;
      }

      // Use Ctrl/Cmd + Arrow keys for pagination navigation
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'ArrowLeft':
            e.preventDefault();
            if (currentPage > 1) {
              onPageChange(currentPage - 1);
            }
            break;
          case 'ArrowRight':
            e.preventDefault();
            if (currentPage < totalPages) {
              onPageChange(currentPage + 1);
            }
            break;
          case 'Home':
            e.preventDefault();
            if (currentPage !== 1) {
              onPageChange(1);
            }
            break;
          case 'End':
            e.preventDefault();
            if (currentPage !== totalPages) {
              onPageChange(totalPages);
            }
            break;
        }
      }

      // Alternative shortcuts without modifiers for table-focused navigation
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        switch (e.key) {
          case 'PageUp':
            e.preventDefault();
            if (currentPage > 1) {
              onPageChange(currentPage - 1);
            }
            break;
          case 'PageDown':
            e.preventDefault();
            if (currentPage < totalPages) {
              onPageChange(currentPage + 1);
            }
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, totalPages, onPageChange, isVisible]);

  return {
    shortcuts: {
      previousPage: 'Ctrl+← or PageUp',
      nextPage: 'Ctrl+→ or PageDown',
      firstPage: 'Ctrl+Home',
      lastPage: 'Ctrl+End'
    }
  };
}

// Hook for managing table focus and keyboard navigation
export function useTableKeyboard(tableRef, onRowSelect) {
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;

    const handleKeyDown = (e) => {
      if (!table.contains(document.activeElement)) return;

      const rows = table.querySelectorAll('tbody tr[data-row-id]');
      const currentRowIndex = Array.from(rows).findIndex(row => 
        row.contains(document.activeElement)
      );

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          if (currentRowIndex > 0) {
            rows[currentRowIndex - 1].focus();
          }
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (currentRowIndex < rows.length - 1) {
            rows[currentRowIndex + 1].focus();
          }
          break;
        case 'Enter':
        case ' ':
          e.preventDefault();
          if (currentRowIndex >= 0 && onRowSelect) {
            const rowId = rows[currentRowIndex].dataset.rowId;
            onRowSelect(rowId);
          }
          break;
        case 'Home':
          e.preventDefault();
          if (rows.length > 0) {
            rows[0].focus();
          }
          break;
        case 'End':
          e.preventDefault();
          if (rows.length > 0) {
            rows[rows.length - 1].focus();
          }
          break;
      }
    };

    table.addEventListener('keydown', handleKeyDown);
    return () => table.removeEventListener('keydown', handleKeyDown);
  }, [tableRef, onRowSelect]);
} 