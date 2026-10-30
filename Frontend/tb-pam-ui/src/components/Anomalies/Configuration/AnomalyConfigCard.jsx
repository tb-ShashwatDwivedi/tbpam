import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Info,
  Monitor,
  RefreshCw,
  Save,
  ShieldAlert,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  FormInput,
} from "@tb/cybersio-platform-shared";

import {
  // AUTO_ACTION_OPTIONS,
  SEVERITY_OPTIONS,
  // formatActionLabel,
  formatSeverityLabel,
  getAnomalyTitle,
  severityBadgeClass,
} from "./anomalyConfigConstants";
import { digitsOnly } from "./anomalyConfigUtils";

const ICON_MAP = {
  zap: Zap,
  monitor: Monitor,
  clock: Clock,
  "shield-alert": ShieldAlert,
  "trending-up": TrendingUp,
};

const OptionButton = ({ active, label, onClick, disabled }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${active
        ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
        : "border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:text-slate-200"
      } disabled:cursor-not-allowed disabled:opacity-50`}
  >
    {label}
  </button>
);

const AnomalyConfigCard = ({
  config,
  saving = false,
  resetting = false,
  onSave,
  onReset,
}) => {
  const [draft, setDraft] = useState(config);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const Icon = ICON_MAP[config.iconKey] || ShieldAlert;
  const title = getAnomalyTitle(config.type, config.label);
  const isBusy = saving || resetting;

  const currentSummary = useMemo(() => {
    const parts = [`${config.threshold_value} ${config.threshold_unit}`];
    if (config.uses_time_window && config.time_window_minutes) {
      parts.push(`${config.time_window_minutes} min window`);
    }
    // parts.push(formatActionLabel(config.auto_action));
    return parts.join(" · ");
  }, [config]);

  const updateDraft = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleNumberChange = (field) => (e) => {
    const raw = e?.target?.value ?? e ?? "";
    updateDraft(field, digitsOnly(raw));
  };

  const handleSave = async () => {
    try {
      await onSave(draft);
    } catch (err) {
      // Errors are toasted in the hook; keep the page stable.
      console.error(err);
    }
  };

  const handleReset = async () => {
    try {
      await onReset();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700/80 dark:bg-[#0f1728] dark:shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500 dark:text-blue-400">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 leading-snug dark:text-white">{title}</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{config.label}</p>
          </div>
        </div>

        <label className="flex shrink-0 items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <span>{draft.enabled ? "Enabled" : "Disabled"}</span>
          <button
            type="button"
            role="switch"
            aria-checked={draft.enabled}
            disabled={isBusy}
            onClick={() => updateDraft("enabled", !draft.enabled)}
            className={`relative h-6 w-11 rounded-full transition-colors ${draft.enabled ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-600"
              } disabled:opacity-50`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${draft.enabled ? "left-5" : "left-0.5"
                }`}
            />
          </button>
        </label>
      </div>

      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-900/50">
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{config.description}</p>
        {config.detection_note ? (
          <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <span className="font-medium text-slate-600 dark:text-slate-400">Detection:</span>{" "}
              {config.detection_note}
            </span>
          </p>
        ) : null}
      </div>

      <div className={`mt-4 grid gap-4 ${draft.uses_time_window ? "md:grid-cols-2" : "md:grid-cols-1"}`}>
        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Threshold Value
          </label>
          <FormInput
            type="text"
            name="time_window_minutes"
            value={draft.threshold_value}
            disabled={isBusy}
            onChange={handleNumberChange("threshold_value")}
          />
        </div>

        {draft.uses_time_window ? (
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Time Window (min)
            </label>
            <FormInput
              type="text"
              name="time_window_minutes"
              value={draft.time_window_minutes}
              disabled={isBusy}
              onChange={handleNumberChange("time_window_minutes")}
           />
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Default Severity
        </label>
        <div className="flex flex-wrap gap-2">
          {SEVERITY_OPTIONS.map((option) => (
            <OptionButton
              key={option.value}
              label={option.label}
              active={draft.severity === option.value}
              disabled={isBusy}
              onClick={() => updateDraft("severity", option.value)}
            />
          ))}
        </div>
      </div>

      {/* Automated Action — hidden from UI; restore imports + summary line above when re-enabling
      <div className="mt-4">
        <label className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <Zap className="h-3.5 w-3.5" />
          Automated Action
        </label>
        <div className="flex flex-wrap gap-2">
          {AUTO_ACTION_OPTIONS.map((option) => (
            <OptionButton
              key={option.value}
              label={option.label}
              active={draft.auto_action === option.value}
              disabled={isBusy}
              onClick={() => updateDraft("auto_action", option.value)}
            />
          ))}
        </div>
      </div>
      */}

      <div className="mt-5 flex gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/70">
        <div className="text-sm text-slate-600 dark:text-slate-400">
          Current:{" "}
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${severityBadgeClass(config.severity)}`}
          >
            {formatSeverityLabel(config.severity)}
          </span>{" "}
          <span className="text-slate-700 dark:text-slate-300">· {currentSummary}</span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={isBusy}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`} />
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isBusy}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AnomalyConfigCard;
