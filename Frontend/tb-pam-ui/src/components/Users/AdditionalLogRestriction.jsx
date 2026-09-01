import React from "react";
import { Trash2 } from "lucide-react";
import {
  emptyTimeRow,
  getMinEndTime,
  getTimeRangeError,
} from "../../utils/timeRestrictionUtils";

const patchTimeRow = (rows, index, field, fieldValue) => {
  const copy = [...rows];
  copy[index] = { ...copy[index], [field]: fieldValue };
  return copy;
};

const fieldLabelClass =
  "text-[11px] font-medium text-gray-500 dark:text-gray-400";

const TimeRestrictionRows = ({
  rows,
  onDayChange,
  onStartChange,
  onEndChange,
  onClear,
  ariaPrefix,
}) =>
  rows.map((row, idx) => {
    const minEndTime = getMinEndTime(row?.start);
    const timeError = getTimeRangeError(row);

    return (
      <div key={idx} className="mb-2">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1 min-w-[148px]">
            <label className={fieldLabelClass}>Date</label>
            <input
              type="date"
              aria-label={`${ariaPrefix} date`}
              className="border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-600"
              value={row?.day || ""}
              onChange={(e) => onDayChange(idx, e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1 min-w-[112px]">
            <label className={fieldLabelClass}>Start time</label>
            <input
              type="time"
              aria-label={`${ariaPrefix} start time`}
              className="border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-600"
              value={row?.start || ""}
              step={300}
              onChange={(e) => onStartChange(idx, e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1 min-w-[112px]">
            <label className={fieldLabelClass}>End time</label>
            <input
              type="time"
              aria-label={`${ariaPrefix} end time`}
              className={`border rounded px-2 py-1 dark:bg-slate-800 ${
                timeError
                  ? "border-red-500 dark:border-red-500"
                  : "dark:border-slate-600"
              }`}
              value={row?.end || ""}
              min={minEndTime}
              max="23:59"
              step={300}
              onChange={(e) => onEndChange(idx, e.target.value)}
            />
          </div>

          <button
            type="button"
            onClick={() => onClear(idx)}
            className="p-1.5 mb-0.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            aria-label={`Remove ${ariaPrefix.toLowerCase()} time entry`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {timeError && (
          <p className="text-xs text-red-500 mt-1">{timeError}</p>
        )}
      </div>
    );
  });

const AdditionalLoginRestrictions = ({ value, onChange }) => {
  const allowedTimes = value?.allowedTimes?.length ? value.allowedTimes : [emptyTimeRow];
  const deniedTimes = value?.deniedTimes?.length ? value.deniedTimes : [emptyTimeRow];
  const allowedHosts = value?.allowedHosts?.length ? value.allowedHosts : [""];
  const deniedHosts = value?.deniedHosts?.length ? value.deniedHosts : [""];

  const emitChange = (patch) => {
    onChange({
      allowedTimes,
      deniedTimes,
      allowedHosts,
      deniedHosts,
      ...patch,
    });
  };

  const updateHosts = (key, index, hostValue) => {
    const copy = [...(key === "allowedHosts" ? allowedHosts : deniedHosts)];
    copy[index] = hostValue;
    emitChange({ [key]: copy });
  };

  const removeHostRow = (key, index) => {
    const source = key === "allowedHosts" ? allowedHosts : deniedHosts;
    emitChange({ [key]: source.filter((_, i) => i !== index) });
  };

  return (
    <div className="space-y-6 border p-4 rounded-md">
      <h3 className="font-semibold text-lg">Additional Restrictions</h3>

      <div>
        <label className="block text-sm font-medium mb-2">
          Times user is allowed to log in:
        </label>
        <TimeRestrictionRows
          rows={allowedTimes}
          ariaPrefix="Allowed login"
          onDayChange={(idx, day) =>
            emitChange({ allowedTimes: patchTimeRow(allowedTimes, idx, "day", day) })
          }
          onStartChange={(idx, start) =>
            emitChange({ allowedTimes: patchTimeRow(allowedTimes, idx, "start", start) })
          }
          onEndChange={(idx, end) =>
            emitChange({ allowedTimes: patchTimeRow(allowedTimes, idx, "end", end) })
          }
          onClear={(idx) => {
            const copy = [...allowedTimes];
            copy[idx] = emptyTimeRow;
            emitChange({ allowedTimes: copy });
          }}
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">
          Times user is denied from log in:
        </label>
        <TimeRestrictionRows
          rows={deniedTimes}
          ariaPrefix="Denied login"
          onDayChange={(idx, day) =>
            emitChange({ deniedTimes: patchTimeRow(deniedTimes, idx, "day", day) })
          }
          onStartChange={(idx, start) =>
            emitChange({ deniedTimes: patchTimeRow(deniedTimes, idx, "start", start) })
          }
          onEndChange={(idx, end) =>
            emitChange({ deniedTimes: patchTimeRow(deniedTimes, idx, "end", end) })
          }
          onClear={(idx) => {
            const copy = [...deniedTimes];
            copy[idx] = emptyTimeRow;
            emitChange({ deniedTimes: copy });
          }}
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">
          Hosts from which user can log in:
        </label>
        {allowedHosts.map((host, idx) => (
          <div key={idx} className="flex gap-2 mb-2">
            <input
              type="text"
              className="border rounded px-2 py-1 flex-1 dark:bg-slate-800"
              value={host || ""}
              onChange={(e) => updateHosts("allowedHosts", idx, e.target.value)}
            />
            <button
              type="button"
              onClick={() => removeHostRow("allowedHosts", idx)}
              className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              aria-label="Remove allowed host"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-blue-500 text-sm"
          onClick={() => emitChange({ allowedHosts: [...allowedHosts, ""] })}
        >
          + Add Entry
        </button>
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">
          Hosts from which user may not log in:
        </label>
        {deniedHosts.map((host, idx) => (
          <div key={idx} className="flex gap-2 mb-2">
            <input
              type="text"
              className="border rounded px-2 py-1 flex-1 dark:bg-slate-800"
              value={host || ""}
              onChange={(e) => updateHosts("deniedHosts", idx, e.target.value)}
            />
            <button
              type="button"
              onClick={() => removeHostRow("deniedHosts", idx)}
              className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              aria-label="Remove denied host"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-blue-500 text-sm"
          onClick={() => emitChange({ deniedHosts: [...deniedHosts, ""] })}
        >
          + Add Entry
        </button>
      </div>
    </div>
  );
};

export default AdditionalLoginRestrictions;
