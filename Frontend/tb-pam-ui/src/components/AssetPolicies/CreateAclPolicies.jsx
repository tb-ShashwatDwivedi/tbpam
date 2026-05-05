import { useState, useEffect } from "react";
import {
  Modal,
  FormInput,
  FormTextarea,
  FormRadio,
  FormMultiSelect,
  Loader,
} from "@tb/cybersio-platform-shared";

const CreateEditAclPolicyModal = ({
  isOpen,
  setIsOpen,
  isEdit,
  setIsEdit,
  formValues,
  setFormValues,
  errors = {},
  handleSubmit,
  loading,
  userOptions = [],
  loadingUsers = false,
  hasMoreUsers = false,
  onUserSearch,
  onLoadMoreUsers,
  deviceOptions = [],
  loadingDevices = false,
  hasMoreDevices = false,
  onDeviceSearch,
  onLoadMoreDevices,
  deviceIdToName = {},
  commandGroupOptions = [],
  loadingCommandGroups = false,
  hasMoreCommandGroups = false,
  onCommandGroupSearch,
  onLoadMoreCommandGroups,
}) => {
  const [policyNameError, setPolicyNameError] = useState("");
  const [usersError, setUsersError] = useState("");
  const [deviceError, setDeviceError] = useState("");
  useEffect(() => {

    console.log(deviceOptions)
    console.log(selectedDeviceValues)
  }, [deviceOptions])
  const handleChange = (key, value) => {
    setFormValues((prev) => ({
      ...prev,
      [key]: value,
    }));
    if (key === "policy_name") setPolicyNameError("");
    if (key === "users") setUsersError("");
  };

  const selectedUserValues = (formValues.users || []).map((id) => {
    const opt = userOptions.find((o) => o.value === id);
    return opt ? { value: opt.value, label: opt.label } : { value: id, label: id };
  });
  const onFormSubmit = (e) => {
    e.preventDefault();
    const name = formValues.policy_name?.trim();
    if (!name) {
      setPolicyNameError("Policy name is required");
      return;
    }
    const users = formValues.users || [];
    const deviceError = formValues.devices || []
    if (!users.length) {
      setUsersError("At least one user is required");
      return;
    }
    if (!deviceError.length) {
      setDeviceError("At least on device is required");
      return;
    }
    setPolicyNameError("");
    setUsersError("");
    handleSubmit(e);
  };



  // AFTER — always stringify id for consistent key lookup
  const selectedDeviceValues = (formValues.devices || []).map((id) => {
    const strId = String(id);
    const opt = deviceOptions.find((o) => String(o.value) === strId);
    // deviceIdToName now covers allDeviceOptions, so this almost never falls back to raw id
    const label = deviceIdToName[strId] ?? opt?.label ?? strId;
    return { value: strId, label };
  });

  const validCommandGroups = (formValues.command_groups || []).filter((val) =>
    commandGroupOptions.some((o) => o.value === val)
  );
  const selectedCommandGroupValues = validCommandGroups.map((val) => {
    const opt = commandGroupOptions.find((o) => o.value === val);
    return opt ? { value: opt.value, label: opt.label } : { value: val, label: val };
  });

  useEffect(() => {
    const current = formValues.command_groups || [];
    const valid = current.filter((val) =>
      commandGroupOptions.some((o) => o.value === val)
    );
    if (valid.length !== current.length) {
      setFormValues((prev) => ({ ...prev, command_groups: valid }));
    }
  }, [commandGroupOptions, formValues.command_groups]);

  return (
    <form onSubmit={onFormSubmit}>
      <Modal
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false);
          isEdit && setIsEdit(false);
        }}
        title={`${isEdit ? "Edit" : "Create"} ACL Policy`}
      >
        {loading ? (
          <Loader />
        ) : (
          <>
            <FormInput
              className="mb-4"
              label="Policy Name"
              value={formValues.policy_name}
              onChange={(e) => handleChange("policy_name", e.target.value)}
              required
            />
            {policyNameError ? (
              <span className="mt-1 block text-sm font-medium text-red-500">
                {policyNameError}
              </span>
            ) : null}
            {errors.policy_name && <ErrorText msg={errors.policy_name} />}

            <FormTextarea
              label="Description"
              value={formValues.description}
              onChange={(e) => handleChange("description", e.target.value)}
            />

            <FormRadio
              label="Protocol"
              options={[
                { label: "SSH", value: "SSH" },
                { label: "Database", value: "database" },
                { label: "Kubernetes", value: "k8s" },
                { label: "Windows", value: "windows" },
              ]}
              value={formValues.protocol}
              onChange={(e) => handleChange("protocol", e.target.value)}
            />

            <FormInput
              label="Priority"
              type="number"
              value={formValues.priority}
              onChange={(e) =>
                handleChange("priority", Number(e.target.value))
              }
              onWheel={(e) => e.target.blur()}
            />

            <FormRadio
              label="Default Action"
              options={[
                { label: "Allow", value: "allow" },
                { label: "Deny", value: "deny" },
              ]}
              value={formValues.default_action}
              onChange={(e) =>
                handleChange("default_action", e.target.value)
              }
            />

            <FormRadio
              label="Status"
              options={[
                { label: "Enabled", value: "enabled" },
                { label: "Disabled", value: "disabled" },
              ]}
              value={formValues.status}
              onChange={(e) => handleChange("status", e.target.value)}
            />

            <FormRadio
              label="Stop Evaluation On Match"
              options={[
                { label: "Yes", value: true },
                { label: "No", value: false },
              ]}
              value={formValues.stop_evaluation_on_match}
              onChange={(e) =>
                handleChange(
                  "stop_evaluation_on_match",
                  e.target.value === "true"
                )
              }
            />

            <FormInput
              label="Custom Deny Message"
              value={formValues.custom_deny_message}
              onChange={(e) =>
                handleChange("custom_deny_message", e.target.value)
              }
            />

            <FormMultiSelect
              label="Users"
              options={userOptions}
              value={selectedUserValues}
              onChange={(v) =>
                handleChange(
                  "users",
                  (v || []).map((x) => (typeof x === "object" ? x.value : x))
                )
              }
              searchable
              infiniteScroll
              loading={loadingUsers}
              hasMore={hasMoreUsers}
              onSearch={onUserSearch}
              onLoadMore={onLoadMoreUsers}
              required
            />
            {usersError ? (
              <span className="mt-1 block text-sm font-medium text-red-500">
                {usersError}
              </span>
            ) : null}
            {errors.users && <ErrorText msg={errors.users} />}

            <FormMultiSelect
              label="Devices"
              options={deviceOptions}
              value={selectedDeviceValues}
              onChange={(v) =>
                handleChange(
                  "devices",
                  (v || []).map((x) => (typeof x === "object" ? x.value : x))
                )
              }
              searchable
              infiniteScroll
              loading={loadingDevices}
              hasMore={hasMoreDevices}
              onSearch={onDeviceSearch}
              onLoadMore={onLoadMoreDevices}
              required
            />
            {deviceError ? (
              <span className="mt-1 block text-sm font-medium text-red-500">
                {deviceError}
              </span>
            ) : null}

            <FormMultiSelect
              label="Command Groups"
              options={commandGroupOptions}
              value={selectedCommandGroupValues}
              onChange={(v) =>
                handleChange(
                  "command_groups",
                  (v || []).map((x) => (typeof x === "object" ? x.value : x))
                )
              }
              searchable
              infiniteScroll
              loading={loadingCommandGroups}
              hasMore={hasMoreCommandGroups}
              onSearch={onCommandGroupSearch}
              onLoadMore={onLoadMoreCommandGroups}
            />

            <div className="flex justify-end gap-2 mt-6">
              <button className="btn btn-primary" type="submit">
                {isEdit ? "Update Policy" : "Create Policy"}
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setIsOpen(false);
                  isEdit && setIsEdit(false);
                }}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </Modal>
    </form>
  );
};

const ErrorText = ({ msg }) => (
  <span className="mt-1 block text-sm font-medium text-red-500">
    {msg}
  </span>
);

export default CreateEditAclPolicyModal;
