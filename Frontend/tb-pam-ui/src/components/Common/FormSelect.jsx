import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";

const FormSelect = React.forwardRef(
  (
    {
      label,
      options = [],
      value,
      onChange,
      searchable = false,
      onSearch,
      placeholder = "Select",
      className = "",
      ...props
    },
    ref
  ) => {
    const [searchText, setSearchText] = useState("");

    const filteredOptions = searchable
      ? options.filter((o) =>
          o.label.toLowerCase().includes(searchText.toLowerCase())
        )
      : options;

    return (
      <div className="space-y-2">
        {label && <label className="text-sm font-medium">{label}</label>}

        {searchable && (
          <input
            className="w-full px-3 py-2 border rounded-md"
            placeholder="Search..."
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              onSearch?.(e.target.value);
            }}
          />
        )}

        <div className="relative">
          <select
            ref={ref}
            value={value}
            onChange={onChange}
            className={clsx(
              "w-full px-4 py-2 border rounded-md appearance-none",
              className
            )}
            {...props}
          >
            <option value="" disabled>
              {placeholder}
            </option>
            {filteredOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        </div>
      </div>
    );
  }
);

FormSelect.displayName = "FormSelect";
export default FormSelect;
