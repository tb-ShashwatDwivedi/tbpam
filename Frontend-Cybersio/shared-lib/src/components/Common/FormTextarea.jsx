import React from 'react';

const FormTextarea = React.forwardRef(({
  label,
  placeholder,
  value,
  onChange,
  onBlur,
  error,
  required = false,
  disabled = false,
  rows = 4,
  className = '',
  helpText,
  maxLength,
  size = 'md',
  resize = 'vertical',
  id,
  ...props
}, ref) => {
  // Generate a unique ID for the textarea if not provided
  const textareaId = id || `form-textarea-${Math.random().toString(36).substr(2, 9)}`;
  const sizeClasses = {
    sm: 'px-3 py-2 text-sm',
    md: 'px-4 py-3 text-base',
    lg: 'px-4 py-4 text-lg'
  };

  const resizeClasses = {
    none: 'resize-none',
    vertical: 'resize-y',
    horizontal: 'resize-x',
    both: 'resize'
  };

  const textareaClasses = `
    w-full rounded-lg border transition-all duration-200 ease-in-out
    ${sizeClasses[size]}
    ${resizeClasses[resize]}
    ${error 
      ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20' 
      : 'border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20'
    }
    ${disabled 
      ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950' 
      : 'hover:border-gray-400 dark:hover:border-gray-500'
    }
    text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400
    focus:outline-none focus:ring-2 shadow-sm 
    ${className}
  `.trim().replace(/\s+/g, ' ');

  const currentLength = value ? value.length : 0;

  return (
    <div className="space-y-2 mt-2">
      {label && (
        <label htmlFor={textareaId} className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      
      <div className="relative">
        <textarea
          ref={ref}
          id={textareaId}
          placeholder={placeholder}
          value={value !== null && value !== undefined ? value : ''}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
          required={required}
          rows={rows}
          maxLength={maxLength}
          tabIndex={0}
          className={textareaClasses}
          {...props}
        />
        
        {maxLength && (
          <div className="absolute bottom-2 right-2 text-xs text-gray-400 dark:text-gray-500 bg-white dark:bg-gray-900 px-1 rounded">
            {currentLength}/{maxLength}
          </div>
        )}
      </div>
      
      {error && (
        <p className="text-sm text-red-600 dark:text-red-400 flex items-start">
          <span className="mr-1">⚠</span>
          {error}
        </p>
      )}
      
      {helpText && !error && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {helpText}
        </p>
      )}
    </div>
  );
});

FormTextarea.displayName = 'FormTextarea';

export default FormTextarea; 