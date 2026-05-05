import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FormSelect = React.forwardRef(({
  label,
  options = [],
  value,
  onChange,
  onBlur,
  error,
  required = false,
  disabled = false,
  placeholder = 'Select an option',
  className = '',
  helpText,
  size = 'md',
  id,
  ...props
}, ref) => {
  // Generate a unique ID for the select if not provided
  const selectId = id || `form-select-${Math.random().toString(36).substr(2, 9)}`;

  const sizeClasses = {
    sm: 'px-3 py-2 text-sm min-h-[36px]',
    md: 'px-4 py-3 text-base min-h-[44px]',
    lg: 'px-4 py-4 text-lg min-h-[52px]'
  };

  const selectClasses = `
    w-full text-left rounded-lg border transition-all duration-200 ease-in-out appearance-none
    ${sizeClasses[size]}
    pr-12
    ${error
      ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20'
      : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20'
    }
    ${disabled
      ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950'
      : 'hover:border-gray-400 dark:hover:border-gray-600 cursor-pointer'
    }
    text-gray-900 dark:text-white
    focus:outline-none focus:ring-2
    shadow-sm
    ${className}
  `.trim().replace(/\s+/g, ' ');

  // Custom dropdown for single-select mode
  const isMultiple = !!props.multiple;
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setHighlightIndex(-1);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const selectedOption = options.find(o => o.value === value);

  function handleSelect(val, index) {
    if (disabled) return;
    const syntheticEvent = { target: { value: val } };
    onChange && onChange(syntheticEvent);
    setOpen(false);
    setHighlightIndex(index ?? -1);
  }

  function onKeyDown(e) {
    if (disabled || isMultiple) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex(prev => Math.min((prev < 0 ? -1 : prev) + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex(prev => Math.max((prev < 0 ? options.length : prev) - 1, 0));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else if (highlightIndex >= 0) {
        const opt = options[highlightIndex];
        handleSelect(opt?.value, highlightIndex);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setHighlightIndex(-1);
    }
  }

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
        >
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}

      {/* Multiple mode: keep native select for accessibility */}
      {isMultiple ? (
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            disabled={disabled}
            className={selectClasses}
            multiple
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options.map((option, index) => (
              <option key={index} value={option.value}>
                {option.label || option.text}
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-gray-400 pointer-events-none" />
        </div>
      ) : (
        // Single-select: custom dropdown
        <div className="relative" ref={containerRef}>
          <button
            ref={ref}
            type="button"
            disabled={disabled}
            className={`${selectClasses} w-1/2`}
            onClick={() => !disabled && setOpen(o => !o)}
            onKeyDown={onKeyDown}
          >
            {selectedOption ? (selectedOption.label || selectedOption.text) : (placeholder || 'Select...')}
          </button>
          <ChevronDown 
            className={`absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-gray-400 pointer-events-none transition-transform ${open ? 'rotate-180' : ''}`} 
          />
          {open && (
            <div className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg shadow-lg max-h-60 overflow-auto">
              {options.map((option, index) => {
                const isSelected = option.value === value;
                const isHighlighted = index === highlightIndex;
                return (
                  <button
                    key={index}
                    type="button"
                    onMouseEnter={() => setHighlightIndex(index)}
                    onClick={() => handleSelect(option.value, index)}
                    className={`
                      w-full text-left px-4 py-2
                      ${isHighlighted ? 'bg-blue-50 dark:bg-blue-900/30' : ''}
                      ${isSelected ? 'text-blue-700 dark:text-blue-300 font-medium' : 'text-gray-700 dark:text-gray-200'}
                      hover:bg-blue-50 dark:hover:bg-blue-900/30
                    `.trim().replace(/\s+/g, ' ')}
                  >
                    {option.label || option.text}
                  </button>
                );
              })}
              {options.length === 0 && (
                <div className="px-4 py-2 text-gray-500 dark:text-gray-400 text-center">
                  No options
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-center gap-1">
          <span>⚠</span> {error}
        </div>
      )}
      {helpText && !error && (
        <div className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          {helpText}
        </div>
      )}
    </div>
  );
});

FormSelect.displayName = 'FormSelect';

export default FormSelect;