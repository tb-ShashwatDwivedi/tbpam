// import React, { useState, useMemo } from 'react';
// import { Columns3, Search, X } from 'lucide-react';

// const ColumnSelector = ({
//   headerCells = [],
//   selectedColumns = [],
//   onColumnToggle,
//   onSelectAll,
//   className = '',
//   searchPlaceholder = 'Search available columns (e.g. GeoLocation.city_name)...',
// }) => {
//   const [searchQuery, setSearchQuery] = useState('');
//   const [activeCategory, setActiveCategory] = useState('All');

//   const categories = useMemo(() => {
//     const roots = new Set();
//     headerCells.forEach((column) => {
//       const field = column.field || column.key || '';
//       const root = field.split('.')[0];
//       if (root) roots.add(root);
//     });
//     return ['All', ...Array.from(roots).sort()];
//   }, [headerCells]);

//   const filteredColumns = useMemo(() => {
//     let list = headerCells;
//     if (activeCategory !== 'All') {
//       list = list.filter((column) => {
//         const field = column.field || column.key || '';
//         return field === activeCategory || field.startsWith(`${activeCategory}.`);
//       });
//     }
//     if (!searchQuery.trim()) return list;
//     const q = searchQuery.toLowerCase();
//     return list.filter((column) => {
//       const headerName = column.headerName || column.header || column.key;
//       const fieldName = column.field || column.key;
//       return headerName?.toLowerCase().includes(q) || fieldName?.toLowerCase().includes(q);
//     });
//   }, [headerCells, searchQuery, activeCategory]);

//   const selectedFilteredColumns = useMemo(
//     () => filteredColumns.filter((column) => selectedColumns.includes(column.field || column.key)),
//     [filteredColumns, selectedColumns],
//   );

//   const selectedAllColumns = useMemo(
//     () => headerCells.filter((column) => selectedColumns.includes(column.field || column.key)),
//     [headerCells, selectedColumns],
//   );

//   const handleSelectAllVisible = () => {
//     if (!onSelectAll) return;
//     const visible = filteredColumns.map((col) => col.field || col.key);
//     onSelectAll([...new Set([...selectedColumns, ...visible])]);
//   };

//   const handleClear = () => {
//     onSelectAll?.([]);
//   };

//   return (
//     <div className={`space-y-4 ${className}`}>
//       <div className="flex items-center justify-between gap-3">
//         <div className="flex items-center gap-2 text-sm text-cyan-400">
//           <Columns3 className="w-4 h-4" />
//           <span>
//             <span className="font-semibold">{selectedColumns.length}</span>
//             {' '}of{' '}
//             <span className="font-semibold">{headerCells.length}</span>
//             {' '}columns selected
//           </span>
//         </div>
//         <div className="flex items-center gap-3 text-xs">
//           <button type="button" onClick={handleSelectAllVisible} className="text-cyan-400 hover:text-cyan-300">
//             Add All Visible
//           </button>
//           <button type="button" onClick={handleClear} className="text-cyan-400 hover:text-cyan-300">
//             Clear
//           </button>
//         </div>
//       </div>

//       <div>
//         <p className="text-xs theme-text-secondary mb-2">
//           Selected Columns ({selectedAllColumns.length})
//         </p>
//         <div className="rounded-lg border theme-border-primary theme-bg-primary p-2.5 min-h-[48px]">
//           <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
//             {selectedAllColumns.length > 0 ? (
//               selectedAllColumns.map((column) => {
//                 const fieldKey = column.field || column.key;
//                 return (
//                   <button
//                     key={fieldKey}
//                     type="button"
//                     onClick={() => onColumnToggle?.(fieldKey)}
//                     className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border theme-border-primary theme-bg-secondary text-xs theme-text-primary hover:border-cyan-500/50"
//                     title={`Remove ${fieldKey}`}
//                   >
//                     <span className="font-mono">{fieldKey}</span>
//                     <X className="w-3 h-3 text-cyan-400" />
//                   </button>
//                 );
//               })
//             ) : (
//               <p className="text-xs theme-text-secondary py-1">No columns selected</p>
//             )}
//           </div>
//         </div>
//       </div>

//       <div className="relative">
//         <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 theme-text-secondary" />
//         <input
//           type="text"
//           value={searchQuery}
//           onChange={(e) => setSearchQuery(e.target.value)}
//           placeholder={searchPlaceholder}
//           className="w-full pl-9 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
//         />
//       </div>

//       <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
//         {categories.map((cat) => (
//           <button
//             key={cat}
//             type="button"
//             onClick={() => setActiveCategory(cat)}
//             className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
//               activeCategory === cat
//                 ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-semibold'
//                 : 'border-cyan-500/30 text-cyan-400 bg-transparent hover:border-cyan-400/60'
//             }`}
//           >
//             {cat}
//           </button>
//         ))}
//       </div>

