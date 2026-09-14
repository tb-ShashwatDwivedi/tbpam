import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

const FormInput = React.forwardRef(({
  label,
  type = 'text',
  placeholder,
  value,
  onChange,
  onBlur,
  error,
  required = false,
  disabled = false,
  className = '',
  icon: Icon,
  showPasswordToggle = false,
  showPassword = false,
  onTogglePassword,
  helpText,
  size = 'md',
  id,
  isRequired,
  maxLength,
  ...props
}, ref) => {
  // Generate a unique ID for the input if not provided
  const inputId = id || `form-input-${Math.random().toString(36).substr(2, 9)}`;

  const sizeClasses = {
    sm: 'px-3 py-2 text-sm min-h-[36px]',
    md: 'px-4 py-3 text-base min-h-[44px]',
    lg: 'px-4 py-4 text-lg min-h-[52px]'
  };

  const inputClasses = `
    w-full rounded-lg border transition-all duration-200 ease-in-out
    ${sizeClasses[size]}
    ${Icon ? 'pl-10' : ''}
    ${showPasswordToggle ? 'pr-12' : ''}
    ${error 
      // ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20' 
      // : 'border-gray-300 dark:border-white bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20'
    }
    ${disabled 
      ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950' 
      : 'hover:border-gray-400 dark:hover:border-gray-500'
    }
    border-gray-300 dark:border-white bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20
    text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 bg-white dark:bg-slate-800
    focus:outline-none focus:ring-2 shadow-sm
    ${className}
  `.trim().replace(/\s+/g, ' ');
  const hasMaxLength = Number.isInteger(maxLength) && maxLength > 0;
  const currentLength = String(value ?? '').length;

  return (
    <div className="space-y-2">
      
      <div className="flex gap-2">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 dark:text-gray-300">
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
      
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none z-[1]">
            <Icon className="h-5 w-5 text-gray-400 dark:text-gray-500" />
          </div>
        )}
        
        <input
          ref={ref}
          id={inputId}
          type={showPasswordToggle ? (showPassword ? 'text' : 'password') : type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
          required={required}
          maxLength={maxLength}
          className={inputClasses}
          {...props}
        />
        
        {showPasswordToggle && (
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center z-[1]">
            <button
              type="button"
              onClick={onTogglePassword}
              className="text-gray-400 dark:text-white hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" />
              ) : (
                <Eye className="h-5 w-5" />
              )}
            </button>
          </div>
        )}
      </div>
      
      
      {(helpText && !error) || hasMaxLength ? (
        <div className="flex items-center justify-between gap-2">
          {helpText && !error ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {helpText}
            </p>
          ) : (
            <span />
          )}
          {hasMaxLength && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {currentLength}/{maxLength}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
});

FormInput.displayName = 'FormInput';

export default FormInput; 