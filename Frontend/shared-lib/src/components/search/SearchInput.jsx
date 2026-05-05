import React, { useState, useRef, useEffect } from 'react';
import { Search } from 'lucide-react';

const SearchInput = ({
    onSearch,
    placeholder = "Search...",
    dynamicButton = false,
    onTqlClick = null,
    onFocus = null,
    onBlur = null,
    searchButtonRef = null,
    isSearchBtn = false,
    setIsSearchButtonClicked = null,
    value = '',
    onChange = null
}) => {
    const internalSearchButtonRef = useRef(null);
    const inputRef = useRef(null);
    
    // Use provided ref or internal ref
    const buttonRef = searchButtonRef || internalSearchButtonRef;

    const handleSearch = (e) => {
        e.preventDefault();
        const inputValue = onChange ? value : inputRef.current?.value || '';
        
        if (onSearch) {
            // Always pass the current value (even if empty) to clear previous searches
            onSearch(inputValue);
        }
    };

    const handleSearchFieldBlur = (event) => {
        if (onBlur) {
            onBlur(event);
        } else {
            // Default blur behavior
            setTimeout(() => {
                if (!buttonRef.current?.contains(document.activeElement)) {
                    if (setIsSearchButtonClicked) {
                        setIsSearchButtonClicked(false);
                    }
                }
            }, 100);
        }
    };

    const handleSearchFieldFocus = () => {
        if (onFocus) {
            onFocus();
        }
    };

    const handleTqlClick = () => {
        if (onTqlClick) {
            onTqlClick();
        }
    };

    return (
        <div className="flex items-center gap-2 theme-bg-primary rounded-lg theme-border-primary border h-10 w-full">
            {/* Search Field */}
            <div className="flex-1 px-3">
                <form onSubmit={handleSearch}>
                    <input
                        ref={inputRef}
                        type="text"
                        placeholder={placeholder}
                        value={onChange ? value : undefined}
                        onChange={(e) => onChange && onChange(e.target.value)}
                        onFocus={handleSearchFieldFocus}
                        onBlur={handleSearchFieldBlur}
                        className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary placeholder-gray-500 dark:placeholder-gray-400"
                    />
                </form>
            </div>

            {/* Vertical Divider */}
            <div className="w-px h-6 bg-gray-300 dark:bg-gray-600" />

            {/* Button */}
            <div className="flex items-center">
                {dynamicButton ? (
                    // Dynamic button that changes between Search and TQL
                    isSearchBtn ? (
                        <button
                            type="submit"
                            onClick={handleSearch}
                            ref={buttonRef}
                            className="px-3 flex items-center hover:cursor-pointer dark:hover:bg-blue-900/20 rounded transition-colors"
                        >
                            <Search className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                        </button>
                    ) : (
                        <button
                            onClick={handleTqlClick}
                            className="px-4 py-1 text-sm theme-text-secondary hover:cursor-pointer dark:hover:bg-gray-800 rounded transition-colors"
                        >
                            TQL
                        </button>
                    )
                ) : (
                    // Static button with custom text
                    <button
                        type="submit"
                        onClick={handleSearch}
                        className="px-3 flex items-center hover:cursor-pointer dark:hover:bg-blue-900/20 rounded transition-colors"
                    >
                        <Search className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                    </button>
                )}
            </div>
        </div>
    );
};

export default SearchInput; 