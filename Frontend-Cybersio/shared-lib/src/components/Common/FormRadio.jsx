import React from "react";

const FormRadio = ({
  label,
  options = [],
  value,
  onChange,
  onBlur,
  required = false,
  className = 'flex flex-row ',
}) => {
  return (
    <div className={`space-y-2 my-4`}>
      {label && (
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <div className={`gap-2 ${className}`}>
        {options.map((option) => (
          <label
            key={option.value}
            className="inline-flex items-center gap-2 cursor-pointer"
          >
            <input
              type="radio"
              name={label} // ensures grouping
              value={option.value}
              checked={value === option.value}
              onChange={onChange}
              onBlur={onBlur}
              className="form-radio text-blue-600"
            />
            <span className="text-sm text-gray-700 dark:text-gray-300">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
};

export default FormRadio;
