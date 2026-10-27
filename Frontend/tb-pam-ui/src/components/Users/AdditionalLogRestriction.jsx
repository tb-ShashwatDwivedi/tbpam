import React from "react";
import { X } from "lucide-react";
import {
  WEEKDAY_OPTIONS,
  emptyTimeRow,
  clampDateInputToMin,
  getTodayDateKey,
  getMinEndTime,
  getTimeRangeError,
  getTimeSlotConflicts,
} from "../../utils/timeRestrictionUtils";

const patchTimeRow = (rows, index, field, fieldValue) => {
  const copy = [...rows];
  copy[index] = { ...copy[index], [field]: fieldValue };
  return copy;
};

const fieldLabelClass =
  "text-[11px] font-medium text-gray-500 dark:text-gray-400";

const addEntryButtonClass =
  "bg-gray-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm px-3 py-1.5 rounded";

const TimeRestrictionRows = ({
  rows,
  onDayChange,
  onStartChange,
  onEndChange,
  onRemove,
  ariaPrefix,
}) => (
  <div>
    {rows.length > 0 && (
      <div className="hidden sm:grid grid-cols-[minmax(140px,1fr)_112px_112px_32px] gap-2 mb-1 px-0.5">
        <span className={fieldLabelClass}>Day</span>
        <span className={fieldLabelClass}>Start Time</span>
        <span className={fieldLabelClass}>End Time</span>
        <span />
      </div>
    )}

    {rows.map((row, idx) => {
      const minEndTime = getMinEndTime(row?.start);
      const timeError = getTimeRangeError(row);

      return (
        <div key={idx} className="mb-2">
          <div className="flex flex-wrap sm:grid sm:grid-cols-[minmax(140px,1fr)_112px_112px_32px] items-end gap-2">
            <div className="flex flex-col gap-1 min-w-[140px]">
              <label className={`${fieldLabelClass} sm:hidden`}>Day</label>
              <select
                aria-label={`${ariaPrefix} day`}
                className="border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-600"
                value={row?.day || ""}
                onChange={(e) => onDayChange(idx, e.target.value)}
              >
                <option value="">Select day</option>
                {WEEKDAY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1 min-w-[112px]">
              <label className={`${fieldLabelClass} sm:hidden`}>Start time</label>
              <input
                type="time"
                aria-label={`${ariaPrefix} start time`}
                className="border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-600"
                value={row?.start || ""}
                step={60}
                onChange={(e) => onStartChange(idx, e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1 min-w-[112px]">
              <label className={`${fieldLabelClass} sm:hidden`}>End time</label>
              <input
                type="time"
                aria-label={`${ariaPrefix} end time`}
                className={`border rounded px-2 py-1 dark:bg-slate-800 ${
                  timeError
                    ? "border-red-500 dark:border-red-500"
                    : "dark:border-slate-600"
                }`}
                value={row?.end || ""}
                min={minEndTime || undefined}
                max="23:59"
                step={60}
                onChange={(e) => onEndChange(idx, e.target.value)}
              />
            </div>

            <button
              type="button"
              onClick={() => onRemove(idx)}
              className="p-1 mb-0.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              aria-label={`Remove ${ariaPrefix.toLowerCase()} time entry`}
            >
              <X className="w-4 h-4" strokeWidth={3} />
            </button>
          </div>

          {timeError && (
            <p className="text-xs text-red-500 mt-1">{timeError}</p>
          )}
        </div>
      );
    })}
  </div>
);

const AdditionalLoginRestrictions = ({
  value,
  onChange,
  showAccountValidity = false,
  accountFieldErrors = {},
}) => {
  const allowedTimes = Array.isArray(value?.allowedTimes) ? value.allowedTimes : [];
  const deniedTimes = Array.isArray(value?.deniedTimes) ? value.deniedTimes : [];
  const allowedHosts = value?.allowedHosts?.length ? value.allowedHosts : [""];
  const deniedHosts = value?.deniedHosts?.length ? value.deniedHosts : [""];
  const accessWindowStart = value?.accessWindowStart || "";
  const accessWindowEnd = value?.accessWindowEnd || "";
  const validFrom = value?.validFrom || "";
  const validUntil = value?.validUntil || "";

  const slotConflicts = getTimeSlotConflicts(allowedTimes, deniedTimes);
  const todayMin = getTodayDateKey();
  const disableDateMin =
    validFrom && validFrom > todayMin ? validFrom : todayMin;
  const mergedAccountErrors = showAccountValidity ? accountFieldErrors : {};

  const emitChange = (patch) => {
    onChange({
      allowedTimes,
      deniedTimes,
      allowedHosts,
      deniedHosts,
      ...(showAccountValidity
        ? { accessWindowStart, accessWindowEnd, validFrom, validUntil }
        : {}),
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
    const next = source.filter((_, i) => i !== index);
    emitChange({ [key]: next.length ? next : [""] });
  };

  const removeTimeRow = (key, index) => {
    const source = key === "allowedTimes" ? allowedTimes : deniedTimes;
    emitChange({ [key]: source.filter((_, i) => i !== index) });
  };

  return (
    <div className="space-y-6 border p-4 rounded-md">
      <h3 className="font-semibold text-lg">Additional Restrictions</h3>

      {showAccountValidity && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,220px)_minmax(0,220px)] gap-x-4 gap-y-3 items-center">
            {/* <label className="text-sm font-medium">Allow access after:</label>
            <input
              type="time"
              aria-label="Allow access after"
              className="border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-600"
              value={accessWindowStart}
              step={60}
              onChange={(e) => emitChange({ accessWindowStart: e.target.value })}
            />

            <label className="text-sm font-medium">Do not allow access after:</label>
            <input
              type="time"
              aria-label="Do not allow access after"
              className="border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-600"
              value={accessWindowEnd} 
              step={60}
              onChange={(e) => emitChange({ accessWindowEnd: e.target.value })}
            /> */}

            <label className="text-sm font-medium">
              Enable account after: <span className="text-red-500">*</span>
            </label>
            <div>
              <input
                type="date"
                required
                aria-label="Enable account after"
                min={todayMin}
                className={`border rounded px-2 py-1 dark:bg-slate-800 w-full ${
                  mergedAccountErrors.validFrom
                    ? "border-red-500 dark:border-red-500"
                    : "dark:border-slate-600"
                }`}
                value={validFrom}
                onChange={(e) => {
                  const nextFrom = clampDateInputToMin(e.target.value, todayMin);
                  const patch = { validFrom: nextFrom };
                  if (validUntil) {
                    const untilMin =
                      nextFrom && nextFrom > todayMin ? nextFrom : todayMin;
                    patch.validUntil = clampDateInputToMin(validUntil, untilMin);
                  }
                  emitChange(patch);
                }}
              />
              {mergedAccountErrors.validFrom && (
                <p className="text-sm text-red-500 mt-1">{mergedAccountErrors.validFrom}</p>
              )}
            </div>

            <label className="text-sm font-medium">
              Disable account after: <span className="text-red-500">*</span>
            </label>
            <div>
              <input
                type="date"
                required
                aria-label="Disable account after"
                min={disableDateMin}
                className={`border rounded px-2 py-1 dark:bg-slate-800 w-full ${
                  mergedAccountErrors.validUntil
                    ? "border-red-500 dark:border-red-500"
                    : "dark:border-slate-600"
                }`}
                value={validUntil}
                onChange={(e) =>
                  emitChange({
                    validUntil: clampDateInputToMin(e.target.value, disableDateMin),
                  })
                }
              />
              {mergedAccountErrors.validUntil && (
                <p className="text-sm text-red-500 mt-1">{mergedAccountErrors.validUntil}</p>
              )}
            </div>
          </div>
        </div>
      )}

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
          onRemove={(idx) => removeTimeRow("allowedTimes", idx)}
        />
        <button
          type="button"
          className={addEntryButtonClass}
          onClick={() => emitChange({ allowedTimes: [...allowedTimes, { ...emptyTimeRow }] })}
        >
          Add Entry
        </button>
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
          onRemove={(idx) => removeTimeRow("deniedTimes", idx)}
        />
        <button
          type="button"
          className={addEntryButtonClass}
          onClick={() => emitChange({ deniedTimes: [...deniedTimes, { ...emptyTimeRow }] })}
        >
          Add Entry
        </button>
      </div>

      {slotConflicts.length > 0 && (
        <div className="space-y-1" role="alert">
          {slotConflicts.map((message) => (
            <p key={message} className="text-xs text-red-500">
              {message}
            </p>
          ))}
        </div>
      )}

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
              className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              aria-label="Remove allowed host"
            >
              <X className="w-4 h-4" strokeWidth={3} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addEntryButtonClass}
          onClick={() => emitChange({ allowedHosts: [...allowedHosts, ""] })}
        >
          Add Entry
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
              className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              aria-label="Remove denied host"
            >
              <X className="w-4 h-4" strokeWidth={3} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addEntryButtonClass}
          onClick={() => emitChange({ deniedHosts: [...deniedHosts, ""] })}
        >
          Add Entry
        </button>
      </div>
    </div>
  );
};

export default AdditionalLoginRestrictions;
