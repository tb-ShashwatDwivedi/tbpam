import React, { useState, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import {
  Modal,
  FormInput,
  Loader,
} from "@tb/cybersio-platform-shared";

import { postApiData, putApiData, patchApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { validateCreateUserForm } from "../../validations/createUserValidation";
import { scrollToFirstError } from "../../utils/scroll_to_error";

import AdditionalLoginRestrictions from "./AdditionalLogRestriction";
import ActionsSelector from "../AssetPolicies/ActionsSelector";
import {
  filterValidTimeRows,
  formatTimeForBackend,
  hasTimeRestrictionErrors,
  parseTimeRestrictions,
} from "../../utils/timeRestrictionUtils";
import {
  applyUserSystemPermissions,
  buildSystemPermissionPatch,
  resolveSystemPermissionsFromUserRecord,
} from "../../utils/userSystemPermissions";

/* ------------------ HELPERS ------------------ */

const sanitizeLeadingLetterOnly = (value) => {
  if (!value) return value;
  return value.replace(/^[^a-zA-Z]+/, "");
};

const getFirstLastLetterError = (value, fieldLabel) => {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return null;
  if (!/^[a-zA-Z]/.test(trimmed)) {
    return `${fieldLabel} must start with a letter`;
  }
  if (!/[a-zA-Z]$/.test(trimmed)) {
    return `${fieldLabel} cannot end with a number or special character`;
  }
  return null;
};

const clearFieldError = (errors, field) => {
  if (!errors[field]) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
};

const formatDateForInput = (dateString) => {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
};

const formatDateForBackend = (dateString) => {
  if (!dateString) return null;

  const date = new Date(dateString);
  date.setDate(date.getDate() + 1);

  return date.toISOString().slice(0, 10);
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

/* ------------------ COMPONENT ------------------ */

const CreateUser = ({
  isOpen,
  closeModal,
  setReload,
  reload,
  isLoading,
  editUser = false,
  userDetails = null,
}) => {
  const fieldRefs = {
    name: useRef(null),
    username: useRef(null),
    email: useRef(null),
    password: useRef(null),
  };

  const [processing, setProcessing] = useState(false);

  const [formValues, setFormValues] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    organization: "",
    date_expired: "",
    // role: "user",
    // secret_key_generated: false,
    // authentication_device_confirmed: false,
  });

  const [loginRestrictions, setLoginRestrictions] = useState({
    allowedTimes: [{ day: "", start: "", end: "" }],
    deniedTimes: [{ day: "", start: "", end: "" }],
    allowedHosts: [""],
    deniedHosts: [""],
  });

  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [systemPermissions, setSystemPermissions] = useState([]);
  const [originalSystemPermissions, setOriginalSystemPermissions] = useState([]);

  /* ------------------ EDIT INIT ------------------ */

  useEffect(() => {
    if (editUser && userDetails && isOpen) {
      const userData = userDetails.user_detail || userDetails;
      const attrs = userData.attributes || {};

      setFormValues({
        name: attrs["guac-full-name"] || "",
        username: userData.username?.trim() || "",
        email: attrs["guac-email-address"] || "",
        password: "",
        organization: attrs["guac-organization"] || "",
        date_expired: formatDateForInput(attrs["valid-until"]),
        // role: attrs["guac-organization-role"] || "user",

      });

      const allowedTimes = parseTimeRestrictions(attrs["guac-restrict-time-allowed"]);
      const deniedTimes = parseTimeRestrictions(attrs["guac-restrict-time-denied"]);
      const allowedHosts = parseHostRestrictions(attrs["guac-restrict-hosts-allowed"]);
      const deniedHosts = parseHostRestrictions(attrs["guac-restrict-hosts-denied"]);
      const perms = resolveSystemPermissionsFromUserRecord(userDetails);

      setLoginRestrictions({
        allowedTimes,
        deniedTimes,
        allowedHosts,
        deniedHosts,
      });
      setSystemPermissions([...perms]);
      setOriginalSystemPermissions([...perms]);
    } else if (!editUser && isOpen) {
      setFormValues({
        name: "",
        username: "",
        email: "",
        password: "",
        organization: "",
        system_roles: "",
        date_expired: "",
        // role: "user",
      });
      setLoginRestrictions({
        allowedTimes: [{ day: "", start: "", end: "" }],
        deniedTimes: [{ day: "", start: "", end: "" }],
        allowedHosts: [""],
        deniedHosts: [""],
      });
      setSystemPermissions([]);
      setOriginalSystemPermissions([]);
      setErrors({});
    }
  }, [editUser, userDetails, isOpen]);

  /* ------------------ SUBMIT ------------------ */

  const timeRestrictionsInvalid =
    hasTimeRestrictionErrors(loginRestrictions.allowedTimes) ||
    hasTimeRestrictionErrors(loginRestrictions.deniedTimes);

  const handleSubmit = async () => {
    if (timeRestrictionsInvalid) {
      toast.error("Fix invalid time restrictions before saving.");
      return;
    }

    const attributes = {
      "guac-full-name": formValues.name,
      "guac-email-address": formValues.email,
      timezone: "Indian/Antananarivo",
      "valid-from": "",
      "guac-organization": formValues.organization,
      // "guac-organization-role": formValues.role,
    };

    /* -------- LOGIN RESTRICTIONS PAYLOAD -------- */

    // Filter and format allowed times
    const allowedTimes = filterValidTimeRows(loginRestrictions.allowedTimes).map(
      (r) => `${r.day}:${formatTimeForBackend(r.start)}-${formatTimeForBackend(r.end)}`
    );

    const deniedTimes = filterValidTimeRows(loginRestrictions.deniedTimes).map(
      (r) => `${r.day}:${formatTimeForBackend(r.start)}-${formatTimeForBackend(r.end)}`
    );

    // Filter empty hosts
    const allowedHosts = loginRestrictions.allowedHosts
      .filter(host => host && host.trim() !== "");

    const deniedHosts = loginRestrictions.deniedHosts
      .filter(host => host && host.trim() !== "");


    // Always send restriction keys; use empty string when all are cleared
    attributes["guac-restrict-time-allowed"] = allowedTimes.length > 0 ? allowedTimes.join(",") : "";
    attributes["guac-restrict-time-denied"] = deniedTimes.length > 0 ? deniedTimes.join(",") : "";
    attributes["guac-restrict-hosts-allowed"] = allowedHosts.length > 0 ? allowedHosts.join(",") : "";
    attributes["guac-restrict-hosts-denied"] = deniedHosts.length > 0 ? deniedHosts.join(",") : "";


    attributes["valid-until"] = formValues.date_expired
      ? formatDateForBackend(formValues.date_expired)
      : "";

    const submitData = {
      username: formValues.username.trim(),
      disabled: false,
      lastActive: 1775469955563,
      attributes,
    };

    if (!editUser || formValues.password) {
      submitData.password = formValues.password;
    }

    try {
      const { isValid, errors: validationErrors } =
        await validateCreateUserForm(submitData, editUser);

      if (!isValid) {
        setErrors(validationErrors);
        scrollToFirstError(validationErrors, fieldRefs);
        return;
      }

      setProcessing(true);

      if (editUser) {
        const username =
          userDetails.user_detail?.username || userDetails.username;

        await putApiData(
          PAM_BACKEND_API.EDIT_USER(username),
          submitData
        );

        const permissionPatch = buildSystemPermissionPatch(
          originalSystemPermissions,
          systemPermissions
        );
        if (permissionPatch.length) {
          await patchApiData(PAM_BACKEND_API.USER_PERMISSIONS(username), permissionPatch);
        }

        toast.success("User updated successfully");
      } else {
        await postApiData(PAM_BACKEND_API.CREATE_USER, submitData);

        if (systemPermissions.length) {
          await applyUserSystemPermissions(
            formValues.username.trim(),
            [],
            systemPermissions,
            patchApiData,
            PAM_BACKEND_API.USER_PERMISSIONS(formValues.username.trim())
          );
        }

        toast.success("User created successfully");
      }

      setReload(!reload);
      closeModal();
    } catch (error) {
      const backendMsg =
        error?.response?.data?.message?.message ??
        error?.response?.data?.message ??
        error?.message;

      toast.error(
        backendMsg || "Failed to create user")
    } finally {
      setProcessing(false);
    }
  };

  /* ------------------ UI ------------------ */

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeModal}
      title={editUser ? "Edit User" : "Create User"}
    >
      {isLoading ? (
        <Loader />
      ) : (
        <div className="space-y-4">
          <FormInput
            label="Name"
            value={formValues.name}
            required
            onChange={(e) => {
              const name = sanitizeLeadingLetterOnly(e.target.value);
              setFormValues({ ...formValues, name });
              setErrors((prev) =>
                clearFieldError(prev, "attributes.guac-full-name")
              );
            }}
            onBlur={(e) => {
              const msg = getFirstLastLetterError(e.target.value, "Name");
              if (msg) {
                setErrors((prev) => ({
                  ...prev,
                  "attributes.guac-full-name": msg,
                }));
              }
            }}
          />

          <span className="text-red-500 text-sm">
            {errors?.['attributes.guac-full-name']}
          </span>

          <FormInput
            label="Username"
            value={formValues.username}
            disabled={editUser}
            required
            onChange={(e) => {
              const username = sanitizeLeadingLetterOnly(e.target.value);
              setFormValues({ ...formValues, username });
              setErrors((prev) => clearFieldError(prev, "username"));
            }}
            onBlur={(e) => {
              const msg = getFirstLastLetterError(e.target.value, "Username");
              if (msg) {
                setErrors((prev) => ({ ...prev, username: msg }));
              }
            }}
          />
          <span className="text-red-500 text-sm">
            {errors?.['username']}
          </span>
          {editUser && (
            <span className="text-xs text-gray-500">Username could not be editable!</span>
          )}

          <FormInput
            label="Email"
            value={formValues.email}
            required
            onChange={(e) =>
              setFormValues({ ...formValues, email: e.target.value })
            }
          />
          <span className="text-red-500 text-sm">
            {errors?.['attributes.guac-email-address']}
          </span>

          <FormInput
            label="Password"
            type="password"
            value={formValues.password}
            required={!editUser}
            showPasswordToggle
            showPassword={showPassword}
            onTogglePassword={() =>
              setShowPassword((prev) => !prev)
            }
            onChange={(e) => {
              setFormValues({
                ...formValues,
                password: e.target.value,
              });
              setErrors((prev) => clearFieldError(prev, "password"));
            }}
          />
          <span className="text-red-500 text-sm">
            {errors?.password}
          </span>

          <ActionsSelector
            selected={systemPermissions}
            onChange={setSystemPermissions}
          />

          <FormInput
            label="Organization"
            value={formValues.organization}
            onChange={(e) =>
              setFormValues({
                ...formValues,
                organization: e.target.value,
              })
            }
          />
          <FormInput
            label="Date Expired"
            type="date"
            value={formValues.date_expired || ""}
            onChange={(e) =>
              setFormValues({
                ...formValues,
                date_expired: e.target.value,
              })
            }
          />


          <AdditionalLoginRestrictions
            value={loginRestrictions}
            onChange={setLoginRestrictions}
          />

          <div className="flex justify-end">
            <button
              className="bg-blue-500 text-white px-4 py-2 rounded"
              onClick={handleSubmit}
              disabled={processing || timeRestrictionsInvalid}
            >
              {processing
                ? "Processing..."
                : editUser
                  ? "Update"
                  : "Create"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default CreateUser;