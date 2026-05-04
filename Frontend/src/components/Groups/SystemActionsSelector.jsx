import React from "react";

/**
 * System permission actions supported by backend
 * These map 1:1 to PATCH payload values
 */
const SYSTEM_ACTIONS = [
  { label: "Administer system", value: "ADMINISTER" },
  { label: "Audit System", value: "AUDIT" },
  // { label: "Create new users", value: "CREATE_USER" },
  // { label: "Create new user groups", value: "CREATE_USER_GROUP" },
  // { label: "Create new connections", value: "CREATE_CONNECTION" },
  // { label: "Create new connection groups", value: "CREATE_CONNECTION_GROUP" },
  // { label: "Create new sharing profiles", value: "CREATE_SHARING_PROFILE" },
];

/**
 * Props:
 *  - selected: string[]  (["ADMINISTER", "CREATE_USER"])
 *  - onChange: (values: string[]) => void
 */
export default function SystemActionsSelector({
  selected = [],
  onChange,
}) {
  const togglePermission = (value) => {
    const updated = selected.includes(value)
      ? selected.filter((v) => v !== value)
      : [...selected, value];

    onChange(updated); // ✅ always array of strings
  };

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">
        System Permissions
      </h3>

      <div className="space-y-2">
        {SYSTEM_ACTIONS.map((action) => (
          <label
            key={action.value}
            className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer"
          >
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              checked={selected.includes(action.value)}
              onChange={() => togglePermission(action.value)}
            />
            <span>{action.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
