import React, { useState, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import {
  Modal,
  FormInput,
  FormSelect,
  FormDateTime,
  Loader,
} from "@tb/cybersio-platform-shared";

import { postApiData, putApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { validateCreateUserForm } from "../../validations/createUserValidation";
import { scrollToFirstError } from "../../utils/scroll_to_error";

import AdditionalLoginRestrictions from "./AdditionalLogRestriction";

/* ------------------ HELPERS ------------------ */

const formatTime = (time) => time.replace(":", "");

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
  if (!dateString) return null;
  const date = new Date(dateString);
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
};

const formatDateForBackend = (dateString) => {
  if (!dateString) return null;

  const date = new Date(dateString);
  date.setDate(date.getDate() + 1);

  return date.toISOString().slice(0, 10);
};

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
    enable_totp: false,
    // role: "user",
    // secret_key_generated: false,
    // authentication_device_confirmed: false,
  });

  const roleOptions = [
    { label: "User", value: "user" },
    { label: "Admin", value: "admin" },
    { label: "Auditor", value: "auditor" },
  ];

  const [loginRestrictions, setLoginRestrictions] = useState({
    allowedTimes: [{ day: "", start: "", end: "" }],
    deniedTimes: [{ day: "", start: "", end: "" }],
    allowedHosts: [""],
    deniedHosts: [""],
  });

  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);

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

        // ✅ FIXED mapping
        enable_totp: attrs["guac-totp-disabled"] === "true" ? true : false,

        // secret_key_generated: attrs["guac-totp-key-generated"] === "true" ? true : false,
        // authentication_device_confirmed:
        //   attrs["guac-totp-key-confirmed"] === "true" ? true : false,
      });

      const allowedTimes = parseTimeRestrictions(attrs["guac-restrict-time-allowed"]);
      const deniedTimes = parseTimeRestrictions(attrs["guac-restrict-time-denied"]);
      const allowedHosts = parseHostRestrictions(attrs["guac-restrict-hosts-allowed"]);
      const deniedHosts = parseHostRestrictions(attrs["guac-restrict-hosts-denied"]);


      setLoginRestrictions({
        allowedTimes,
        deniedTimes,
        allowedHosts,
        deniedHosts,
      });
    } else if (!editUser && isOpen) {
      setFormValues({
        name: "",
        username: "",
        email: "",
        password: "",
        organization: "",
        system_roles: "",
        date_expired: "",
        enable_totp: "",
        // role: "user",
      });
      setLoginRestrictions({
        allowedTimes: [{ day: "", start: "", end: "" }],
        deniedTimes: [{ day: "", start: "", end: "" }],
        allowedHosts: [""],
        deniedHosts: [""],
      });
      setErrors({});
    }
  }, [editUser, userDetails, isOpen]);

  /* ------------------ SUBMIT ------------------ */

  const handleSubmit = async () => {
    const attributes = {
      "guac-full-name": formValues.name,
      "guac-email-address": formValues.email,
      timezone: "Indian/Antananarivo",
      "valid-from": "",
      "guac-organization": formValues.organization,
      "guac-totp-disabled": formValues.enable_totp,
      // "guac-organization-role": formValues.role,
    };

    /* -------- LOGIN RESTRICTIONS PAYLOAD -------- */

    // Filter and format allowed times
    const allowedTimes = loginRestrictions.allowedTimes
      .filter(r => r && r.day && r.start && r.end)
      .map(r => `${r.day}:${formatTime(r.start)}-${formatTime(r.end)}`);

    // Filter and format denied times
    const deniedTimes = loginRestrictions.deniedTimes
      .filter(r => r && r.day && r.start && r.end)
      .map(r => `${r.day}:${formatTime(r.start)}-${formatTime(r.end)}`);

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


    // if (formValues.enable_totp) {
    //   attributes["guac-totp-key-generated"] =
    //     formValues.secret_key_generated;
    //   attributes["guac-totp-key-confirmed"] =
    //     formValues.authentication_device_confirmed;
    // }
    //  else {
    //   // ✅ send empty when disabled
    //   attributes["guac-totp-key-generated"] = "";
    //   attributes["guac-totp-key-confirmed"] = "";
    // }

    if (formValues.date_expired) {
      attributes["valid-until"] = formatDateForBackend(
        formValues.date_expired
      );
    }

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
        toast.success("User updated successfully");
      } else {
        await postApiData(PAM_BACKEND_API.CREATE_USER, submitData);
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
            required
            showPasswordToggle
            showPassword={showPassword}
            onTogglePassword={() =>
              setShowPassword((prev) => !prev)
            }
            onChange={(e) =>
              setFormValues({
                ...formValues,
                password: e.target.value,
              })
            }
          />
          {/* <FormSelect
            label="Role"
            options={roleOptions}
            value={formValues.role}
            placeholder="Select Role"
            onChange={(e) => setFormValues({ ...formValues, role: e.target.value })}
          /> */}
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
          <FormDateTime
            label="Date Expired"
            type="date"
            value={formValues.date_expired}
            onChange={(e) =>
              setFormValues({
                ...formValues,
                date_expired: e.target.value,
              })
            }
          />

          {/* ✅ DISABLE TOTP */}
          <label className="flex gap-2">
            Disable TOTP
            <input
              type="checkbox"
              checked={formValues.enable_totp}
              onChange={(e) =>
                setFormValues({
                  ...formValues,
                  enable_totp: e.target.checked,

                  // reset when disabling
                  ...(e.target.checked === false && {
                    secret_key_generated: false,
                    authentication_device_confirmed: false,
                  }),
                })
              }
            />
          </label>

          {/* ✅ SHOW ONLY WHEN ENABLED */}
          {/* {!formValues.enable_totp && (
            <>
              <label className="flex gap-2">
                Secret Key Generated
                <input
                  type="checkbox"
                  checked={formValues.secret_key_generated}
                  onChange={(e) =>
                    setFormValues({
                      ...formValues,
                      secret_key_generated: e.target.checked,
                    })
                  }
                />
              </label>

              <label className="flex gap-2">
                Authentication Device Confirmed
                <input
                  type="checkbox"
                  checked={
                    formValues.authentication_device_confirmed
                  }
                  onChange={(e) =>
                    setFormValues({
                      ...formValues,
                      authentication_device_confirmed:
                        e.target.checked,
                    })
                  }
                />
              </label>
            </>
          )} */}

          <AdditionalLoginRestrictions
            value={loginRestrictions}
            onChange={setLoginRestrictions}
          />

          <div className="flex justify-end">
            <button
              className="bg-blue-500 text-white px-4 py-2 rounded"
              onClick={handleSubmit}
              disabled={processing}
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