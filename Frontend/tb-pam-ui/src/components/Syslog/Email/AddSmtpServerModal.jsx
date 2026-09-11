import { useEffect, useMemo, useState } from "react";
import { Modal, FormInput } from "@tb/cybersio-platform-shared";
import { validateSmtpForm } from "../../../validations/smtpValidation";
import { postApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import toast from "react-hot-toast";

const SMTP_PROVIDER_OPTIONS = [
  { value: "gmail", label: "Gmail" },
  { value: "outlook", label: "Outlook" },
];

const SMTP_PROVIDER_DEFAULTS = {
  gmail: {
    host: "smtp.gmail.com",
    port: 587,
    from_address: "your-email@gmail.com",
    from_name: "tbPAM System",
  },
  refiffmail: {
    host: "smtp.refiffmail.com",
    port: 587,
    from_address: "no-reply@refiffmail.com",
    from_name: "tbPAM System",
  },
  Yahoo: {
    host: "smtp.mail.yahoo.com",
    port: 587,
    from_address: "your-email@yahoo.com",
    from_name: "tbPAM System",
  },
  outlook: {
    host: "smtp.office365.com",
    port: 587,
    from_address: "your-email@outlook.com",
    from_name: "tbPAM System",
  },
  Zoho: {
    host: "smtp.zoho.com",
    port: 587,
    from_address: "your-email@zohomail.com",
    from_name: "tbPAM System",
  },
};

const getDefaultsForProvider = (provider) =>
  SMTP_PROVIDER_DEFAULTS[provider] || SMTP_PROVIDER_DEFAULTS.gmail;

const defaultForm = {
  smtp_provider: "gmail",
  ...getDefaultsForProvider("gmail"),
  username: "",
  password: "",
};

const mapConfigToForm = (config) => {
  if (!config) return defaultForm;

  const provider = config.smtp_provider || "gmail";
  return {
    smtp_provider: provider,
    host: config.host || getDefaultsForProvider(provider).host,
    port: config.port ?? getDefaultsForProvider(provider).port,
    username: config.username || "",
    password: "",
    from_address: config.from_address || getDefaultsForProvider(provider).from_address,
    from_name: config.from_name || getDefaultsForProvider(provider).from_name,
  };
};

const AddSmtpServerModal = ({ isOpen, onClose, onSuccess, initialConfig = null, mode = "add" }) => {
  const isEdit = mode === "edit";
  const providerOptions = useMemo(() => {
    const current = initialConfig?.smtp_provider;
    if (current && !SMTP_PROVIDER_OPTIONS.some((opt) => opt.value === current)) {
      return [
        ...SMTP_PROVIDER_OPTIONS,
        { value: current, label: current.charAt(0).toUpperCase() + current.slice(1) },
      ];
    }
    return SMTP_PROVIDER_OPTIONS;
  }, [initialConfig]);
  const [formData, setFormData] = useState(defaultForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormData(mapConfigToForm(isEdit ? initialConfig : null));
    setErrors({});
    setShowPassword(false);
  }, [isOpen, isEdit, initialConfig]);

  const handleChange = (key, value) => {
    setFormData((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "smtp_provider" && !isEdit) {
        const providerDefaults = getDefaultsForProvider(value);
        next.host = providerDefaults.host;
        next.port = providerDefaults.port;
        next.from_address = providerDefaults.from_address;
        next.from_name = providerDefaults.from_name;
      }
      return next;
    });
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const payload = {
      smtp_provider: formData.smtp_provider,
      host: formData.host.trim(),
      port: formData.port == null || formData.port === "" ? undefined : Number(formData.port),
      username: formData.username.trim(),
      from_address: formData.from_address.trim(),
      from_name: formData.from_name?.trim() || undefined,
    };

    if (formData.password) {
      payload.password = formData.password;
    }

    const { isValid, errors: validationErrors } = await validateSmtpForm(payload, { isEdit });
    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    if (!isEdit && !payload.password) {
      setErrors({ password: "Password is required" });
      return;
    }

    try {
      setLoading(true);
      setErrors({});
      await postApiData(PAM_BACKEND_API.EMAIL_SETUP, payload);
      toast.success(isEdit ? "SMTP server updated successfully" : "SMTP server added successfully");
      setFormData(defaultForm);
      onSuccess?.();
      onClose?.();
    } catch (err) {
      const msg = err?.response?.data?.message || `Failed to ${isEdit ? "update" : "add"} SMTP server`;
      toast.error(msg);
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
      title={isEdit ? "Edit SMTP Server" : "Add SMTP Server"}
      size="lg"
    >
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Configure email server for notifications and alerts
      </p>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            SMTP Provider <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.smtp_provider}
            onChange={(e) => handleChange("smtp_provider", e.target.value)}
            disabled={loading}
            className="block w-full rounded-md border border-gray-300 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600"
            aria-label="SMTP Provider"
          >
            {providerOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {errors.smtp_provider && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.smtp_provider}
            </span>
          )}
        </div>
        <div>
          <FormInput
            label="Host"
            value={formData.host}
            onChange={(e) => handleChange("host", e.target.value)}
            placeholder="e.g., smtp.gmail.com"
            required
            disabled={loading}
          />
          {errors.host && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.host}
            </span>
          )}
        </div>
        <div>
          <FormInput
            label="Port"
            type="number"
            value={formData.port}
            onChange={(e) => handleChange("port", e.target.value ? Number(e.target.value) : "")}
            disabled={loading}
            onWheel={(e) => e.target.blur()}
            min={1}
            max={65535}
          />
          {errors.port && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.port}
            </span>
          )}
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            587 for TLS, 465 for SSL, 25 for unencrypted
          </p>
        </div>
        <div>
          <FormInput
            label="Username"
            value={formData.username}
            onChange={(e) => handleChange("username", e.target.value)}
            placeholder="SMTP username"
            required
            disabled={loading}
          />
          {errors.username && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.username}
            </span>
          )}
        </div>
        <div>
          <FormInput
            label="Password"
            type="password"
            value={formData.password}
            onChange={(e) => handleChange("password", e.target.value)}
            placeholder={isEdit ? "Leave blank to keep current password" : "SMTP password"}
            showPasswordToggle
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((prev) => !prev)}
            required={!isEdit}
            disabled={loading}
          />
          {errors.password && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.password}
            </span>
          )}
        </div>
        <div>
          <FormInput
            label="From Address"
            type="email"
            value={formData.from_address}
            onChange={(e) => handleChange("from_address", e.target.value)}
            placeholder="your-email@gmail.com"
            required
            disabled={loading}
          />
          {errors.from_address && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.from_address}
            </span>
          )}
        </div>
        <div>
          <FormInput
            label="From Name"
            value={formData.from_name}
            onChange={(e) => handleChange("from_name", e.target.value)}
            placeholder="tbPAM System"
            disabled={loading}
          />
          {errors.from_name && (
            <span className="text-red-500 dark:text-red-400 text-sm mt-1 block">
              {errors.from_name}
            </span>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-4">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={loading} onClick={handleSubmit}>
            {loading ? (isEdit ? "Saving..." : "Adding...") : isEdit ? "Save Changes" : "Add SMTP Server"}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default AddSmtpServerModal;
