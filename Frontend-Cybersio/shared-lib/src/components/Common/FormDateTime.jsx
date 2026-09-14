import React from "react";

const FormDateTime = React.forwardRef(({ 
    label,
    type = 'datetime-local',
    value,
    onChange,
    onBlur,
    error,
    required = false,
    disabled = false,
    className = '',
    size = 'md',
    ...props
},) => {

    const sizeClasses = {
      "sm": "px-3 py-2 text-sm min-h-[36px]",
      "md": "px-4 py-3 text-base min-h-[44px]",
      "lg": "px-4 py-4 text-lg min-h-[52px]"
    };

    const inputClasses = `
        w-full rounded-lg border transition-all duration-200 ease-in-out
        ${sizeClasses[size]}
        ${error 
          ? 'border-red-500 dark:border-red-400 bg-white dark:bg-gray-900' 
          : 'border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20'}
        ${disabled 
          ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950' 
          : 'hover:border-gray-400 dark:hover:border-gray-500'}
        text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400
        focus:outline-none focus:ring-2 shadow-sm
        ${className}
    `.trim().replace(/\s+/g, ' ');

    return (
        <div className="space-y-2">
            <div className="flex gap-2 items-center">
                {label && (
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </label>
               
            )}
            {
                error && <p className="text-sm text-red-500 dark:text-red-700 font-medium"> {error}</p>
            }
            </div>
            <input  type={type}  min={type === 'date' ? new Date().toISOString().slice(0, 10) : new Date().toISOString().slice(0, 16)} value={value} onChange={onChange} onBlur={onBlur} disabled={disabled} required={required} className={inputClasses} {...props}/>
        </div>
    )
})

export default FormDateTime