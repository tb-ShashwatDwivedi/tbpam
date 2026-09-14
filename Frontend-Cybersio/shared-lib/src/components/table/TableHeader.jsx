import { useState } from "react";
import { Filter } from "lucide-react";

const FilterModal = ({
  column,
  value,
  onChange,
  onApply,
  onClear,
  onClose,
}) => {
  if (!column) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-4 w-full max-w-sm">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-3">
          Filter by {column.header || column.key}
        </h2>
        <input
          type="text"
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-md text-sm bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Enter value"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            className="px-3 py-1.5 text-xs rounded-md border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
            onClick={onClear}
          >
            Clear
          </button>
          <button
            type="button"
            className="px-3 py-1.5 text-xs rounded-md border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="px-3 py-1.5 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700"
            onClick={onApply}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

const TableHeader = ({
  filteredColumns,
  columnWidths,
  onResizeStart,
  filters = [],
  onFiltersChange,
  enableRowSelection, // determines whether or not we should show checkbox in table header
  allSelected, 
  isIndeterminate, 
  onSelectAll
}) => {
  const [activeColumn, setActiveColumn] = useState(null);
  const [filterValue, setFilterValue] = useState("");

  const openFilterForColumn = (column) => {
    setActiveColumn(column);
    if (!filters || !filters.length) {
      setFilterValue("");
      return;
    }
    const existing = filters.find((f) => f.field === column.key);
    setFilterValue(existing?.value || "");
  };

  const handleApplyFilter = () => {
    if (!activeColumn || !onFiltersChange) {
      setActiveColumn(null);
      setFilterValue("");
      return;
    }

    const trimmedValue = (filterValue || "").trim();
    const existingIndex = filters.findIndex(
      (f) => f.field === activeColumn.key
    );
    let nextFilters = [...(filters || [])];

    if (!trimmedValue) {
      if (existingIndex !== -1) {
        nextFilters.splice(existingIndex, 1);
      }
    } else {
      const filterObj = {
        field: activeColumn.key,
        operator: "is",
        value: trimmedValue,
        startValue: "",
        endValue: "",
        query: `${activeColumn.key}: ${trimmedValue}`,
        customLabel: activeColumn.header || activeColumn.key,
      };

      if (existingIndex !== -1) {
        nextFilters[existingIndex] = filterObj;
      } else {
        nextFilters.push(filterObj);
      }
    }

    try {
      onFiltersChange(nextFilters);
    } catch (error) {
      console.error("Failed to apply column filter:", error);
    }

    setActiveColumn(null);
    setFilterValue("");
  };

  const handleClearFilter = () => {
    if (!activeColumn || !onFiltersChange) {
      setActiveColumn(null);
      setFilterValue("");
      return;
    }

    const nextFilters = (filters || []).filter(
      (f) => f.field !== activeColumn.key
    );

    try {
      onFiltersChange(nextFilters);
    } catch (error) {
      console.error("Failed to clear column filter:", error);
    }

    setFilterValue("");
    setActiveColumn(null);
  };

  return (
    <>
      <thead className="bg-white/50 dark:bg-gray-950/70">
        <tr>
          {enableRowSelection && (
            <th
              className="px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider"
              style={{ width: 50, minWidth: 50, maxWidth: 50 }}
            >
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = isIndeterminate;
                }}
                onChange={(e) => {
                  if (onSelectAll) onSelectAll(e.target.checked);
                }}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:none dark:border-gray-600 dark:bg-gray-900 dark:checked:bg-blue-500 cursor-pointer transition"
              />
            </th>
          )}

          {filteredColumns.map((column, index) => {
            const columnWidth = columnWidths[column.key] || column.width || 150;
            const isFilterable = column.advancedSearchKey === true;
            return (
              <th
                key={column.key || index}
                className="px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider"
                style={{
                  width: columnWidth,
                  minWidth: columnWidth,
                  maxWidth: columnWidth,
                }}
              >
                <div className="relative group w-full h-full">
                  <div
                    className="flex items-center gap-1 whitespace-nowrap overflow-hidden text-ellipsis"
                    title={column.header}
                    style={{
                      width: "calc(100% - 6px)", // Account for resize handle
                      paddingRight: "2px",
                    }}
                  >
                    <span className="block flex-1 overflow-hidden text-ellipsis">
                      {column.header}
                    </span>
                    {isFilterable && onFiltersChange && (
                      <button
                        type="button"
                        className="text-[10px] uppercase tracking-wide text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-700 rounded px-1 py-0.5 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex-shrink-0"
                        onClick={() => openFilterForColumn(column)}
                      >
                        <Filter className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Resize handle */}
                  <div
                    className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize bg-gray-400 dark:bg-blue-500 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                    onMouseDown={(e) => onResizeStart(e, column.key)}
                  />
                </div>
              </th>
            );
          })}
        </tr>
      </thead>

      <FilterModal
        column={activeColumn}
        value={filterValue}
        onChange={setFilterValue}
        onApply={handleApplyFilter}
        onClear={handleClearFilter}
        onClose={() => {
          setActiveColumn(null);
          setFilterValue("");
        }}
      />
    </>
  );
};

export default TableHeader;