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
  filterValidTimeRows,
  hasTimeRestrictionErrors,
  sanitizeTimeRows,
} from "../../utils/timeRestrictionUtils";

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

const formatTime = (time) => time.replace(":", ""); // 06:29 -> 0629

// Parse backend format back to component format
const parseTimeRestrictions = (timeString) => {
  if (!timeString || timeString.trim() === "") {
    return [{ day: "", start: "", end: "" }];
  }

  try {
    // Format: "1:0800-1700,2:0900-1800" or single "1:1507-1809"
    const entries = timeString.split(",").map(entry => {
      const trimmedEntry = entry.trim();
      if (!trimmedEntry) return null;

      const [day, timeRange] = trimmedEntry.split(":");
      if (!day || !timeRange) return null;

      const [start, end] = timeRange.split("-");
      if (!start || !end) return null;

      // Convert 0800 -> 08:00 or 1507 -> 15:07
      const formatTimeDisplay = (time) => {
        const paddedTime = time.padStart(4, '0'); // Ensure 4 digits
        return `${paddedTime.slice(0, 2)}:${paddedTime.slice(2)}`;
      };

      return {
        day: day.trim(),
        start: formatTimeDisplay(start),
        end: formatTimeDisplay(end)
      };
    }).filter(Boolean); // Remove null entries

    return entries.length > 0 ? entries : [{ day: "", start: "", end: "" }];
  } catch (error) {
    console.error("Error parsing time restrictions:", error);
    return [{ day: "", start: "", end: "" }];
  }
};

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
  sftpHostname: "",
  sftpPort: "",
  // sftpUsername: "",
  // sftpPassword: "",
  dbType: "mysql",
  database: "",
  dbshellReadOnly: false,
  dbshellDisableCopy: false,
  dbshellDisablePaste: false,
  directory: "",
  enableRecording: false,
});

const getInitialLoginRestrictions = () => ({
  allowedTimes: [{ day: "", start: "", end: "" }],
  deniedTimes: [{ day: "", start: "", end: "" }],
  allowedHosts: [""],
  deniedHosts: [""],
});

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
      sftpHostname: parameters["sftp-hostname"] || "",
      sftpPort: parameters["sftp-port"] || "",
      // sftpUsername: parameters["sftp-username"] || "",
      // sftpPassword: parameters["sftp-password"] || "",
      dbType: parameters["db-type"] || "mysql",
      database: parameters.database || "",
      dbshellReadOnly: parameters["read-only"] === "true",
      dbshellDisableCopy: parameters["disable-copy"] === "true",
      dbshellDisablePaste: parameters["disable-paste"] === "true",
      directory: parameters["sftp-root-directory"] || "",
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

  const timeRestrictionsInvalid =
    hasTimeRestrictionErrors(loginRestrictions.allowedTimes) ||
    hasTimeRestrictionErrors(loginRestrictions.deniedTimes);

  const handleSubmit = async () => {
    if (timeRestrictionsInvalid) {
      toast.error("Fix invalid time restrictions before saving.");
      return;
    }

    /* -------- LOGIN RESTRICTIONS PAYLOAD -------- */

    const allowedTimes = filterValidTimeRows(loginRestrictions.allowedTimes).map(
      (r) => `${r.day}:${formatTime(r.start)}-${formatTime(r.end)}`
    );

    const deniedTimes = filterValidTimeRows(loginRestrictions.deniedTimes).map(
      (r) => `${r.day}:${formatTime(r.start)}-${formatTime(r.end)}`
    );

    // Filter empty hosts
    const allowedHosts = loginRestrictions.allowedHosts
      .filter(host => host && host.trim() !== "");

    const deniedHosts = loginRestrictions.deniedHosts
      .filter(host => host && host.trim() !== "");


    const attributes = {};

    // Always send restriction keys; use empty string when all are cleared
    attributes["guac-restrict-time-allowed"] = allowedTimes.length > 0 ? allowedTimes.join(",") : "";
    attributes["guac-restrict-time-denied"] = deniedTimes.length > 0 ? deniedTimes.join(",") : "";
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
      "": formValues.directory || "",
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
          "sftp-root-directory": formValues.directory,
          "enable-sftp": formValues.enableSftp ? "true" : "false",
          ...recordingParams,
          ...(formValues.protocol === "rdp" && {
            "ignore-cert": formValues.ignoreCert ? "true" : "false",
          }),
          ...(formValues.enableSftp && {
            "sftp-hostname": formValues.sftpHostname,
            "sftp-port": formValues.sftpPort,
            // "sftp-username": formValues.sftpUsername,
            // "sftp-password": formValues.sftpPassword,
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
          {
            formValues.protocol === 'ssh'
            &&
            (
              <FormInput label="Directory" value={formValues.directory} onChange={(e) => handleChange("directory", e.target.value)} />
            )
          }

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

              {formValues.enableSftp && (
                <>
                  <FormInput
                    label="SFTP Hostname"
                    value={formValues.sftpHostname}
                    onChange={(e) =>
                      handleChange("sftpHostname", e.target.value)
                    }
                  />
                  <FormInput
                    label="SFTP Port"
                    value={formValues.sftpPort}
                    onChange={(e) => handleChange("sftpPort", e.target.value)}
                  />
                  {/* <FormInput
                    label="SFTP Username"
                    value={formValues.sftpUsername}
                    onChange={(e) =>
                      handleChange("sftpUsername", e.target.value)
                    }
                  /> */}
                  {/* <FormInput
                    label="SFTP Password"
                    type="password"
                    value={formValues.sftpPassword}
                    showPasswordToggle
                    showPassword={showPassword}
                    onTogglePassword={() => setShowPassword((prev) => !prev)}
                    onChange={(e) =>
                      handleChange("sftpPassword", e.target.value)
                    }
                  /> */}
                </>
              )}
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
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={processing || timeRestrictionsInvalid}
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