//       <div>
//         <p className="text-xs theme-text-secondary mb-2">
//           Available ({filteredColumns.length - selectedFilteredColumns.length} shown)
//         </p>
//         <div className="rounded-lg border theme-border-primary theme-bg-primary p-2.5">
//           <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
//             {filteredColumns
//               .filter((column) => !selectedColumns.includes(column.field || column.key))
//               .map((column) => {
//                 const fieldKey = column.field || column.key;
//                 return (
//                   <button
//                     key={fieldKey}
//                     type="button"
//                     onClick={() => onColumnToggle?.(fieldKey)}
//                     className="inline-flex items-center px-2.5 py-1 rounded-md border theme-border-primary theme-bg-secondary text-xs theme-text-secondary hover:border-cyan-500/40 hover:theme-text-primary font-mono"
//                     title={`Select ${fieldKey}`}
//                   >
//                     {fieldKey}
//                   </button>
//                 );
//               })}
//             {filteredColumns.length === 0 && (
//               <p className="text-xs theme-text-secondary py-2 w-full text-center">
//                 No columns found matching &quot;{searchQuery}&quot;
//               </p>
//             )}
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// };

// export default ColumnSelector;
import React, { useState, useMemo } from 'react';
import { Columns3, Search, X } from 'lucide-react';

const ColumnSelector = ({
  headerCells = [],
  selectedColumns = [],
  onColumnToggle,
  onSelectAll,
  className = '',
  searchPlaceholder = 'Search available columns (e.g. GeoLocation.city_name)...',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  const categories = useMemo(() => {
    const roots = new Set();
    headerCells.forEach((column) => {
      const field = column.field || column.key || '';
      const root = field.split('.')[0];
      if (root) roots.add(root);
    });
    return ['All', ...Array.from(roots).sort()];
  }, [headerCells]);

  const filteredColumns = useMemo(() => {
    let list = headerCells;
    if (activeCategory !== 'All') {
      list = list.filter((column) => {
        const field = column.field || column.key || '';
        return field === activeCategory || field.startsWith(`${activeCategory}.`);
      });
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((column) => {
      const headerName = column.headerName || column.header || column.key;
      const fieldName = column.field || column.key;
      return headerName?.toLowerCase().includes(q) || fieldName?.toLowerCase().includes(q);
    });
  }, [headerCells, searchQuery, activeCategory]);

  const selectedFilteredColumns = useMemo(
    () => filteredColumns.filter((column) => selectedColumns.includes(column.field || column.key)),
    [filteredColumns, selectedColumns],
  );

  const selectedAllColumns = useMemo(
    () => headerCells.filter((column) => selectedColumns.includes(column.field || column.key)),
    [headerCells, selectedColumns],
  );

  const handleSelectAllVisible = () => {
    if (!onSelectAll) return;
    const visible = filteredColumns.map((col) => col.field || col.key);
    onSelectAll([...new Set([...selectedColumns, ...visible])]);
  };

  const handleClear = () => {
    onSelectAll?.([]);
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-cyan-400">
          <Columns3 className="w-4 h-4" />
          <span>
            <span className="font-semibold">{selectedColumns.length}</span>
            {' '}of{' '}
            <span className="font-semibold">{headerCells.length}</span>
            {' '}columns selected
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <button type="button" onClick={handleSelectAllVisible} className="text-cyan-400 hover:text-cyan-300">
            Add All Visible
          </button>
          <button type="button" onClick={handleClear} className="text-cyan-400 hover:text-cyan-300">
            Clear
          </button>
        </div>
      </div>

      <div>
        <p className="text-xs theme-text-secondary mb-2">
          Selected Columns ({selectedAllColumns.length})
        </p>
        <div className="rounded-lg border theme-border-primary theme-bg-primary p-2.5 min-h-[48px]">
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {selectedAllColumns.length > 0 ? (
              selectedAllColumns.map((column) => {
                const fieldKey = column.field || column.key;
                return (
                  <button
                    key={fieldKey}
                    type="button"
                    onClick={() => onColumnToggle?.(fieldKey)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border theme-border-primary theme-bg-secondary text-xs theme-text-primary hover:border-cyan-500/50"
                    title={`Remove ${fieldKey}`}
                  >
                    <span className="font-mono">{fieldKey}</span>
                    <X className="w-3 h-3 text-cyan-400" />
                  </button>
                );
              })
            ) : (
              <p className="text-xs theme-text-secondary py-1">No columns selected</p>
            )}
          </div>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 theme-text-secondary" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full pl-9 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
        />
      </div>

      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
              activeCategory === cat
                ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-semibold'
                : 'border-cyan-500/30 text-cyan-400 bg-transparent hover:border-cyan-400/60'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div>
        <p className="text-xs theme-text-secondary mb-2">
          Available ({filteredColumns.length - selectedFilteredColumns.length} shown)
        </p>
        <div className="rounded-lg border theme-border-primary theme-bg-primary p-2.5">
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
            {filteredColumns
              .filter((column) => !selectedColumns.includes(column.field || column.key))
              .map((column) => {
                const fieldKey = column.field || column.key;
                return (
                  <button
                    key={fieldKey}
                    type="button"
                    onClick={() => onColumnToggle?.(fieldKey)}
                    className="inline-flex items-center px-2.5 py-1 rounded-md border theme-border-primary theme-bg-secondary text-xs theme-text-secondary hover:border-cyan-500/40 hover:theme-text-primary font-mono"
                    title={`Select ${fieldKey}`}
                  >
                    {fieldKey}
                  </button>
                );
              })}
            {filteredColumns.length === 0 && (
              <p className="text-xs theme-text-secondary py-2 w-full text-center">
                No columns found matching &quot;{searchQuery}&quot;
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ColumnSelector;

