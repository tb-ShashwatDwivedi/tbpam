import React from "react";
import { truncateText } from "../../helper/truncateTbleText";

const TableBody = ({
  currentPageData,
  filteredColumns,
  columnWidths,
  hover,
  onRowClick,
  largeRowSize,
  enableRowSelection = false,
  selectedRows = [],
  onRowSelect = null,
  isSelected,
  getRowId = (row) => row.id,
}) => {
  return (
    <tbody className="bg-white/30 dark:bg-gray-950/50 
divide-y divide-gray-200 dark:divide-gray-800">
      {currentPageData.length > 0 ? (
        currentPageData.map((row, rowIndex) => {
          const rowId = getRowId(row);
          return (
            <tr
              key={row.id || rowIndex}
              className={`cursor-pointer hover:bg-white/60 dark:hover:bg-gray-900/70 transition-colors ${
                largeRowSize ? "h-32" : ""
              }`}
              onClick={(e) => {
                if (onRowClick && typeof onRowClick === "function") {
                  onRowClick(row);
                }
              }}
            >
              {/* ✅ ADD CHECKBOX HERE */}
              {enableRowSelection && (
                <td
                  className={`px-3 ${largeRowSize ? "py-8 align-top" : "py-4"}`}
                  style={{ width: 50, minWidth: 50, maxWidth: 50 }}
                  onClick={(e) => e.stopPropagation()} // prevent row click
                >
                  <input
                    type="checkbox"
                    checked={isSelected(row, selectedRows)}
                    onChange={(e) => onRowSelect(row, e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:none dark:border-gray-600 dark:bg-gray-900 dark:checked:bg-blue-500 cursor-pointer transition"
                  />
                </td>
              )}
              {filteredColumns.map((column, colIndex) => {
              const columnWidth = columnWidths[column.key] || column.width || 150;
              let cellContent = column.renderCell ?
                column.renderCell({ row, value: row[column.key] }) :
                column.render ?
                  column.render(row[column.key], row) :
                  row[column.key];

                // Get the original content for tooltip
                const originalContent = cellContent;

                // Let CSS handle all truncation naturally for consistency with header
                // No JavaScript truncation needed

                return (
                  <td
                    key={column.key || colIndex}
                    className={`px-3 text-sm text-gray-900 dark:text-gray-100 ${
                    largeRowSize ? 'py-8 align-top' : 'py-4'
                    }`}
                  style={{ width: columnWidth, minWidth: columnWidth, maxWidth: columnWidth }}
                >
                  <div
                    className={largeRowSize ? "overflow-auto" : "whitespace-nowrap overflow-hidden text-ellipsis"}
                    title={typeof originalContent === 'string' ? originalContent : ''}
                    style={{
                      width: 'calc(100% - 6px)', // Same as header - account for resize handle space
                        minWidth: 0,
                      maxHeight: largeRowSize ? '120px' : 'auto',
                      paddingRight: '2px' // Same as header
                      }}
                    >
                      {cellContent}
                    </div>
                  </td>
                );
              })}
            </tr>
        )})
      ) : (
        <tr>
          <td
            colSpan={filteredColumns.length + (enableRowSelection ? 1 : 0)}
            className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100"
          >
            No data available for this range
          </td>
        </tr>
      )}
    </tbody>
  );
};

export default TableBody;