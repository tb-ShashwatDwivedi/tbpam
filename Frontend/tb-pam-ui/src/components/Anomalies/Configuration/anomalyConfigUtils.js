export const normalizeAnomalyConfig = (item = {}) => ({
  type: item.type || "",
  label: item.label || "",
  description: item.description || "",
  detection_note: item.detection_note || "",
  enabled: Boolean(item.enabled),
  threshold_value: item.threshold_value != null ? String(item.threshold_value) : "",
  threshold_unit: item.threshold_unit || "",
  time_window_minutes:
    item.time_window_minutes != null && item.time_window_minutes !== ""
      ? String(item.time_window_minutes)
      : "",
  uses_time_window: Boolean(item.uses_time_window),
  severity: item.severity || "medium",
  auto_action: item.auto_action || "alert_only",
  default_threshold:
    item.default_threshold != null ? String(item.default_threshold) : "",
  default_time_window:
    item.default_time_window != null ? String(item.default_time_window) : "",
  default_severity: item.default_severity || "medium",
  default_action: item.default_action || "alert_only",
  updated_at: item.updated_at || null,
});

export const buildAnomalyPatchPayload = (draft) => {
  const payload = {
    enabled: Boolean(draft.enabled),
    severity: draft.severity,
    threshold_value: Number(draft.threshold_value),
    auto_action: draft.auto_action,
  };

  if (draft.uses_time_window) {
    payload.time_window_minutes = Number(draft.time_window_minutes);
  }

  return payload;
};

export const validateAnomalyDraft = (draft) => {
  const threshold = Number(draft.threshold_value);
  if (draft.threshold_value === "" || !Number.isFinite(threshold) || threshold < 0) {
    return "Threshold value must be a valid number";
  }

  if (draft.uses_time_window) {
    const window = Number(draft.time_window_minutes);
    if (
      draft.time_window_minutes === "" ||
      !Number.isFinite(window) ||
      window < 1
    ) {
      return "Time window must be a valid number (min 1)";
    }
  }

  return null;
};

export const digitsOnly = (value) => String(value ?? "").replace(/[^\d]/g, "");

export const getApiErrorMessage = (error, fallback) =>
  error?.response?.data?.message?.message ??
  error?.response?.data?.message ??
  error?.message ??
  fallback;
