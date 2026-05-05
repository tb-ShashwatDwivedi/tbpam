// import React, { useState, useEffect } from "react";

// function SearchableFieldSelect({ label, options, value, onChange }) {
//   const [search, setSearch] = useState("");
//   const [showDropdown, setShowDropdown] = useState(false);
//   useEffect(() => {
//     if (!search && value) {
//       setSearch(value);
//     }
//   }, [value]);

//   const filteredOptions = options?.filter((opt) =>
//     opt.toLowerCase().includes(search.toLowerCase())
//   );

//   return (
//     <div className="w-full">
//       <label className="block text-sm font-medium theme-text-secondary mb-2">
//         {label}
//       </label>
//       <div className="relative">
//         <input
//           type="text"
//           value={search}
//           onChange={(e) => {
//             const val = e.target.value;
//             setSearch(val);
//             // If user clears the input, remove selection
//             if (val === "") onChange("");
//             setShowDropdown(true);
//           }}
//           onFocus={() => setShowDropdown(true)}
//           onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
//           placeholder="Search and select field..."
//           className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
//         />

//         {showDropdown && filteredOptions?.length > 0 && (
//           <div className="absolute z-10 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg max-h-60 overflow-y-auto scrollbar-hide">
//             {filteredOptions.map((opt) => (
//               <div
//                 key={opt}
//                 onMouseDown={(e) => e.preventDefault()}
//                 onClick={() => {
//                   onChange(opt);
//                   setSearch(opt);
//                   setShowDropdown(false);
//                 }}
//                 className="px-3 py-2 text-left hover:theme-bg-tertiary theme-text-primary cursor-pointer"
//               >
//                 {opt}
//               </div>
//             ))}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// export default SearchableFieldSelect;
// import React, { useState, useEffect } from "react";

// function SearchableFieldSelect({ label, options = [], value, onChange, disabled }) {
//   const [search, setSearch] = useState("");
//   const [showDropdown, setShowDropdown] = useState(false);

//   // Keep input in sync with parent value
//   useEffect(() => {
//     if (value) setSearch(value);
//     else setSearch(""); // Reset input when value cleared
//   }, [value]);

//   const filteredOptions = options.filter((opt) =>
//     opt.toLowerCase().includes(search.toLowerCase())
//   );

//   const handleInputChange = (e) => {
//     const val = e.target.value;
//     setSearch(val);

//     if (val === "") {
//       // Reset everything on clear
//       onChange("");
//       setShowDropdown(false);
//     } else {
//       setShowDropdown(true);
//     }
//   };

//   return (
//     <div className="w-full">
//       <label className="block text-sm font-medium theme-text-secondary mb-2">
//         {label}
//       </label>
//       <div className="relative">
//         <input
//           type="text"
//           value={search}
//           onChange={handleInputChange}
//           onFocus={() => !disabled && setShowDropdown(true)}
//           onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
//           placeholder={disabled ? "Select aggregation first..." : "Search and select field..."}
//           className={`w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
//             disabled ? "opacity-50 cursor-not-allowed" : ""
//           }`}
//           disabled={disabled}
//         />

//         {showDropdown && filteredOptions.length > 0 && (
//           <div className="absolute z-10 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg max-h-60 overflow-y-auto scrollbar-hide">
//             {filteredOptions.map((opt) => (
//               <div
//                 key={opt}
//                 onMouseDown={(e) => e.preventDefault()}
//                 onClick={() => {
//                   onChange(opt);
//                   setSearch(opt);
//                   setShowDropdown(false);
//                 }}
//                 className="px-3 py-2 text-left hover:theme-bg-tertiary theme-text-primary cursor-pointer"
//               >
//                 {opt}
//               </div>
//             ))}
//           </div>
//         )}

//         {/* No results message */}
//         {showDropdown && filteredOptions.length === 0 && (
//           <div className="absolute z-10 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg p-2 text-sm text-gray-500">
//             No results found
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// export default SearchableFieldSelect;
import React, { useState, useEffect } from "react";

function SearchableFieldSelect({ label, options = [], value, onChange, disabled }) {
  const [search, setSearch] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);

  // ✅ Keep input in sync with parent value
  useEffect(() => {
    if (!value) setSearch("");
    else setSearch(value);
  }, [value]);

  // Filter options based on search term
  const filteredOptions = options.filter((opt) =>
    opt.toLowerCase().includes(search.toLowerCase())
  );

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);

    if (val === "") {
      onChange(""); // ✅ clear parent value when input cleared
      setShowDropdown(false);
    } else {
      setShowDropdown(true);
    }
  };

  return (
    <div className="w-full">
      <label className="block text-sm font-medium theme-text-secondary mb-2">
        {label}
      </label>
      <div className="relative">
        <input
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={() => !disabled && setShowDropdown(true)}
          onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
          placeholder={
            disabled
              ? "Select aggregation first..."
              : "Search and select field..."
          }
          className={`w-full px-3 py-2 border rounded-md theme-border-primary theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
            disabled ? "opacity-50 cursor-not-allowed" : ""
          }`}
          disabled={disabled}
        />

        {/* Dropdown list */}
        {showDropdown && filteredOptions.length > 0 && (
          <div className="absolute z-10 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg max-h-60 overflow-y-auto scrollbar-hide">
            {filteredOptions.map((opt) => (
              <div
                key={opt}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(opt);
                  setSearch(opt);
                  setShowDropdown(false);
                }}
                className="px-3 py-2 text-left hover:theme-bg-tertiary theme-text-primary cursor-pointer"
              >
                {opt}
              </div>
            ))}
          </div>
        )}

        {/* No results found */}
        {showDropdown && filteredOptions.length === 0 && (
          <div className="absolute z-10 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg p-2 text-sm text-gray-500">
            No results found
          </div>
        )}
      </div>
    </div>
  );
}

export default SearchableFieldSelect;


