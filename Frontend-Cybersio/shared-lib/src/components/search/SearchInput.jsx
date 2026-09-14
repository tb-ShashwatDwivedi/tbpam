import React, { useState, useRef, useEffect } from "react";
import { Search } from "lucide-react";

const SearchInput = ({
    onSearch,
    placeholder = "Search...",
    dynamicButton = false,
    onTqlClick = null,
    value = "",
    onChange = null,
    searchHistory = "siemRecentSearches",
}) => {
    const inputRef = useRef(null);
    const buttonRef = useRef(null);
    const wrapperRef = useRef(null);

    const [showSuggestions, setShowSuggestions] = useState(false);
    const [recentSearches, setRecentSearches] = useState([]);
    const [filteredSuggestions, setFilteredSuggestions] = useState([]);
    const [inputValue, setInputValue] = useState(value || "");
    const [isSearchBtn, setIsSearchBtn] = useState(false); // 👈 dynamic toggle state

    // Load searches from localStorage
    useEffect(() => {
        const saved = JSON.parse(localStorage.getItem(searchHistory)) || [];
        setRecentSearches(saved);
        setFilteredSuggestions(saved);
    }, []);

    // Hide suggestions when clicking outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (
                wrapperRef.current &&
                !wrapperRef.current.contains(e.target) &&
                !buttonRef.current?.contains(e.target)
            ) {
                setShowSuggestions(false);
                setIsSearchBtn(false); // 👈 reset to TQL when clicking outside
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Save search and keep limit 10
    const saveSearch = (term) => {
        if (!term.trim()) return;
        let updated = [term, ...recentSearches.filter((t) => t !== term)];
        if (updated.length > 10) updated = updated.slice(0, 10);
        setRecentSearches(updated);
        localStorage.setItem(searchHistory, JSON.stringify(updated));
    };

    // Handle search submit
    // const handleSearch = (e) => {
    //   e.preventDefault();
    //   const term = onChange ? value : inputValue;
    //   if (!term.trim()) return;

    //   saveSearch(term);
    //   onSearch?.(term);
    //   setShowSuggestions(false);
    //   setIsSearchBtn(false); // after searching, go back to TQL
    // };
    const handleSearch = (e) => {
        e.preventDefault();

        // Always read from actual DOM input
        const term = inputRef.current?.value.trim() || "";

        // Always update controlled state if onChange exists
        if (onChange) onChange(term);

        // Call search handler even if input is empty — this allows resetting results
        onSearch?.(term);

        // Save only non-empty searches
        if (term) saveSearch(term);

        setShowSuggestions(false);
        setIsSearchBtn(false);
    };

    // Handle focus → show search button + suggestions
    const handleFocus = () => {
        setIsSearchBtn(true);
        if (recentSearches.length > 0) setShowSuggestions(true);
    };

    // Typing + filtering logic
    const handleChange = (e) => {
        const val = e.target.value;
        setInputValue(val);
        if (onChange) onChange(val);

        if (val.trim() === "") {
            setFilteredSuggestions(recentSearches);
            setShowSuggestions(true);
        } else {
            const filtered = recentSearches.filter((term) =>
                term.toLowerCase().includes(val.toLowerCase())
            );
            setFilteredSuggestions(filtered);
            setShowSuggestions(true);
        }
    };

    const handleSelectSuggestion = (term) => {
        setInputValue(term);
        if (onChange) onChange(term);
        onSearch?.(term);
        setShowSuggestions(false);
        setIsSearchBtn(false);
    };

    const handleTqlClick = () => {
        onTqlClick?.();
    };

    return (
        <div ref={wrapperRef} className="relative w-full">
            <form
                onSubmit={handleSearch}
                className="flex items-center gap-2 theme-bg-primary rounded-lg theme-border-primary border h-10 w-full"
            >
                {/* Input Field */}
                <div className="flex-1 px-3">
                    <input
                        ref={inputRef}
                        type="text"
                        placeholder={placeholder}
                        value={onChange ? value : inputValue}
                        onChange={handleChange}
                        onFocus={handleFocus}
                        className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary placeholder-gray-500 dark:placeholder-gray-400"
                    />
                </div>

                {/* Divider */}
                <div className="w-px h-6 bg-gray-300 dark:bg-gray-600" />

                {/* Dynamic / Static Button */}
                <div ref={buttonRef}>
                    {dynamicButton ? (
                        isSearchBtn ? (
                            <button
                                type="submit"
                                onClick={handleSearch}
                                className="px-3 flex items-center hover:cursor-pointer dark:hover:bg-blue-900/20 rounded transition-colors"
                            >
                                <Search className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={handleTqlClick}
                                className="px-4 py-1 text-sm theme-text-secondary hover:cursor-pointer dark:hover:bg-gray-800 rounded transition-colors"
                            >
                                TQL
                            </button>
                        )
                    ) : (
                        <button
                            type="submit"
                            onClick={handleSearch}
                            className="px-3 flex items-center hover:cursor-pointer dark:hover:bg-blue-900/20 rounded transition-colors"
                        >
                            <Search className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                        </button>
                    )}
                </div>
            </form>

            {/* Suggestions */}
            {showSuggestions && (
                <div className="absolute top-11 left-0 w-full bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg shadow-lg z-10 max-h-48 overflow-y-auto">
                    {filteredSuggestions.length > 0 ? (
                        filteredSuggestions.map((term, idx) => (
                            <div
                                key={idx}
                                onMouseDown={() => handleSelectSuggestion(term)}
                                className="px-3 py-2 text-sm cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 theme-text-secondary"
                            >
                                {term}
                            </div>
                        ))
                    ) : (
                        // <div className="px-3 py-2 text-sm text-gray-400 dark:text-gray-500">
                        //   No recent searches
                        // </div>
                        null
                    )}
                </div>
            )}
        </div>
    );
};

export default SearchInput;