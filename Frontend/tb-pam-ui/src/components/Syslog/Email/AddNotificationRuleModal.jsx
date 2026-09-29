import { useEffect, useState } from "react";
import { Modal, FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { postApiData, putApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import { EVENT_TYPE_OPTIONS } from "./notificationRuleConstants";

const PRIORITY_OPTIONS = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const defaultForm = {
  rule_name: "",
  event_type: "breach_attempt",
  priority: "high",
  recipients: "",
  enabled: true,
};

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const AddNotificationRuleModal = ({ isOpen, onClose, onSuccess, editRule = null }) => {
  const [formData, setFormData] = useState(defaultForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const isEdit = Boolean(editRule?.id);

  useEffect(() => {
    if (!isOpen) return;
    if (editRule) {
      const emails = Array.isArray(editRule?.recipients?.email)
        ? editRule.recipients.email.join(", ")
        : "";
      setFormData({
        rule_name: editRule.rule_name || "",
        event_type: editRule.event_type || "breach_attempt",
        priority: editRule.priority || "high",
        recipients: emails,
        enabled: editRule.enabled !== false,
      });
    } else {
      setFormData(defaultForm);
    }
    setErrors({});
  }, [isOpen, editRule]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const parseRecipients = () =>
    (formData.recipients || "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);

  const validate = () => {
    const newErrors = {};

    if (!formData.rule_name?.trim()) {
      newErrors.rule_name = "Rule Name is required";
    }

    if (!formData.event_type) {
      newErrors.event_type = "Event Type is required";
    }

    const recipients = parseRecipients();
    if (recipients.length === 0) {
      newErrors.recipients = "At least one recipient is required";
    } else if (recipients.some((email) => !isValidEmail(email))) {
      newErrors.recipients = "Enter valid email addresses separated by commas";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload = {
      rule_name: formData.rule_name.trim(),
      event_type: formData.event_type,
      channels: ["email"],
      recipients: {
        email: parseRecipients(),
      },
      enabled: formData.enabled,
    };

    try {
      setLoading(true);
      if (isEdit) {
        await putApiData(PAM_BACKEND_API.NOTIFICATION_RULE(editRule.id), payload);
        toast.success("Notification rule updated");
      } else {
        await postApiData(PAM_BACKEND_API.NOTIFICATION_RULES, payload);
        toast.success("Notification rule created");
      }

      onSuccess?.();
      setFormData(defaultForm);
      setErrors({});
      onClose?.();
    } catch (error) {
      console.error("Save notification rule error:", error);
      toast.error(
        error?.response?.data?.message ||
          `Failed to ${isEdit ? "update" : "create"} notification rule. Please try again.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData(defaultForm);
    setErrors({});
    onClose?.();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isEdit ? "Edit Notification Rule" : "Add Notification Rule"}
      size="lg"
    >
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Configure automated notification triggers and recipients.
      </p>
      <div className="space-y-4">
        <FormInput
          label={
            <span>
              Rule Name <span className="text-red-500">*</span>
            </span>
          }
          placeholder="e.g., Critical Security Alerts"
          value={formData.rule_name}
          onChange={(e) => handleChange("rule_name", e.target.value)}
          disabled={loading}
          error={errors.rule_name}
        />
        {errors.rule_name && (
          <span className="text-sm text-red-500">{errors.rule_name}</span>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <FormSelect
              label={
                <span>
                  Event Type <span className="text-red-500">*</span>
                </span>
              }
              options={EVENT_TYPE_OPTIONS}
              value={formData.event_type}
              onChange={(e) => handleChange("event_type", e.target.value)}
              disabled={loading}
              error={errors.event_type}
              placeholder="Select event type"
            />
            {errors.event_type && (
              <span className="text-sm text-red-500">{errors.event_type}</span>
            )}
          </div>
          <div>
            <FormSelect
              label="Priority"
              options={PRIORITY_OPTIONS}
              value={formData.priority}
              onChange={(e) => handleChange("priority", e.target.value)}
              disabled={loading}
              placeholder="Select priority"
            />
          </div>
        </div>

        <FormInput
          label={
            <span>
              Recipients (comma-separated){" "}
              <span className="text-red-500">*</span>
            </span>
          }
          placeholder="security-team@company.com, admin@company.com"
          value={formData.recipients}
          onChange={(e) => handleChange("recipients", e.target.value)}
          disabled={loading}
          error={errors.recipients}
        />
        {/* {errors.recipients && (
          <span className="text-sm text-red-500">{errors.recipients}</span>
        )} */}

        <label className="inline-flex items-center space-x-2 mt-2">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            checked={formData.enabled}
            onChange={(e) => handleChange("enabled", e.target.checked)}
            disabled={loading}
          />
          <span className="text-sm text-gray-700 dark:text-gray-200">
            Enabled
          </span>
        </label>
      </div>

      <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleClose}
          disabled={loading}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading ? (isEdit ? "Saving..." : "Adding...") : isEdit ? "Save Changes" : "Add Notification Rule"}
        </button>
      </div>
    </Modal>
  );
};

export default AddNotificationRuleModal;
