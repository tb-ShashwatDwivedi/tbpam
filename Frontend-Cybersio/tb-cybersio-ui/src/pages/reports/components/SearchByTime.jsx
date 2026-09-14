import React, { useState, useEffect } from 'react';

const DEFAULT_RELATIVE_OPTIONS = [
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
    case 'last_15_minutes': return '15m';
    case 'last_30_minutes': return '30m';
    case 'last_1_hour': return '1h';
    case 'last_24_hours': return '24h';
    case 'last_7_days': return '7d';
    case 'last_30_days': return '30d';
    case 'last_60_days': return '60d';
    case 'last_90_days': return '90d';
    case 'last_1_year': return '365d';
    default: return '24h';
  }
};

const SearchByTime = ({
  startDate: externalStartDate,
  endDate: externalEndDate,
  timeRangeType,
  onStartDateChange,
  onEndDateChange,
  onRelativeTimeChange,
  onModeChange,
  relativeOptions: relativeOptionsProp,
}) => {
  const relativeOptions = relativeOptionsProp?.length
    ? relativeOptionsProp
    : DEFAULT_RELATIVE_OPTIONS;
  const [mode, setMode] = useState(externalStartDate && externalEndDate ? 'absolute' : 'relative');
  const [relativeTime, setRelativeTime] = useState(() => {
    const mapped = mapTimeRangeTypeToRelative(timeRangeType);
    if (relativeOptions.some((o) => o.value === mapped)) return mapped;
    return relativeOptions[0]?.value || '24h';
  });
  const [startDate, setStartDate] = useState(externalStartDate || null);
  const [endDate, setEndDate] = useState(externalEndDate || null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [previousMode, setPreviousMode] = useState(null);

  const toUtcIsoFromLocalInput = (localValue) => {
    if (!localValue) return null;
    const [datePart, timePart = '00:00'] = localValue.split('T');
    const [year, month, day] = datePart.split('-').map(Number);
    const [hours, minutes] = timePart.split(':').map(Number);
    const localDate = new Date(year, month - 1, day, hours, minutes);
    if (Number.isNaN(localDate.getTime())) return null;
    return localDate.toISOString();
  };

  const formatDateForInput = (dateString) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch {
      return '';
    }
  };

  const handleStartDateAccept = (newValue) => {
    const utcDate = toUtcIsoFromLocalInput(newValue);
    setStartDate(utcDate);
    if (utcDate && endDate) {
      onRelativeTimeChange?.(null);
      onStartDateChange?.(utcDate);
      onEndDateChange?.(endDate);
    }
  };

  const handleEndDateAccept = (newValue) => {
    const utcDate = toUtcIsoFromLocalInput(newValue);
    setEndDate(utcDate);
    if (utcDate && startDate) {
      onRelativeTimeChange?.(null);
      onStartDateChange?.(startDate);
      onEndDateChange?.(utcDate);
    }
  };

  const handleRelativeTimeChange = (newValue) => {
    setRelativeTime(newValue);
    onRelativeTimeChange?.(newValue);
  };

  const handleModeChange = (newMode) => {
    setPreviousMode(mode);
    setMode(newMode);
    onModeChange?.(newMode);
    if (newMode === 'absolute') onRelativeTimeChange?.(null);
  };

  useEffect(() => {
    if (!isInitialized) {
      setIsInitialized(true);
      return;
    }
    if (previousMode && previousMode !== mode) {
      setPreviousMode(null);
      return;
    }

    if (mode === 'relative' && relativeTime) {
      const now = new Date();
      const past = new Date();
      const num = parseInt(relativeTime, 10);
      if (relativeTime.endsWith('m')) past.setMinutes(now.getMinutes() - num);
      if (relativeTime.endsWith('h')) past.setHours(now.getHours() - num);
      if (relativeTime.endsWith('d')) past.setDate(now.getDate() - num);
      onStartDateChange?.(past.toISOString());
      onEndDateChange?.(now.toISOString());
      onRelativeTimeChange?.(relativeTime);
    } else if (mode === 'absolute') {
      if (startDate && endDate) {
        const startDateObj = startDate instanceof Date ? startDate : new Date(startDate);
        const endDateObj = endDate instanceof Date ? endDate : new Date(endDate);
        if (Number.isNaN(startDateObj.getTime()) || Number.isNaN(endDateObj.getTime())) return;
        onRelativeTimeChange?.(null);
        onStartDateChange?.(startDateObj.toISOString());
        onEndDateChange?.(endDateObj.toISOString());
      }
    }
  }, [startDate, endDate, mode, relativeTime, isInitialized, previousMode]);

  useEffect(() => {
    if (externalStartDate && externalEndDate) {
      setMode('absolute');
      setStartDate(externalStartDate);
      setEndDate(externalEndDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!timeRangeType) return;
    if (externalStartDate && externalEndDate) return;
    setMode('relative');
    setRelativeTime(mapTimeRangeTypeToRelative(timeRangeType));
  }, [timeRangeType, externalStartDate, externalEndDate]);

  // Same layout as SIEM: single bordered row — value(s) on left, Relative/Absolute on right
  return (
    <div className="flex items-center gap-2 rounded-lg border theme-border-primary theme-bg-primary h-10 w-full min-w-0">
      <div className="flex-1 px-3 min-w-0">
        {mode === 'relative' && (
          <select
            value={relativeTime}
            onChange={(e) => handleRelativeTimeChange(e.target.value)}
            className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary cursor-pointer min-w-0"
          >
            {relativeOptions.map((option) => (
              <option key={option.value} value={option.value} className="theme-bg-primary theme-text-secondary">
                {option.label}
              </option>
            ))}
          </select>
        )}

        {mode === 'absolute' && (
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex-1 min-w-0">
              <input
                type="datetime-local"
                value={formatDateForInput(startDate)}
                onChange={(e) => handleStartDateAccept(e.target.value)}
                className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary placeholder-gray-500 min-w-0"
                style={{ colorScheme: 'auto' }}
                placeholder="Start"
              />
            </div>
            <span className="text-sm theme-text-secondary font-medium whitespace-nowrap">to</span>
            <div className="flex-1 min-w-0">
              <input
                type="datetime-local"
                value={formatDateForInput(endDate)}
                onChange={(e) => handleEndDateAccept(e.target.value)}
                className="w-full bg-transparent border-none outline-none text-sm theme-text-secondary placeholder-gray-500 min-w-0"
                style={{ colorScheme: 'auto' }}
                placeholder="End"
              />
            </div>
          </div>
        )}
      </div>

      <div className="w-px h-6 theme-bg-tertiary/80 flex-shrink-0" />

      <div className="px-3 flex-shrink-0">
        <select
          value={mode}
          onChange={(e) => handleModeChange(e.target.value)}
          className="bg-transparent border-none outline-none text-sm theme-text-secondary cursor-pointer whitespace-nowrap"
        >
          <option value="relative" className="theme-bg-primary">Relative</option>
          <option value="absolute" className="theme-bg-primary">Absolute</option>
        </select>
      </div>
    </div>
  );
};

export default SearchByTime;
