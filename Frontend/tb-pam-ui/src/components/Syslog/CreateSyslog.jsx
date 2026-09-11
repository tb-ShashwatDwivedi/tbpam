import { useEffect, useState } from "react";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { validateCreateSyslogForm } from "../../validations/sysLogValidation";
import { postApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const protocolOptions = [
  { label: "TCP", value: "tcp" },
  { label: "UDP", value: "udp" },
];

const formatOptions = [
  { label: "RFC5424", value: "rfc5424" },
  { label: "JSON", value: "json" },
  { label: "CEF", value: "cef" },
];

const emptyForm = {
  name: "",
  protocol: null,
  host: "",
  port: 514,
  format: null,
};

const optionFromValue = (options, value) =>
  options.find((opt) => opt.value === String(value || "").toLowerCase()) || null;

const formFromConfig = (config) => {
  if (!config) return emptyForm;
  return {
    name: config.syslogName || config.name || "",
    protocol: optionFromValue(protocolOptions, config.protocol),
    host: config.host || "",
    port: config.port ?? 514,
    format: optionFromValue(formatOptions, config.format),
  };
};

const CreateSyslog = ({ onSuccess, initialConfig = null }) => {
  const isEdit = Boolean(initialConfig);
  const [formData, setFormData] = useState(() => formFromConfig(initialConfig));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFormData(formFromConfig(initialConfig));
    setErrors({});
  }, [initialConfig]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({
      ...prev,
      [key]: value,
    }));

    if (errors[key]) {
      setErrors((prev) => ({
        ...prev,
        [key]: "",
      }));
    }
  };

  const handleSelectChange = (key, eventOrValue) => {
    let selectedValue;

    if (eventOrValue && eventOrValue.target) {
      const value = eventOrValue.target.value;
      const options = key === "protocol" ? protocolOptions : formatOptions;
      selectedValue = options.find((opt) => opt.value === value) || null;
    } else {
      selectedValue = eventOrValue;
    }

    handleChange(key, selectedValue);
  };

  const handleSubmit = async () => {
    const payload = {
      syslogName: formData.name.trim(),
      protocol: formData.protocol?.value,
      host: formData.host.trim(),
      port: Number(formData.port),
      format: formData.format?.value,
    };

    const { isValid, errors: validationErrors } =
      await validateCreateSyslogForm(payload);
    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    try {
      setLoading(true);
      setErrors({});

      const response = await postApiData(PAM_BACKEND_API.SYSLOG_CONFIGURE, payload);

      if (response?.warning) {
        toast.error(response.warning);
      }
      toast.success(isEdit ? "Syslog updated successfully" : "Syslog created successfully");
      onSuccess?.();
      if (!isEdit) handleReset();
    } catch (error) {
      console.error("Save syslog failed:", error);

      const message =
        error?.response?.data?.message ||
        `Failed to ${isEdit ? "update" : "create"} syslog`;

      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFormData(formFromConfig(initialConfig));
    setErrors({});
  };

  return (
    <div className="syslog-form p-4">
      <div className="space-y-4">
        <FormInput
          label="Syslog Name"
          value={formData.name}
          onChange={(e) => handleChange("name", e.target.value)}
          error={errors.syslogName || errors.name || ""}
          required
          placeholder="Enter syslog name"
          disabled={loading}
        />

        <FormSelect
          label="Protocol"
          options={protocolOptions}
          value={formData.protocol?.value || ""}
          onChange={(e) => handleSelectChange("protocol", e)}
          error={errors.protocol || ""}
          required
          placeholder="Select protocol"
          disabled={loading}
        />

        <FormInput
          label="Host"
          value={formData.host}
          onChange={(e) => handleChange("host", e.target.value)}
          error={errors.host || ""}
          required
          placeholder="Enter host address 192.168.0.0"
          disabled={loading}
        />

        <FormInput
          label="Port"
          type="number"
          value={formData.port}
          onChange={(e) => handleChange("port", e.target.value)}
          error={errors.port || ""}
          required
          placeholder="514"
          disabled={loading}
        />

        <FormSelect
          label="Format"
          options={formatOptions}
          value={formData.format?.value || ""}
          onChange={(e) => handleSelectChange("format", e)}
          error={errors.format || ""}
          placeholder="Select format"
          disabled={loading}
          required
        />
      </div>

      <div className="form-actions mt-6 flex gap-4 justify-end">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={loading}
        >
          Reset
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading
            ? isEdit
              ? "Saving..."
              : "Creating..."
            : isEdit
              ? "Save"
              : "Create"}
        </button>
      </div>
    </div>
  );
};

export default CreateSyslog;
