import React, { useState } from 'react';
import { Settings, Search, X, Eye, EyeOff } from 'lucide-react';
import Popup from '../reusables/modal/Popup';

const ColumnSelector = ({ 
  columns, 
  allColumns, 
  visibleColumns, 
  onToggleColumn, 
  onToggleAll 
}) => {
  const [showColumnSelector, setShowColumnSelector] = useState(false);
  const [columnSearchQuery, setColumnSearchQuery] = useState('');

  // Determine all available columns
  const allAvailableColumns = allColumns || columns;
  
  // Filter columns based on visibility
  const filteredColumns = columns.filter(col => visibleColumns.has(col.key));

  // Filter columns based on search query
  const filteredAvailableColumns = allAvailableColumns.filter(col =>
    col.header.toLowerCase().includes(columnSearchQuery.toLowerCase())
  );

  return (
    <>
      {/* Column Selector Button */}
      <div className="px-6 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowColumnSelector(!showColumnSelector)}
            className="flex items-center space-x-2 px-3 py-1.5 cursor-pointer text-sm theme-text-secondary hover:theme-bg-tertiary rounded-md transition-colors"
            title="Column settings"
          >
            <Settings className="w-4 h-4" />
            <span>Columns ({filteredColumns.length}/{allAvailableColumns.length})</span>
          </button>
        </div>
      </div>

      {/* Column Selector Popup */}
      <Popup
        isOpen={showColumnSelector}
        onClose={() => setShowColumnSelector(false)}
        title="Adjust Columns"
        width="w-[55vw]"
        position="center"
      >
        <div className="space-y-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 theme-text-secondary" />
            <input
              type="text"
              placeholder="Search columns..."
              value={columnSearchQuery}
              onChange={(e) => setColumnSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm theme-bg-primary theme-border-primary border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {columnSearchQuery && (
              <button
                onClick={() => setColumnSearchQuery('')}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 theme-text-secondary hover:theme-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {/* Column Capsules */}
          <div className="h-[20vw] w-[50vw] overflow-y-auto scrollbar-hide pb-4">
            <div className="flex flex-wrap gap-1.5">
              {filteredAvailableColumns.map((column) => {
                const isVisible = visibleColumns.has(column.key);
                return (
                  <button
                    key={column.key}
                    onClick={() => onToggleColumn(column.key)}
                  className={`
                      flex items-center space-x-1.5 px-2 py-1 rounded-full border transition-none cursor-pointer text-[12px]
                      ${isVisible 
                        ? 'bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/50' 
                        : 'theme-bg-tertiary border theme-border-primary text-theme-text-secondary hover:theme-bg-primary'
                      }
                    `}
                    title={`${isVisible ? 'Hide' : 'Show'} ${column.header}`}
                  >
                    {isVisible ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    <span className="text-[10px] font-normal">{column.header}</span>
                  </button>
                );
              })}
            </div>
            
            {filteredAvailableColumns.length === 0 && (
              <div className="text-center py-4">
                <p className="text-sm theme-text-secondary">No columns found matching your search.</p>
              </div>
            )}
          </div>
        </div>
      </Popup>
    </>
  );
};

export default ColumnSelector; 