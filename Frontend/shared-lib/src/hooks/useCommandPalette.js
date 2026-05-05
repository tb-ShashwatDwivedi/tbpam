// import { useState, useEffect, useCallback } from 'react';
// import { debounce } from '../utils/performance';

// export function useCommandPalette() {
//   const [isOpen, setIsOpen] = useState(false);
//   const [query, setQuery] = useState('');

//   // Global keyboard shortcuts
//   useEffect(() => {
//     const handleKeyDown = (e) => {
//       // Ctrl/Cmd + K to open command palette
//       if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
//         e.preventDefault();
//         setIsOpen(true);
//       }
      
//       // ESC to close command palette
//       if (e.key === 'Escape' && isOpen) {
//         e.preventDefault();
//         setIsOpen(false);
//       }
//     };

//     window.addEventListener('keydown', handleKeyDown);
//     return () => window.removeEventListener('keydown', handleKeyDown);
//   }, [isOpen]);

//   const openPalette = useCallback(() => setIsOpen(true), []);
//   const closePalette = useCallback(() => {
//     setIsOpen(false);
//     setQuery('');
//   }, []);

//   // Debounced search to improve performance
//   const debouncedSetQuery = useCallback(
//     debounce((value) => setQuery(value), 150),
//     []
//   );

//   return {
//     isOpen,
//     query,
//     openPalette,
//     closePalette,
//     setQuery: debouncedSetQuery
//   };
// }

// // Hook for search functionality within components
// export function useSearch(items, searchKeys = ['name']) {
//   const [searchTerm, setSearchTerm] = useState('');
//   const [filteredItems, setFilteredItems] = useState(items);

//   // Debounced search function
//   const debouncedSearch = useCallback(
//     debounce((term, itemList) => {
//       if (!term.trim()) {
//         setFilteredItems(itemList);
//         return;
//       }

//       const filtered = itemList.filter(item => {
//         return searchKeys.some(key => {
//           const value = key.split('.').reduce((obj, prop) => obj?.[prop], item);
//           return value?.toString().toLowerCase().includes(term.toLowerCase());
//         });
//       });

//       setFilteredItems(filtered);
//     }, 200),
//     [searchKeys]
//   );

//   // Update filtered items when search term or items change
//   useEffect(() => {
//     debouncedSearch(searchTerm, items);
//   }, [searchTerm, items, debouncedSearch]);

//   const handleSearch = useCallback((term) => {
//     setSearchTerm(term);
//   }, []);

//   const clearSearch = useCallback(() => {
//     setSearchTerm('');
//     setFilteredItems(items);
//   }, [items]);

//   return {
//     searchTerm,
//     filteredItems,
//     handleSearch,
//     clearSearch,
//     hasResults: filteredItems.length > 0,
//     resultCount: filteredItems.length
//   };
// }

// // Hook for keyboard navigation in lists
// export function useKeyboardNavigation(items, onSelect) {
//   const [selectedIndex, setSelectedIndex] = useState(0);

//   useEffect(() => {
//     const handleKeyDown = (e) => {
//       switch (e.key) {
//         case 'ArrowDown':
//           e.preventDefault();
//           setSelectedIndex(prev => 
//             prev < items.length - 1 ? prev + 1 : 0
//           );
//           break;
//         case 'ArrowUp':
//           e.preventDefault();
//           setSelectedIndex(prev => 
//             prev > 0 ? prev - 1 : items.length - 1
//           );
//           break;
//         case 'Enter':
//           e.preventDefault();
//           if (items[selectedIndex] && onSelect) {
//             onSelect(items[selectedIndex]);
//           }
//           break;
//         case 'Home':
//           e.preventDefault();
//           setSelectedIndex(0);
//           break;
//         case 'End':
//           e.preventDefault();
//           setSelectedIndex(items.length - 1);
//           break;
//       }
//     };

//     window.addEventListener('keydown', handleKeyDown);
//     return () => window.removeEventListener('keydown', handleKeyDown);
//   }, [items, selectedIndex, onSelect]);

//   // Reset selection when items change
//   useEffect(() => {
//     setSelectedIndex(0);
//   }, [items]);

//   return {
//     selectedIndex,
//     setSelectedIndex
//   };
// } 