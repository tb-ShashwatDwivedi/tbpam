import { useState } from "react";

const SYSTEM_ACTIONS = [
  { label: "Administrator", value: "ADMINISTER" },
  { label: "Auditor", value: "AUDIT" },
  // { label: "Create new users", value: "CREATE_USER" },
  // { label: "Create new user groups", value: "CREATE_USER_GROUP" },
  // { label: "Create new connections", value: "CREATE_CONNECTION" },
  // { label: "Create new connection groups", value: "CREATE_CONNECTION_GROUP" },
  // { label: "Create new sharing profiles", value: "CREATE_SHARING_PROFILE" },
];

export default function ActionsSelector({ selected = [], onChange }) {
  const toggle = (value) => {
    const updated = selected.includes(value)
      ? selected.filter((v) => v !== value)
      : [...selected, value];

    onChange(updated); // ✅ only strings
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200">System role</h3>
      {SYSTEM_ACTIONS.map((a) => (
        <label key={a.value} className="flex items-center space-x-2 text-sm">
          <input
            type="checkbox"
            checked={selected.includes(a.value)}
            onChange={() => toggle(a.value)}
          />
          <span>{a.label}</span>
        </label>
      ))}
    </div>
  );
}
