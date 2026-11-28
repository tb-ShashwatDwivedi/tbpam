import { useEffect, useState } from "react";
import { FormInput, FormSelect, Loader } from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { getApiData, postApiData, putApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { validateAdConfigurationForm } from "../../validations/adConfigurationValidation";

const encryptionOptions = [
  { label: "None", value: "none" },
  { label: "SSL", value: "ssl" },
  { label: "StartTLS", value: "starttls" },
];

const searchScopeOptions = [
  { label: "Subtree", value: "subtree" },
  { label: "One Level", value: "one" },
  { label: "Base", value: "base" },
];

const INITIAL_FORM = {
  name: "",
  ldapHostname: "",
  ldapPort: "389",
  ldapEncryptionMethod: "none",
  ldapSearchBindDn: "",
  ldapSearchBindPassword: "",
  ldapUserBaseDn: "",
  ldapUsernameAttribute: "sAMAccountName",
  ldapUserSearchScope: "subtree",
  ldapUserSearchFilter: "(objectClass=user)",
  ldapGroupBaseDn: "",
  ldapGroupSearchFilter: "(objectClass=group)",
  ldapGroupNameAttribute: "cn",
  ldapMemberAttribute: "member",
};

const MASKED_PASSWORD = "********";

const mapRecordToForm = (record) => {
  const config = record?.ad_config || {};
  return {
    name: record?.name || "",
    ldapHostname: config.ldapHostname || "",
    ldapPort: config.ldapPort != null ? String(config.ldapPort) : "389",
    ldapEncryptionMethod: config.ldapEncryptionMethod || "none",
    ldapSearchBindDn: config.ldapSearchBindDn || "",
    ldapSearchBindPassword: config.ldapSearchBindPassword || "",
    ldapUserBaseDn: config.ldapUserBaseDn || "",
    ldapUsernameAttribute: config.ldapUsernameAttribute || "sAMAccountName",
    ldapUserSearchScope: config.ldapUserSearchScope || "subtree",
    ldapUserSearchFilter: config.ldapUserSearchFilter || "(objectClass=user)",
    ldapGroupBaseDn: config.ldapGroupBaseDn || "",
    ldapGroupSearchFilter: config.ldapGroupSearchFilter || "(objectClass=group)",
    ldapGroupNameAttribute: config.ldapGroupNameAttribute || "cn",
    ldapMemberAttribute: config.ldapMemberAttribute || "member",
  };
};

const buildAdConfigPayload = (formData, isEdit) => {
  const adConfig = {
    ldapHostname: formData.ldapHostname.trim(),
    ldapPort: Number(formData.ldapPort),
    ldapEncryptionMethod: formData.ldapEncryptionMethod,
    ldapSearchBindDn: formData.ldapSearchBindDn.trim(),
    ldapUserBaseDn: formData.ldapUserBaseDn.trim(),
    ldapUsernameAttribute: formData.ldapUsernameAttribute.trim(),
    ldapUserSearchScope: formData.ldapUserSearchScope,
    ldapUserSearchFilter: formData.ldapUserSearchFilter.trim(),
    ldapGroupBaseDn: formData.ldapGroupBaseDn.trim(),
    ldapGroupSearchFilter: formData.ldapGroupSearchFilter.trim(),
    ldapGroupNameAttribute: formData.ldapGroupNameAttribute.trim(),
    ldapMemberAttribute: formData.ldapMemberAttribute.trim(),
  };

  const password = formData.ldapSearchBindPassword?.trim();
  const shouldIncludePassword =
    !isEdit || (password && password !== MASKED_PASSWORD);

  if (shouldIncludePassword) {
    adConfig.ldapSearchBindPassword = password;
  }

  return {
    name: formData.name.trim(),
    ad_config: adConfig,
  };
};

const SectionTitle = ({ children }) => (
  <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200 border-b border-gray-200 dark:border-gray-700 pb-2">
    {children}
  </h3>
);

const CreateAdConfiguration = ({ editId = null, onSuccess }) => {
  const isEdit = Boolean(editId);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isEdit) {
      setFormData(INITIAL_FORM);
      setErrors({});
      setShowPassword(false);
      return;
    }

    const fetchRecord = async () => {
      try {
        setFetching(true);
        setErrors({});
        const response = await getApiData(
          PAM_BACKEND_API.AD_CONFIGURATION_BY_ID(editId),
        );
        const record = response?.data;
        if (!record) {
          toast.error("AD configuration not found");
          return;
        }
        setFormData(mapRecordToForm(record));
      } catch (error) {
        console.error("Fetch AD configuration failed:", error);
        toast.error(
          error?.response?.data?.message ||
            "Failed to load AD configuration",
        );
      } finally {
        setFetching(false);
      }
    };

    fetchRecord();
  }, [editId, isEdit]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const handleSelectChange = (key, eventOrValue, options) => {
    let selectedValue = eventOrValue;
    if (eventOrValue?.target) {
      const value = eventOrValue.target.value;
      selectedValue = options.find((opt) => opt.value === value)?.value || "";
    }
    handleChange(key, selectedValue);
  };

  const handleSubmit = async () => {
    const { isValid, errors: validationErrors } =
      await validateAdConfigurationForm(formData, isEdit);

    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    const payload = buildAdConfigPayload(formData, isEdit);

    try {
      setLoading(true);
      setErrors({});

      const response = isEdit
        ? await putApiData(PAM_BACKEND_API.AD_CONFIGURATION_BY_ID(editId), payload)
        : await postApiData(PAM_BACKEND_API.AD_CONFIGURATION, payload);

      toast.success(
        response?.message ||
          (isEdit
            ? "AD configuration updated successfully"
            : "AD configuration created successfully"),
      );

      if (response?.warning) {
        toast(response.warning, { icon: "⚠️" });
      }

      onSuccess?.();
    } catch (error) {
      console.error("Save AD configuration failed:", error);
      toast.error(
        error?.response?.data?.message ||
          `Failed to ${isEdit ? "update" : "create"} AD configuration`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFormData(isEdit ? formData : INITIAL_FORM);
    setErrors({});
    setShowPassword(false);
  };

  if (fetching) {
    return (
      <div className="flex justify-center py-12">
        <Loader />
      </div>
    );
  }

  const isBusy = loading;

  return (
    <div className="p-4 max-h-[70vh] overflow-y-auto">
      {isBusy && (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
          Applying Active Directory configuration. This may take 15–30 seconds…
        </div>
      )}

      <div className="space-y-6">
        <FormInput
          label="Configuration Name"
          value={formData.name}
          onChange={(e) => handleChange("name", e.target.value)}
          error={errors.name || ""}
          required
          placeholder="e.g. tech-bridge-ad"
          disabled={isBusy}
        />

        <div className="space-y-4">
          <SectionTitle>Connection</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormInput
              label="LDAP Host"
              value={formData.ldapHostname}
              onChange={(e) => handleChange("ldapHostname", e.target.value)}
              error={errors.ldapHostname || ""}
              required
              placeholder="192.168.0.146"
              disabled={isBusy}
            />
            <FormInput
              label="LDAP Port"
              type="text"
              value={formData.ldapPort}
              onChange={(e) => handleChange("ldapPort", e.target.value)}
              error={errors.ldapPort || ""}
              required
              placeholder="389"
              disabled={isBusy}
            />
          </div>
          <FormSelect
            label="Encryption"
            options={encryptionOptions}
            value={formData.ldapEncryptionMethod}
            onChange={(e) =>
              handleSelectChange("ldapEncryptionMethod", e, encryptionOptions)
            }
            error={errors.ldapEncryptionMethod || ""}
            required
            disabled={isBusy}
          />
        </div>

        <div className="space-y-4">
          <SectionTitle>Bind Credentials</SectionTitle>
          <FormInput
            label="Bind DN"
            value={formData.ldapSearchBindDn}
            onChange={(e) => handleChange("ldapSearchBindDn", e.target.value)}
            error={errors.ldapSearchBindDn || ""}
            required
            placeholder="CN=tbnac,CN=Users,DC=tech-bridge,DC=biz"
            disabled={isBusy}
          />
          <FormInput
            label="Bind Password"
            type="password"
            value={formData.ldapSearchBindPassword}
            onChange={(e) =>
              handleChange("ldapSearchBindPassword", e.target.value)
            }
            error={errors.ldapSearchBindPassword || ""}
            required={!isEdit}
            showPasswordToggle
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((prev) => !prev)}
            placeholder={isEdit ? "Leave blank to keep existing password" : ""}
            disabled={isBusy}
          />
        </div>

        <div className="space-y-4">
          <SectionTitle>User Search</SectionTitle>
          <FormInput
            label="User Base DN"
            value={formData.ldapUserBaseDn}
            onChange={(e) => handleChange("ldapUserBaseDn", e.target.value)}
            error={errors.ldapUserBaseDn || ""}
            required
            placeholder="DC=tech-bridge,DC=biz"
            disabled={isBusy}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormInput
              label="Username Attribute"
              value={formData.ldapUsernameAttribute}
              onChange={(e) =>
                handleChange("ldapUsernameAttribute", e.target.value)
              }
              error={errors.ldapUsernameAttribute || ""}
              required
              placeholder="sAMAccountName"
              disabled={isBusy}
            />
            <FormSelect
              label="User Search Scope"
              options={searchScopeOptions}
              value={formData.ldapUserSearchScope}
              onChange={(e) =>
                handleSelectChange("ldapUserSearchScope", e, searchScopeOptions)
              }
              error={errors.ldapUserSearchScope || ""}
              required
              disabled={isBusy}
            />
          </div>
          <FormInput
            label="User Search Filter"
            value={formData.ldapUserSearchFilter}
            onChange={(e) =>
              handleChange("ldapUserSearchFilter", e.target.value)
            }
            error={errors.ldapUserSearchFilter || ""}
            required
            placeholder="(objectClass=user)"
            disabled={isBusy}
          />
        </div>

        <div className="space-y-4">
          <SectionTitle>Group Search</SectionTitle>
          <FormInput
            label="Group Base DN"
            value={formData.ldapGroupBaseDn}
            onChange={(e) => handleChange("ldapGroupBaseDn", e.target.value)}
            error={errors.ldapGroupBaseDn || ""}
            required
            placeholder="CN=Builtin,DC=tech-bridge,DC=biz"
            disabled={isBusy}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormInput
              label="Group Search Filter"
              value={formData.ldapGroupSearchFilter}
              onChange={(e) =>
                handleChange("ldapGroupSearchFilter", e.target.value)
              }
              error={errors.ldapGroupSearchFilter || ""}
              required
              placeholder="(objectClass=group)"
              disabled={isBusy}
            />
            <FormInput
              label="Group Name Attribute"
              value={formData.ldapGroupNameAttribute}
              onChange={(e) =>
                handleChange("ldapGroupNameAttribute", e.target.value)
              }
              error={errors.ldapGroupNameAttribute || ""}
              required
              placeholder="cn"
              disabled={isBusy}
            />
          </div>
          <FormInput
            label="Member Attribute"
            value={formData.ldapMemberAttribute}
            onChange={(e) =>
              handleChange("ldapMemberAttribute", e.target.value)
            }
            error={errors.ldapMemberAttribute || ""}
            required
            placeholder="member"
            disabled={isBusy}
          />
        </div>
      </div>

      <div className="form-actions mt-6 flex gap-4 justify-end">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isBusy}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={isBusy}
        >
          {isBusy
            ? isEdit
              ? "Updating…"
              : "Creating…"
            : isEdit
              ? "Update"
              : "Create"}
        </button>
      </div>
    </div>
  );
};

export default CreateAdConfiguration;
