import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  isRequired=false,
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
      // ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20' 
      // : 'border-gray-300 dark:border-white bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20'
    }
    ${disabled
      ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950'
      : 'hover:border-gray-400 dark:hover:border-gray-600 cursor-pointer'
    }
    border-gray-300 dark:border-white bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20
    text-gray-900 dark:text-white
    focus:outline-none focus:ring-2
    shadow-sm
    ${className}
  `.trim().replace(/\s+/g, ' ');

  // Custom dropdown for single-select mode
  const isMultiple = !!props.multiple;
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [openDirection, setOpenDirection] = useState('down');
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState({});

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      const clickedInsideContainer = containerRef.current && containerRef.current.contains(e.target);
      const clickedInsideMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!clickedInsideContainer && !clickedInsideMenu) {
        setOpen(false);
        setHighlightIndex(-1);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  useEffect(() => {
    if (!open || isMultiple) return;
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const estimatedMenuHeight = Math.min((options?.length || 0) * 36, 256) + 16;

    if (spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow) {
      setOpenDirection('up');
      return;
    }
    setOpenDirection('down');
  }, [open, isMultiple, options]);

  useEffect(() => {
    if (!open || isMultiple) return;

    const updateMenuPosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;

      if (openDirection === 'up') {
        setMenuStyle({
          position: 'fixed',
          left: rect.left,
          width: Math.max(rect.width, 160),
          bottom: viewportHeight - rect.top + 8,
          zIndex: 9999,
        });
        return;
      }

      setMenuStyle({
        position: 'fixed',
        left: rect.left,
        width: Math.max(rect.width, 160),
        top: rect.bottom + 8,
        zIndex: 9999,
      });
    };

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, openDirection, isMultiple]);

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
    <div className="space-y-2 w-full min-w-0" ref={containerRef}>
      
      {(label || error) ? (
      <div className="flex gap-2">
        {label && (
          <label htmlFor={selectId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {label}
            {(required || isRequired) && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}
        {error && (
          <p className="text-sm font-medium text-red-500">
            {error}
          </p>
        )}
      </div>
      ) : null}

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
        <div className="relative w-full">
          <button
            ref={(node) => {
              triggerRef.current = node;
              if (typeof ref === 'function') ref(node);
              else if (ref) ref.current = node;
            }}
            type="button"
            disabled={disabled}
            className={`${selectClasses} w-full`}
            onClick={() => !disabled && setOpen(o => !o)}
            onKeyDown={onKeyDown}
          >
            {selectedOption ? (selectedOption.label || selectedOption.text) : (placeholder || 'Select...')}
          </button>
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
            <ChevronDown className="h-5 w-5 text-gray-400 dark:text-gray-500" />
          </div>

          {open && createPortal(
            <div
              ref={menuRef}
              role="listbox"
              tabIndex={-1}
              style={menuStyle}
              className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg overflow-hidden"
            >
              <ul className="max-h-64 overflow-auto py-1">
                {options.map((option, index) => {
                  const isSelected = option.value === value;
                  const isHighlighted = index === highlightIndex;
                  return (
                    <li key={option.value !== null && option.value !== undefined ? option.value : `option-${index}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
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
                    </li>
                  );
                })}
                {options.length === 0 && (
                  <li className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">No options</li>
                )}
              </ul>
            </div>,
            document.body
          )}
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