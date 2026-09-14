import React, { useState, useEffect, useRef } from 'react';
import { Plus, X, Edit3 } from 'lucide-react';
import SearchInput from './SearchInput';
import SearchByTime from './SearchByTime';
// import FilterContent from './FilterContent';
import TqlContent from './TqlContent';
import Popup from '../Common/Popup';


const SearchBar = ({
    // Search state props
    search: externalSearch,
    setSearch: externalSetSearch,

    // Time props
    onStartDateChange,
    onEndDateChange,
    onRelativeTimeChange,
    onSearchQueryChange,
    onRefreshTimerChange,

    // Filter props
    filters = [],
    onFiltersChange,

    // Additional props
    agentId,


    sidebarIcon = false,

    // UI props
    ruleGroups = [],
    currentPath,
    dynamicButton = true,
    buttonText = "Search",
    // Defaults from params (to show absolute mode with provided dates)
    defaultStartDate,
    defaultEndDate,
    refresh,
    showAddFilter = true,
    placeholder = "Search...",
    searchHistory = "siemRecentSearches",
}) => {
    // Internal state
    const [internalSearch, setInternalSearch] = useState(externalSearch || '');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isTqlOpen, setIsTqlOpen] = useState(false);
    const [startDate, setStartDate] = useState(defaultStartDate || null);
    const [endDate, setEndDate] = useState(defaultEndDate || null);
    const [relativeTime, setRelativeTime] = useState('24h');
    const [isSearchBtn, setIsSearchBtn] = useState(false);
    const [isSearchButtonClicked, setIsSearchButtonClicked] = useState(false);
    const [editingFilterIndex, setEditingFilterIndex] = useState(null);
    const searchButtonRef = useRef(null);

    // Use internal search state if external is not provided
    const search = externalSearch !== undefined ? externalSearch : internalSearch;
    const setSearch = externalSetSearch || setInternalSearch;

    // Sync internal search state with external search state
    useEffect(() => {
        if (externalSearch !== undefined) {
            setInternalSearch(externalSearch);
        }
    }, [externalSearch]);

    // Sync defaults from params into local state when they change
    useEffect(() => {
        if (defaultStartDate) setStartDate(defaultStartDate);
        if (defaultEndDate) setEndDate(defaultEndDate);
    }, [defaultStartDate, defaultEndDate]);

    // If defaults are provided from params, initialize parent with absolute range and trigger a single refresh
    useEffect(() => {
        if (defaultStartDate && defaultEndDate) {
            if (onStartDateChange) onStartDateChange(defaultStartDate);
            if (onEndDateChange) onEndDateChange(defaultEndDate);
            if (onRefreshTimerChange) onRefreshTimerChange();
        }
        // run once
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleTqlClick = () => {
        setIsTqlOpen(true);
    };

    const handleTqlClose = () => {
        setIsTqlOpen(false);
    };

    const handleFilterClick = () => {
        // If we were editing, clear the editing state
        if (editingFilterIndex !== null) {
            setEditingFilterIndex(null);
        }
        setIsFilterOpen(true);
    };

    const handleFilterClose = () => {
        setIsFilterOpen(false);
        setEditingFilterIndex(null);
    };

    const handleSearchFieldBlur = (event) => {
        // Check if the click target is the search button
        const relatedTarget = event.relatedTarget;
        if (relatedTarget && searchButtonRef.current && searchButtonRef.current.contains(relatedTarget)) {
            // Don't blur if clicking the search button
            return;
        }

        // Only blur if search button wasn't clicked
        if (!isSearchButtonClicked) {
            setIsSearchBtn(false);
        }
    };

    const handleFilterSave = (filterData) => {
        let newFilters;
        if (editingFilterIndex !== null) {
            // Update existing filter
            newFilters = [...filters];
            newFilters[editingFilterIndex] = filterData;
        } else {
            // Add new filter
            newFilters = [...filters, filterData];
        }

        if (onFiltersChange) {
            onFiltersChange(newFilters);
        }
        handleFilterClose();
    };

    const handleRemoveFilter = (index) => {
        const newFilters = filters.filter((_, i) => i !== index);
        if (onFiltersChange) {
            onFiltersChange(newFilters);
        }
    };

    const handleEditFilter = (index) => {
        setEditingFilterIndex(index);
        setIsFilterOpen(true);
    };

    const handleStartDateChange = (date) => {
        console.log('SearchBar - handleStartDateChange called with:', date);
        setStartDate(date);
        if (onStartDateChange) {
            console.log('SearchBar - calling onStartDateChange with UTC ISO:', date);
            onStartDateChange(date);
        }
        // Don't trigger API request automatically
    };

    const handleEndDateChange = (date) => {
        console.log('SearchBar - handleEndDateChange called with:', date);
        setEndDate(date);
        if (onEndDateChange) {
            console.log('SearchBar - calling onEndDateChange with UTC ISO:', date);
            onEndDateChange(date);
        }
        // Don't trigger API request automatically
    };

    const handleRelativeTimeChange = (time) => {
        console.log('SearchBar - handleRelativeTimeChange called with:', time);
        setRelativeTime(time);
        if (onRelativeTimeChange) {
            console.log('SearchBar - calling onRelativeTimeChange with:', time);
            onRelativeTimeChange(time);
        }
        // Don't trigger API request automatically
    };

    const handleRefreshTimer = () => {
        // Only trigger API request when explicitly called (button click)
        // Don't trigger automatically on time changes
        if (onRefreshTimerChange) {
            console.log('SearchBar - calling onRefreshTimerChange');
            onRefreshTimerChange();
        }
    };


    const location = window.location;
    const currentPathValue = currentPath || location.pathname.split('/').pop();

    return (
        <div className="flex flex-col gap-4">
            <div className="flex w-full gap-4">
                {/* Search Box */}
                <div className="flex-1 min-w-0">
                    <SearchInput
                        onSearch={(searchTerm) => {
                            // Only trigger search on button click
                            if (onSearchQueryChange) {
                                onSearchQueryChange(searchTerm);
                            }
                            // Trigger API request only on button click
                            if (onRefreshTimerChange) {
                                onRefreshTimerChange();
                            }
                        }}
                        placeholder={placeholder}
                        dynamicButton={dynamicButton}
                        buttonText={buttonText}
                        onTqlClick={handleTqlClick}
                        onFocus={() => setIsSearchBtn(true)}
                        onBlur={handleSearchFieldBlur}
                        searchButtonRef={searchButtonRef}
                        isSearchBtn={isSearchBtn}
                        setIsSearchButtonClicked={setIsSearchButtonClicked}
                        value={search}
                        onChange={(newValue) => {
                            setSearch(newValue);
                        }}
                        searchHistory={searchHistory}
                    />
                </div>

                {/* Time Filter */}
                <div className="flex-1 min-w-0">
                    <SearchByTime
                        startDate={startDate}
                        endDate={endDate}
                        onStartDateChange={handleStartDateChange}
                        onEndDateChange={handleEndDateChange}
                        onRelativeTimeChange={handleRelativeTimeChange}
                        onRefreshTimerChange={handleRefreshTimer}
                        refresh={refresh}
                    />
                </div>
            </div>

            {/* Filters Row */}
            {/* {
                showAddFilter && (
                    <div className={`flex gap-4 items-center flex-wrap ${sidebarIcon ? 'pl-8' : ''}`}>
                        <div className="flex flex-col gap-1">
                            <button
                                onClick={handleFilterClick}
                                className="flex items-center hover:cursor-pointer gap-2 text-sm theme-text-secondary hover:theme-text-primary transition-colors"
                            >
                                <Plus className="w-4 h-4" />
                                Add filter
                            </button>
                            {filters.length > 0 && (
                                <span className="text-xs theme-text-secondary">
                                    Click on any filter to edit it
                                </span>
                            )}
                        </div>
                        {filters.map((filter, index) => (
                            <div
                                key={index}
                                onClick={() => handleEditFilter(index)}
                                className={`flex items-center gap-2 rounded px-3 py-1 h-9 border shadow-sm cursor-pointer transition-colors ${editingFilterIndex === index
                                    ? 'theme-bg-blue-100 dark:theme-bg-blue-900/30 theme-border-blue-300 dark:theme-border-blue-600'
                                    : 'theme-bg-tertiary theme-border-primary hover:theme-bg-primary'
                                    }`}
                            >
                                <Edit3 className="w-3 h-3 theme-text-secondary" />
                                <span className="text-sm theme-text-secondary">
                                    {filter.query}
                                </span>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveFilter(index);
                                    }}
                                    className="p-1 hover:theme-bg-secondary rounded transition-colors"
                                >
                                    <X className="w-3 h-3 theme-text-secondary" />
                                </button>
                            </div>
                        ))}
                    </div>
                )
            } */}


            <Popup
                isOpen={isFilterOpen}
                onClose={handleFilterClose}
                title={editingFilterIndex !== null ? "Edit Filter" : "Add Filter"}
                height='30vh'
                width='90vw'
                position='center'
            >

                {/* <FilterContent
                    onSave={handleFilterSave}
                    onCancel={handleFilterClose}
                    setRefresh={handleRefreshTimer}
                    existingFilter={editingFilterIndex !== null ? filters[editingFilterIndex] : null}
                    isEditing={editingFilterIndex !== null}
                /> */}

            </Popup>



            {/* TQL Popup */}
            <Popup
                isOpen={isTqlOpen}
                onClose={handleTqlClose}
                title="Search Syntax Guide"
                // height='30vh' 
                width='50vw'
                position='center'
            >
                <TqlContent />
            </Popup>
        </div>
    );
};

export default SearchBar; 