import React, { useEffect, useState } from "react";
import {
  Modal,
  FormInput,
  FormSelect,
  FormRadio,
  Loader,
} from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { postApiData, putApiData } from "../../utils/api_new";
import { validateAssetForm } from "../../validations/assetValidation";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import AdditionalLoginRestrictions from "../Users/AdditionalLogRestriction";
import {
  getTimeSlotConflicts,
  hasTimeRestrictionErrors,
  parseTimeRestrictions,
  sanitizeTimeRows,
  serializeTimeRestrictions,
} from "../../utils/timeRestrictionUtils";
import { useUserPermissions } from "../../hooks/useUserPermissions";

const protocolOptions = [
  { label: "KUBERNETES", value: "kubernetes" },
  { label: "VNC", value: "vnc" },
  { label: "SSH", value: "ssh" },
  { label: "TELNET", value: "telnet" },
  { label: "RDP", value: "rdp" },
  { label: "DB SHELL", value: "dbshell" },
];

const dbshellDbTypeOptions = [
  { label: "MySQL", value: "mysql" },
  { label: "PostgreSQL", value: "postgresql" },
  { label: "SQL Server", value: "sqlserver" },
  { label: "MongoDB", value: "mongodb" },
  { label: "Oracle", value: "oracle" },
];

/** Fixed Guacamole dbshell display params (UI fields removed; always sent). */
const DBSHELL_DISPLAY_DEFAULTS = {
  "font-name": "monospace",
  "font-size": "12",
  width: "1024",
  height: "768",
  resolution: "96",
  scrollback: "1000",
};

/* ------------------ HELPERS ------------------ */

const parseHostRestrictions = (hostString) => {
  if (!hostString || hostString.trim() === "") {
    return [""];
  }

  try {
    const hosts = hostString.split(",").map(h => h.trim()).filter(Boolean);
    return hosts.length > 0 ? hosts : [""];
  } catch (error) {
    console.error("Error parsing host restrictions:", error);
    return [""];
  }
};

const getInitialFormValues = () => ({
  name: "",
  protocol: "",
  hostname: "",
  port: "",
  username: "",
  password: "",
  enableSftp: false,
  ignoreCert: false,
  dbType: "mysql",
  database: "",
  dbshellReadOnly: false,
  dbshellDisableCopy: false,
  dbshellDisablePaste: false,
  enableRecording: false,
});

const getInitialLoginRestrictions = () => ({
  allowedTimes: [],
  deniedTimes: [],
  allowedHosts: [""],
  deniedHosts: [""],
});

const ASSETS_CREATE = 'tbpam.assets.create';
const ASSETS_UPDATE = 'tbpam.assets.update';

