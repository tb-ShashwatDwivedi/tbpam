import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FormInput, Loader } from "@tb/cybersio-platform-shared";
import { getApiData, putApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const initialForm = {
  historySize: 5,
  minLength: 10,
  requireDigit: true,
  maxAge: 90,
  minAge: 2,
  prohibitUsername: true,
  requireSymbol: true,
  requireMultipleCase: true,
  maxInvalidAttempts: 7,
  banDurationMinutes: 15,
  maxTrackedAddresses: 10485670,
};

const FIELD_KEYS = {
  historySize: "postgresql-user-password-history-size",
  minLength: "postgresql-user-password-min-length",
  requireDigit: "postgresql-user-password-require-digit",
  maxAge: "postgresql-user-password-max-age",
  minAge: "postgresql-user-password-min-age",
  prohibitUsername: "postgresql-user-password-prohibit-username",
  requireSymbol: "postgresql-user-password-require-symbol",
  requireMultipleCase: "postgresql-user-password-require-multiple-case",
  maxInvalidAttempts: "ban-max-invalid-attempts",
  banDurationMinutes: "ban-address-duration",
  maxTrackedAddresses: "ban-max-addresses",
};

const numberFields = [
  "historySize",
  "minLength",
  "maxAge",
  "minAge",
  "maxInvalidAttempts",
  "banDurationMinutes",
  "maxTrackedAddresses",
];

const parseBoolean = (value, fallback) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return fallback;
};

const parseNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const PasswordPolicies = () => {
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fetchPolicies = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getApiData(PAM_BACKEND_API.PASSWORD_POLICY);
      const data = response?.data || {};
      setForm({
        historySize: parseNumber(data[FIELD_KEYS.historySize], initialForm.historySize),
        minLength: parseNumber(data[FIELD_KEYS.minLength], initialForm.minLength),
        requireDigit: parseBoolean(data[FIELD_KEYS.requireDigit], initialForm.requireDigit),
        maxAge: parseNumber(data[FIELD_KEYS.maxAge], initialForm.maxAge),
        minAge: parseNumber(data[FIELD_KEYS.minAge], initialForm.minAge),
        prohibitUsername: parseBoolean(
          data[FIELD_KEYS.prohibitUsername],
          initialForm.prohibitUsername,
        ),
        requireSymbol: parseBoolean(data[FIELD_KEYS.requireSymbol], initialForm.requireSymbol),
        requireMultipleCase: parseBoolean(
          data[FIELD_KEYS.requireMultipleCase],
          initialForm.requireMultipleCase,
        ),
        maxInvalidAttempts: parseNumber(
          data[FIELD_KEYS.maxInvalidAttempts],
          initialForm.maxInvalidAttempts,
        ),
        banDurationMinutes: parseNumber(
          data[FIELD_KEYS.banDurationMinutes],
          initialForm.banDurationMinutes,
        ),
        maxTrackedAddresses: parseNumber(
          data[FIELD_KEYS.maxTrackedAddresses],
          initialForm.maxTrackedAddresses,
        ),
      });
    } catch (err) {
      console.error("Failed to load password policies:", err);
      setError("Failed to load password policies. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const isInvalid = useMemo(
    () => numberFields.some((field) => Number(form[field]) < 0),
    [form],
  );

  const onNumberChange = (key) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({
      ...prev,
      [key]: value === "" ? 0 : Number(value),
    }));
  };

  const onToggleChange = (key) => () => {
    setForm((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = async () => {
    if (isInvalid) {
      toast.error("Numeric fields must be 0 or greater.");
      return;
    }

    setSaving(true);
    try {
      await putApiData(PAM_BACKEND_API.PASSWORD_POLICY_SAVE, {
        policies: {
          password: {
            historySize: Number(form.historySize),
            minLength: Number(form.minLength),
            requireDigit: form.requireDigit,
            maxAge: Number(form.maxAge),
            minAge: Number(form.minAge),
            prohibitUsername: form.prohibitUsername,
            requireSymbol: form.requireSymbol,
            requireMultipleCase: form.requireMultipleCase,
          },
          ban: {
            maxInvalidAttempts: Number(form.maxInvalidAttempts),
            banDurationMinutes: Number(form.banDurationMinutes),
            maxTrackedAddresses: Number(form.maxTrackedAddresses),
          },
        },
      });
      toast.success("Password policies saved successfully.");
      fetchPolicies();
    } catch (err) {
      console.error("Failed to save password policies:", err);
      toast.error("Failed to save password policies.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader />
      </div>
    );
  }

  if (error) {
    return <div className="text-red-500 text-center py-8">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
          Password Policies
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400">
          Manage password and ban policy settings.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-5 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput
            label="Password History Size"
            value={form.historySize}
            type="number"
            min={0}
            onChange={onNumberChange("historySize")}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
          <FormInput
            label="Minimum Password Length"
            value={form.minLength}
            type="number"
            min={0}
            onChange={onNumberChange("minLength")}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
          <FormInput
            label="Maximum Password Age (days)"
            value={form.maxAge}
            type="number"
            min={0}
            onChange={onNumberChange("maxAge")}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
          <FormInput
            label="Minimum Password Age (days)"
            value={form.minAge}
            type="number"
            min={0}
            onChange={onNumberChange("minAge")}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input
              type="checkbox"
              checked={form.requireDigit}
              onChange={onToggleChange("requireDigit")}
              onWheel={(e) => {
                e.preventDefault();
                e.target.blur();
              }}
            />
            Require Digits
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input
              type="checkbox"
              checked={form.prohibitUsername}
              onChange={onToggleChange("prohibitUsername")}
            />
            Prohibit Username in Password
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input
              type="checkbox"
              checked={form.requireSymbol}
              onChange={onToggleChange("requireSymbol")}
            />
            Require Symbols
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input
              type="checkbox"
              checked={form.requireMultipleCase}
              onChange={onToggleChange("requireMultipleCase")}
            />
            Require Upper and Lower Case
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormInput
            label="Max Invalid Attempts"
            value={form.maxInvalidAttempts}
            type="number"
            min={0}
            onChange={onNumberChange("maxInvalidAttempts")}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
          <FormInput
            label="Ban Duration (minutes)"
            value={form.banDurationMinutes}
            type="number"
            onChange={onNumberChange("banDurationMinutes")}
            min={0}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
          <FormInput
            label="Max Tracked Addresses"
            value={form.maxTrackedAddresses}
            type="number"
            min={0}
            onChange={onNumberChange("maxTrackedAddresses")}
            onWheel={(e) => {
              e.preventDefault();
              e.target.blur();
            }}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || isInvalid}
          className="px-5 py-2.5 rounded-lg bg-blue-600 text-white font-medium text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? "Saving..." : "Save Password Policy"}
        </button>
      </div>
    </div>
  );
};

export default PasswordPolicies;
