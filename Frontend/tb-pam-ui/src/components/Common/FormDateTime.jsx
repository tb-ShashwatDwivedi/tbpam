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
    // icon: Icon,
    ...props
}) => {

    // const inputId = useId()

    const inputClasses = `
        w-full rounded-md border-gray-300 shadow-sm px-4 py-3 text-base min-h-[44px]
        focus:border-indigo-500 focus:ring-indigo-500
        dark:bg-gray-800 dark:border-gray-700 dark:text-white
        ${error ? 'border-red-500 focus:ring-red-500' : ''}
        ${disabled ? 'bg-gray-100 dark:bg-gray-700' : ''}
        ${className}
    `.trim().replace(/\s+/g, ' ');

    return (
        <div className="space-y-2">
            {label && (
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </label>
            )}
            <input type={type} value={value} onChange={onChange} onBlur={onBlur} disabled={disabled} required={required} className={inputClasses} {...props}/>
        </div>
    )
})

export default FormDateTime