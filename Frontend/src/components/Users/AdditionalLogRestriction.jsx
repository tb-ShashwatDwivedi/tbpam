import React, { useState, useEffect } from "react";
import { Trash2 } from "lucide-react";

const emptyTimeRow = { day: "", start: "", end: "" };

const DAYS = [
  { label: "Monday", value: "1" },
  { label: "Tuesday", value: "2" },
  { label: "Wednesday", value: "3" },
  { label: "Thursday", value: "4" },
  { label: "Friday", value: "5" },
  { label: "Saturday", value: "6" },
  { label: "Sunday", value: "0" },
];

const AdditionalLoginRestrictions = ({ value, onChange }) => {
  const [allowedTimes, setAllowedTimes] = useState(
    value?.allowedTimes || [emptyTimeRow]
  );
  const [deniedTimes, setDeniedTimes] = useState(
    value?.deniedTimes || [emptyTimeRow]
  );
  const [allowedHosts, setAllowedHosts] = useState(
    value?.allowedHosts || [""]
  );
  const [deniedHosts, setDeniedHosts] = useState(
    value?.deniedHosts || [""]
  );

  /* ---------- SYNC FROM PARENT (when value prop changes) ---------- */
  useEffect(() => {
    console.log("=== AdditionalLoginRestrictions: Received new value prop ===");
    console.log("New value:", value);
    
    if (value) {
      if (value.allowedTimes) {
        console.log("Setting allowedTimes:", value.allowedTimes);
        setAllowedTimes(value.allowedTimes);
      }
      if (value.deniedTimes) {
        console.log("Setting deniedTimes:", value.deniedTimes);
        setDeniedTimes(value.deniedTimes);
      }
      if (value.allowedHosts) {
        console.log("Setting allowedHosts:", value.allowedHosts);
        setAllowedHosts(value.allowedHosts);
      }
      if (value.deniedHosts) {
        console.log("Setting deniedHosts:", value.deniedHosts);
        setDeniedHosts(value.deniedHosts);
      }
    }
  }, [value]);

  /* ---------- SYNC TO PARENT (when local state changes) ---------- */
  useEffect(() => {

    onChange({
      allowedTimes,
      deniedTimes,
      allowedHosts,
      deniedHosts,
    });
  }, [allowedTimes, deniedTimes, allowedHosts, deniedHosts]);

  /* ---------- HELPERS ---------- */
  const updateArray = (setter, index, field, value) => {
    setter((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const removeRow = (setter, index) =>
    setter((prev) => prev.filter((_, i) => i !== index));

  return (
    <div className="space-y-6 border p-4 rounded-md">
      <h3 className="font-semibold text-lg">Additional Restrictions</h3>

      {/* ===== ALLOWED TIME ===== */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Times user is allowed to log in:
        </label>
        {allowedTimes.map((row, idx) => {
          return (
            <div key={idx} className="flex gap-2 mb-2">
              <select
                className="border rounded px-2 py-1"
                value={row?.day || ""}
                onChange={(e) =>
                  updateArray(setAllowedTimes, idx, "day", e.target.value)
                }
              >
                <option value="">Day</option>
                {DAYS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
              <input
                type="time"
                className="border rounded px-2 py-1 dark:bg-slate-800"
                value={row?.start || ""}
                onChange={(e) =>
                  updateArray(setAllowedTimes, idx, "start", e.target.value)
                }
              />
              <input
                type="time"
                className="border rounded px-2 py-1 dark:bg-slate-800"
                value={row?.end || ""}
                onChange={(e) =>
                  updateArray(setAllowedTimes, idx, "end", e.target.value)
                }
              />
              <button
                type="button"
                onClick={() =>
                  setAllowedTimes((prev) => {
                    const copy = [...prev];
                    copy[idx] = emptyTimeRow;
                    return copy;
                  })
                }
                className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                aria-label="Remove allowed time entry"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
        {/* <button
          className="text-blue-500 text-sm"
          onClick={() => setAllowedTimes([...allowedTimes, emptyTimeRow])}
        >
          + Add Entry
        </button> */}
      </div>

      {/* ===== DENIED  ===== */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Times user is denied from log in:
        </label>
        {deniedTimes.map((row, idx) => {
          return (
            <div key={idx} className="flex gap-2 mb-2">
              <select
                className="border rounded px-2 py-1"
                value={row?.day || ""}
                onChange={(e) =>
                  updateArray(setDeniedTimes, idx, "day", e.target.value)
                }
              >
                <option value="">Day</option>
                {DAYS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
              <input
                type="time"
                className="border rounded px-2 py-1 dark:bg-slate-800"
                value={row?.start || ""}
                onChange={(e) =>
                  updateArray(setDeniedTimes, idx, "start", e.target.value)
                }
              />
              <input
                type="time"
                className="border rounded px-2 py-1 dark:bg-slate-800"
                value={row?.end || ""}
                onChange={(e) =>
                  updateArray(setDeniedTimes, idx, "end", e.target.value)
                }
              />
              <button
                type="button"
                onClick={() =>
                  setDeniedTimes((prev) => {
                    const copy = [...prev];
                    copy[idx] = emptyTimeRow;
                    return copy;
                  })
                }
                className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                aria-label="Remove denied time entry"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
        {/* <button
          className="text-blue-500 text-sm"
          onClick={() => setDeniedTimes([...deniedTimes, emptyTimeRow])}
        >
          + Add Entry
        </button> */}
      </div>

      {/* ===== ALLOWED HOSTS ===== */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Hosts from which user can log in:
        </label>
        {allowedHosts.map((host, idx) => {
          console.log(`Rendering allowedHosts[${idx}]:`, host);
          return (
            <div key={idx} className="flex gap-2 mb-2">
              <input
                type="text"
                className="border rounded px-2 py-1 flex-1 dark:bg-slate-800"
                value={host || ""}
                onChange={(e) => {
                  const copy = [...allowedHosts];
                  copy[idx] = e.target.value;
                  setAllowedHosts(copy);
                }}
              />
              <button
                type="button"
                onClick={() => removeRow(setAllowedHosts, idx)}
                className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                aria-label="Remove allowed host"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
        <button
          className="text-blue-500 text-sm"
          onClick={() => setAllowedHosts([...allowedHosts, ""])}
        >
          + Add Entry
        </button>
      </div>

      {/* ===== DENIED HOSTS ===== */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Hosts from which user may not log in:
        </label>
        {deniedHosts.map((host, idx) => {
          console.log(`Rendering deniedHosts[${idx}]:`, host);
          return (
            <div key={idx} className="flex gap-2 mb-2">
              <input
                type="text"
                className="border rounded px-2 py-1 flex-1 dark:bg-slate-800"
                value={host || ""}
                onChange={(e) => {
                  const copy = [...deniedHosts];
                  copy[idx] = e.target.value;
                  setDeniedHosts(copy);
                }}
              />
              <button
                type="button"
                onClick={() => removeRow(setDeniedHosts, idx)}
                className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                aria-label="Remove denied host"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
        <button
          className="text-blue-500 text-sm"
          onClick={() => setDeniedHosts([...deniedHosts, ""])}
        >
          + Add Entry
        </button>
      </div>
    </div>
  );
};

export default AdditionalLoginRestrictions;