const AssetsForm = ({
  isEdit,
  isOpen,
  setIsOpen,
  hostDetails,
  setReload,
}) => {
  const [processing, setProcessing] = useState(false);
  const [errors, setErrors] = useState({});
  const [formValues, setFormValues] = useState(getInitialFormValues());
  const [loginRestrictions, setLoginRestrictions] = useState(getInitialLoginRestrictions());
  const [showPassword, setShowPassword] = useState(false);
  const { hasPermission, hasAdministerPermission } = useUserPermissions();
  const canCreate = hasAdministerPermission() || hasPermission(ASSETS_CREATE);
  const canUpdate = hasAdministerPermission() || hasPermission(ASSETS_UPDATE);

  /* ------------------ EDIT MODE DATA SET ------------------ */
  useEffect(() => {
    if (!isEdit || !hostDetails || !isOpen) return;


    const parameters = hostDetails?.parameters || {};
    const attributes = hostDetails?.connection.attributes || {};


    const proto = hostDetails?.connection?.protocol || "";

    setFormValues({
      name: hostDetails?.connection?.name?.trim() || "",
      protocol: proto,
      hostname: parameters.hostname || "",
      port: parameters.port || "",
      username: parameters.username || "",
      password: parameters.password || "",
      enableSftp: parameters["enable-sftp"] === "true",
      ignoreCert: parameters["ignore-cert"] === "true",
      dbType: parameters["db-type"] || "mysql",
      database: parameters.database || "",
      dbshellReadOnly: parameters["read-only"] === "true",
      dbshellDisableCopy: parameters["disable-copy"] === "true",
      dbshellDisablePaste: parameters["disable-paste"] === "true",
      enableRecording: Boolean(parameters["recording-path"]),
    });

    // Parse and set login restrictions from backend format
    const allowedTimes = parseTimeRestrictions(attributes["guac-restrict-time-allowed"]);
    const deniedTimes = parseTimeRestrictions(attributes["guac-restrict-time-denied"]);
    const allowedHosts = parseHostRestrictions(attributes["guac-restrict-hosts-allowed"]);
    const deniedHosts = parseHostRestrictions(attributes["guac-restrict-hosts-denied"]);

    setLoginRestrictions({
      allowedTimes: sanitizeTimeRows(allowedTimes),
      deniedTimes: sanitizeTimeRows(deniedTimes),
      allowedHosts,
      deniedHosts,
    });
  }, [isEdit, hostDetails, isOpen]);

  /* ------------------ RESET FOR CREATE MODE ------------------ */
  useEffect(() => {
    if (!isOpen) return;

    if (!isEdit) {
      console.log("=== CREATE MODE: Resetting Form ===");
      setFormValues(getInitialFormValues());
      setLoginRestrictions(getInitialLoginRestrictions());
      setErrors({});
    }
  }, [isOpen, isEdit]);

  const handleChange = (key, value) => {
    setFormValues((prev) => ({ ...prev, [key]: value }));
  };

  const timeSlotConflicts = getTimeSlotConflicts(
    loginRestrictions.allowedTimes,
    loginRestrictions.deniedTimes
  );
  const timeRestrictionsInvalid =
    hasTimeRestrictionErrors(loginRestrictions.allowedTimes) ||
    hasTimeRestrictionErrors(loginRestrictions.deniedTimes) ||
    timeSlotConflicts.length > 0;

  const handleSubmit = async () => {
    if (timeRestrictionsInvalid) {
      toast.error(
        timeSlotConflicts[0] || "Fix invalid time restrictions before saving."
      );
      return;
    }

    /* -------- LOGIN RESTRICTIONS PAYLOAD -------- */

    const allowedHosts = loginRestrictions.allowedHosts
      .filter(host => host && host.trim() !== "");

    const deniedHosts = loginRestrictions.deniedHosts
      .filter(host => host && host.trim() !== "");


    const attributes = {};

    attributes["guac-restrict-time-allowed"] = serializeTimeRestrictions(
      loginRestrictions.allowedTimes
    );
    attributes["guac-restrict-time-denied"] = serializeTimeRestrictions(
      loginRestrictions.deniedTimes
    );
    attributes["guac-restrict-hosts-allowed"] = allowedHosts.length > 0 ? allowedHosts.join(",") : "";
    attributes["guac-restrict-hosts-denied"] = deniedHosts.length > 0 ? deniedHosts.join(",") : "";

    const isDbshell = formValues.protocol === "dbshell";

    const recordingParams = formValues.enableRecording
      ? {
          "recording-path": "/var/lib/guacamole/recordings",
          "recording-name": "${HISTORY_UUID}",
        }
      : {};

    const buildDbshellParameters = () => ({
      "db-type": formValues.dbType || "mysql",
      hostname: formValues.hostname,
      port: formValues.port,
      username: formValues.username,
      password: formValues.password,
      database: formValues.database || "",
      "read-only": formValues.dbshellReadOnly ? "true" : "false",
      ...DBSHELL_DISPLAY_DEFAULTS,
      "disable-copy": formValues.dbshellDisableCopy ? "true" : "false",
      "disable-paste": formValues.dbshellDisablePaste ? "true" : "false",
      ...recordingParams,
    });

    const submitData = {
      name: formValues.name.trim(),
      protocol: formValues.protocol,
      parameters: isDbshell
        ? buildDbshellParameters()
        : {
          hostname: formValues.hostname,
          port: formValues.port,
          username: formValues.username,
          password: formValues.password,
          "enable-sftp": formValues.enableSftp ? "true" : "false",
          ...recordingParams,
          ...(formValues.protocol === "rdp" && {
            "ignore-cert": formValues.ignoreCert ? "true" : "false",
          }),
        },
      attributes,
    };


    const { isValid, errors } = await validateAssetForm(submitData);
    setErrors(errors);
    if (!isValid) {
      console.log("Validation failed:", errors);
      return;
    }

    try {
      if (isEdit && !canUpdate) {
        toast.error('You do not have permission to update assets');
        return;
      }
      if (!isEdit && !canCreate) {
        toast.error('You do not have permission to create assets');
        return;
      }

      setProcessing(true);

      if (!isEdit) {

        await postApiData(PAM_BACKEND_API.CREATE_CONNECTION, submitData);
        toast.success("Asset created successfully");
      } else {
        const connectionId = hostDetails?.connection?.identifier;

        await putApiData(
          PAM_BACKEND_API.EDIT_HOST(connectionId),
          submitData
        );
        toast.success("Asset updated successfully");
      }

      setIsOpen(false);
      setReload((prev) => !prev);
    }
    catch (error) {

      const backendMsg =
        error?.response?.data?.message?.message ??
        error?.response?.data?.message ??
        error?.message;

      toast.error(
        backendMsg || (isEdit ? "Failed to update asset" : "Failed to create asset")
      );

    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      title={isEdit ? "Edit Asset" : "Create Asset"}
    >
      {processing ? (
        <Loader />
      ) : (
        <div className="space-y-4">
          <FormInput
            label="Name"
            value={formValues.name}
            placeholder="Enter Asset Name"
            onChange={(e) => handleChange("name", e.target.value)}
            required
          />
          {errors.name && <span className="text-red-500">{errors.name}</span>}

          <FormSelect
            label="Protocol"
            options={protocolOptions}
            value={formValues.protocol}
            placeholder="Select Protocol"
            onChange={(e) => handleChange("protocol", e.target.value)}
          />
          {errors.protocol && (
            <span className="text-red-500">{errors.protocol}</span>
          )}

          {formValues.protocol === "rdp" && (
            <FormRadio
              label="Ignore Server Certificate"
              options={[
                { label: "True", value: "true" },
                { label: "False", value: "false" },
              ]}
              value={formValues.ignoreCert ? "true" : "false"}
              onChange={(e) =>
                handleChange("ignoreCert", e.target.value === "true")
              }
            />
          )}

          {formValues.protocol === "dbshell" && (
            <FormSelect
              label="Database type"
              options={dbshellDbTypeOptions}
              value={formValues.dbType}
              onChange={(e) => handleChange("dbType", e.target.value)}
            />
          )}

          <FormInput
            label="Enter Hostname IP"
            value={formValues.hostname}
            placeholder="Enter Hostname IP"
            onChange={(e) => handleChange("hostname", e.target.value)}
          />

          <FormInput
            label="Port"
            placeholder={
              formValues.protocol === "dbshell"
                ? "Empty = default for DB type (e.g. 3306 MySQL)"
                : "8080"
            }
            value={formValues.port}
            onChange={(e) => handleChange("port", e.target.value)}
          />

          <FormInput
            label="Username"
            placeholder="Enter Username"
            value={formValues.username}
            onChange={(e) => handleChange("username", e.target.value)}
          />

          <FormInput
            label="Password"
            type="password"
            placeholder="Enter Password"
            value={formValues.password}
            onChange={(e) => handleChange("password", e.target.value)}
            showPasswordToggle
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((prev) => !prev)}
          />
          <FormRadio
            label="Enable Recording"
            options={[
              { label: "Yes", value: "true" },
              { label: "No", value: "false" },
            ]}
            value={formValues.enableRecording ? "true" : "false"}
            onChange={(e) =>
              handleChange("enableRecording", e.target.value === "true")
            }
          />

          {formValues.protocol === "dbshell" && (
            <>
              <FormInput
                label="Database / schema"
                value={formValues.database}
                onChange={(e) => handleChange("database", e.target.value)}
              />
              <FormRadio
                label="Read only"
                options={[
                  { label: "Yes", value: "true" },
                  { label: "No", value: "false" },
                ]}
                value={formValues.dbshellReadOnly ? "true" : "false"}
                onChange={(e) =>
                  handleChange("dbshellReadOnly", e.target.value === "true")
                }
              />
              {/*
                Display fields removed from UI; fixed defaults sent via DBSHELL_DISPLAY_DEFAULTS
                (font-name monospace, font-size 12, width 1024, height 768, resolution 96,
                scrollback 1000). color-scheme omitted = server default.
              */}
              <FormRadio
                label="Disable copy"
                options={[
                  { label: "Yes", value: "true" },
                  { label: "No", value: "false" },
                ]}
                value={formValues.dbshellDisableCopy ? "true" : "false"}
                onChange={(e) =>
                  handleChange("dbshellDisableCopy", e.target.value === "true")
                }
              />
              <FormRadio
                label="Disable paste"
                options={[
                  { label: "Yes", value: "true" },
                  { label: "No", value: "false" },
                ]}
                value={formValues.dbshellDisablePaste ? "true" : "false"}
                onChange={(e) =>
                  handleChange("dbshellDisablePaste", e.target.value === "true")
                }
              />
            </>
          )}

          {formValues.protocol !== "dbshell" && (
            <>
              <FormRadio
                label="Enable SFTP"
                options={[
                  { label: "Yes", value: "true" },
                  { label: "No", value: "false" },
                ]}
                value={formValues.enableSftp ? "true" : "false"}
                onChange={(e) =>
                  handleChange("enableSftp", e.target.value === "true")
                }
              />
            </>
          )}

          {/* ADDITIONAL LOGIN RESTRICTIONS */}
          <AdditionalLoginRestrictions
            key={
              isEdit
                ? hostDetails?.connection?.identifier || "edit-asset"
                : "create-asset"
            }
            value={loginRestrictions}
            onChange={setLoginRestrictions}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={
                processing ||
                timeRestrictionsInvalid ||
                (isEdit ? !canUpdate : !canCreate)
              }
              title={
                isEdit
                  ? canUpdate
                    ? 'Save changes'
                    : 'Requires tbpam.assets.update'
                  : canCreate
                    ? 'Create asset'
                    : 'Requires tbpam.assets.create'
              }
            >
              {isEdit ? "Edit Host" : "Create"}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default AssetsForm;