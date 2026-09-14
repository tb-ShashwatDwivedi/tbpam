import React from "react";

/**
 * Table cell for access-request remarks (truncated with full text in title).
 */
export default function RemarksCell({ value, className = "" }) {
  const text = String(value ?? "").trim();
  if (!text) {
    return <span className="text-gray-500 dark:text-gray-400">—</span>;
  }

  return (
    <span
      className={`block max-w-[240px] truncate text-sm text-gray-600 dark:text-gray-400 ${className}`.trim()}
      title={text}
    >
      {text}
    </span>
  );
}
