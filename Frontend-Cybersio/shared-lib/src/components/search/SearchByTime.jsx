import React, { useState, useEffect } from 'react';

const SearchByTime = ({ 
    startDate: externalStartDate, 
    endDate: externalEndDate, 
    timeRangeType,
    onStartDateChange, 
    onEndDateChange,
    onRelativeTimeChange,
    onRefreshTimerChange ,
    refresh,
    onModeChange
}) => {
    const relativeOptions = [
        { label: 'Last 15 minutes', value: '15m' },
        { label: 'Last 30 minutes', value: '30m' },
        { label: 'Last 1 hour', value: '1h' },
        { label: 'Last 24 hours', value: '24h' },
        { label: 'Last 7 days', value: '7d' },
        { label: 'Last 30 days', value: '30d' },
        { label: 'Last 90 days', value: '90d' },
        { label: 'Last 1 year', value: '365d' },
    ];

    const mapTimeRangeTypeToRelative = (rangeType) => {
        switch (rangeType) {
            case 'last_15_minutes':
                return '15m';
            case 'last_30_minutes':
                return '30m';
            case 'last_1_hour':
                return '1h';
            case 'last_24_hours':
                return '24h';
            case 'last_7_days':
                return '7d';
            case 'last_30_days':
                return '30d';
            case 'last_90_days':
                return '90d';
            case 'last_1_year':
                return '365d';
            default:
                return '24h';
        }
    };

    const [mode, setMode] = useState(externalStartDate && externalEndDate ? 'absolute' : 'relative');
    const [relativeTime, setRelativeTime] = useState(mapTimeRangeTypeToRelative(timeRangeType));
    const [startDate, setStartDate] = useState(externalStartDate || null);
    const [endDate, setEndDate] = useState(externalEndDate || null);
    const [isInitialized, setIsInitialized] = useState(false);
    const [previousMode, setPreviousMode] = useState(null);

    const handleStartDateAccept = (newValue) => {
        // console.log('SearchByTime - handleStartDateAccept called with:', newValue);
        // Convert to UTC ISO string if it's a valid date
        const utcDate = newValue ? new Date(newValue).toISOString() : null;
        // console.log('SearchByTime - converted to UTC ISO:', utcDate);
        setStartDate(utcDate);
        
        // Only trigger API call if both start and end dates are provided
        if (utcDate && endDate) {
            if (onStartDateChange) onStartDateChange(utcDate);
            if (onEndDateChange) onEndDateChange(endDate);
        }
    };

    const handleEndDateAccept = (newValue) => {
        // console.log('SearchByTime - handleEndDateAccept called with:', newValue);
        // Convert to UTC ISO string if it's a valid date
        const utcDate = newValue ? new Date(newValue).toISOString() : null;
        // console.log('SearchByTime - converted to UTC ISO:', utcDate);
        setEndDate(utcDate);
        
        // Only trigger API call if both start and end dates are provided
        if (utcDate && startDate) {
            if (onStartDateChange) onStartDateChange(startDate);
            if (onEndDateChange) onEndDateChange(utcDate);
        }
    };

    // Helper function to format date for datetime-local input
    const formatDateForInput = (dateString) => {
        if (!dateString) return '';
        try {
            const date = new Date(dateString);
            // Format as YYYY-MM-DDTHH:mm for datetime-local input
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            return `${year}-${month}-${day}T${hours}:${minutes}`;
        } catch (e) {
            console.error('Error formatting date:', e);
            return '';
        }
    };

    const handleRelativeTimeChange = (newValue) => {
        // console.log('SearchByTime - handleRelative/TimeChange called with:', newValue);
        setRelativeTime(newValue);
        if (onRelativeTimeChange) onRelativeTimeChange(newValue);
    };

    const handleModeChange = (newMode) => {
        setPreviousMode(mode);
        setMode(newMode);
        if (onModeChange) onModeChange(newMode);
        if (newMode === 'absolute') {
            setStartDate(null);
            setEndDate(null);
            // Don't trigger API calls when switching to absolute mode without dates
            // The API will be called when dates are actually selected
        }
    };

    useEffect(() => {
        if (!isInitialized) {
            setIsInitialized(true);
            return;
        }

        // Prevent effect from running on mode switch
        if (previousMode && previousMode !== mode) {
            setPreviousMode(null);
            return;
        }

        // console.log('SearchByTime - useEffect triggered with mode:', mode, 'relativeTime:', relativeTime);
        
        if (mode === 'relative' && relativeTime) {
            const now = new Date();
            let past = new Date();
            const num = parseInt(relativeTime);
            
            if (relativeTime.endsWith('m')) past.setMinutes(now.getMinutes() - num);
            if (relativeTime.endsWith('h')) past.setHours(now.getHours() - num);
            if (relativeTime.endsWith('d')) past.setDate(now.getDate() - num);
            
            // Ensure both dates are in UTC ISO string format
            const startDateISO = past.toISOString();
            const endDateISO = now.toISOString();

            // console.log('SearchByTime - calculated time range (UTC ISO):', { startDateISO, endDateISO });

            // Always push the derived range in relative mode
            // Also store relativeTime in parent so refresh can recalculate
            if (onRelativeTimeChange) onRelativeTimeChange(relativeTime);
            if (onStartDateChange) onStartDateChange(startDateISO);
            if (onEndDateChange) onEndDateChange(endDateISO);
        } else if (mode === 'absolute') {
            if (startDate && endDate) {
                // Ensure we have Date objects before calling toISOString
                const startDateObj = startDate instanceof Date ? startDate : new Date(startDate);
                const endDateObj = endDate instanceof Date ? endDate : new Date(endDate);
                
                const startDateISO = startDateObj.toISOString();
                const endDateISO = endDateObj.toISOString();
                
                // Always push the absolute range when both are present
                if (onStartDateChange) onStartDateChange(startDateISO);
                if (onEndDateChange) onEndDateChange(endDateISO);
            } else {
                // Don't trigger API calls when both dates are not provided
                // This prevents unnecessary API requests when switching to absolute mode
                // or when only one date is selected
            }
        }
    }, [startDate, endDate, mode, relativeTime, isInitialized, previousMode]);

    // Initialize from params once, but don't keep forcing absolute mode so user can switch to relative
    useEffect(() => {
        if (externalStartDate && externalEndDate) {
            setMode('absolute');
            setStartDate(externalStartDate);
            setEndDate(externalEndDate);
        }
        // run once on mount
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!timeRangeType) return;
        if (externalStartDate && externalEndDate) return;
        setMode('relative');
        setRelativeTime(mapTimeRangeTypeToRelative(timeRangeType));
    }, [timeRangeType, externalStartDate, externalEndDate]);



    return (
        <div className="flex items-center gap-2 theme-bg-primary rounded-lg theme-border-primary border h-10 w-full min-w-0">
            {/* Time Content */}
            <div className="flex-1 px-3 min-w-0">
                {mode === 'relative' && (
                    <div className="w-full min-w-0">
                        <select
                            value={relativeTime}
                            onChange={(e) => handleRelativeTimeChange(e.target.value)}
                            className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary cursor-pointer min-w-0"
                        >
                            {relativeOptions.map((option) => (
                                <option 
                                    key={option.value} 
                                    value={option.value}
                                    className="theme-bg-primary theme-text-secondary"
                                >
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {mode === 'absolute' && (
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="flex-1 min-w-0">
                            <input
                                type="datetime-local"
                                value={formatDateForInput(startDate)}
                                onChange={(e) => handleStartDateAccept(e.target.value)}
                                className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary placeholder-gray-500 dark:placeholder-gray-400 min-w-0"
                                style={{
                                    colorScheme: 'auto'
                                }}
                                placeholder="Start"
                            />
                        </div>
                        
                        <span className="text-sm theme-text-secondary font-medium whitespace-nowrap">to</span>
                        
                        <div className="flex-1 min-w-0">
                            <input
                                type="datetime-local"
                                value={formatDateForInput(endDate)}
                                onChange={(e) => handleEndDateAccept(e.target.value)}
                                className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary placeholder-gray-500 dark:placeholder-gray-400 min-w-0"
                                style={{
                                    colorScheme: 'auto'
                                }}
                                placeholder="End"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Vertical Divider */}
            <div className="w-px h-6 bg-gray-300 dark:bg-gray-600 flex-shrink-0" />

            {/* Mode Selection */}
            <div className="px-3 flex-shrink-0">
                <select
                    value={mode}
                    onChange={(e) => handleModeChange(e.target.value)}
                    className="bg-transparent border-none outline-none text-sm theme-text-secondary cursor-pointer whitespace-nowrap"
                >
                    <option value="relative" className="theme-bg-primary theme-text-secondary">Relative</option>
                    <option value="absolute" className="theme-bg-primary theme-text-secondary">Absolute</option>
                </select>
            </div>
        </div>
    );
};

export default SearchByTime; 
