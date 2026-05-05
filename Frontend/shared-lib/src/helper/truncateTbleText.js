 // Helper function to truncate text based on column width
export const truncateText = (text, columnWidth, maxChars = 50) => {
   if (typeof text !== 'string') return text;

   // More accurate character width calculation (depends on font)
   const charWidth = 7; // Slightly smaller for better accuracy
   const reservedSpace = 8; // Minimal reserved space for padding and resize handle
   const availableChars = Math.floor((columnWidth - reservedSpace) / charWidth);

   // Don't truncate unless we're really tight on space
   if (availableChars >= text.length) return text;
   
   // Only truncate when we absolutely need to
   const maxLength = Math.max(availableChars - 3, 3); // Reserve 3 chars for "..."

   if (maxLength < 3) return '...'; // If too narrow, just show ellipsis

   return text.substring(0, maxLength) + '...';
 };