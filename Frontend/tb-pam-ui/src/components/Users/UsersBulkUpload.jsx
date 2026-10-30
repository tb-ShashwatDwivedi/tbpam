import React, { useState, useRef } from "react";
import { Modal, Loader } from "@tb/cybersio-platform-shared";
import { Upload, FileSpreadsheet, Download } from "lucide-react";
import toast from "react-hot-toast";
import { postApiData, patchApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { PASSWORD_MIN_LENGTH } from "../../constants/password";
import { validateCreateUserForm } from "../../validations/createUserValidation";
import {
  applyUserSystemPermissions,
  parseRoleToSystemPermissions,
} from "../../utils/userSystemPermissions";

const parseCSV = (text) => {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return { rows: [], headers: [] };

  const parseRow = (line) => {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        inQuotes = !inQuotes;
      } else if ((c === "," && !inQuotes) || (c === "\t" && !inQuotes)) {
        result.push(current.trim());
        current = "";
      } else {
        current += c;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseRow(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const values = parseRow(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] !== undefined ? String(values[idx]).trim() : "";
    });
    rows.push(obj);
  }
  return { headers, rows };
};

const formatDateForBackend = (dateString) => {
  if (!dateString) return null;
  const date = new Date(dateString);
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
};

const parseBool = (val) => ["true", "1", "yes"].includes((val || "").toLowerCase());

const buildSubmitPayload = (row) => {
  const attributes = {
    "guac-full-name": (row.name || "").trim(),
    "guac-email-address": (row.email || "").trim(),
    timezone: "Indian/Antananarivo",
    "valid-from": "",
    "guac-organization": (row.organization || "").trim(),
    "guac-restrict-time-allowed": "",
    "guac-restrict-time-denied": "",
    "guac-restrict-hosts-allowed": "",
    "guac-restrict-hosts-denied": "",
  };

  const todayKey = new Date().toISOString().slice(0, 10);
  attributes["valid-from"] = (row.valid_from || "").trim() || todayKey;
  if (row.date_expired) {
    attributes["valid-until"] = formatDateForBackend(row.date_expired);
  }

  return {
    username: (row.username || "").trim(),
    password: row.password || "",
    disabled: false,
    lastActive: Date.now(),
    attributes,
  };
};

const SAMPLE_CSV = `name,username,email,password,organization,valid_from,date_expired,role
John Doe,john.doe,john.doe@example.com,Passw0rd@2026,Engineering,,2099-12-31,user
Jane Smith,jane.smith,jane.smith@example.com,Secur3@Pass99,Operations,,2099-12-31,auditor`;

const REQUIRED_COLUMNS = ["name", "username", "email", "password", "date_expired"];
const OPTIONAL_ROLE_VALUES = "user, administrator, auditor (or admin/audit)";

const UsersBulkUpload = ({ isOpen, onClose, onSuccess }) => {
  const [parsedData, setParsedData] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({
    current: 0,
    total: 0,
    success: 0,
    failed: 0,
    errors: [],
  });
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".csv")) {
      toast.error("Please upload a CSV file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const { headers, rows } = parseCSV(ev.target.result);
        if (rows.length === 0) {
          toast.error("CSV contains no data rows");
          return;
        }
        const missing = REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
        if (missing.length > 0) {
          toast.error(`CSV must have columns: ${REQUIRED_COLUMNS.join(", ")}`);
          return;
        }
        setParsedData({ headers, rows });
        toast.success(`Parsed ${rows.length} row(s)`);
      } catch (err) {
        toast.error("Failed to parse CSV");
        console.error(err);
      }
    };
    reader.onerror = () => toast.error("Failed to read file");
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleRemoveFile = () => {
    setParsedData(null);
    setUploadProgress({ current: 0, total: 0, success: 0, failed: 0, errors: [] });
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "users_bulk_upload_sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async () => {
    if (!parsedData?.rows?.length) return;

    setProcessing(true);
    setUploadProgress({
      current: 0,
      total: parsedData.rows.length,
      success: 0,
      failed: 0,
      errors: [],
    });

    let successCount = 0;
    const errors = [];

    for (let i = 0; i < parsedData.rows.length; i++) {
      const row = parsedData.rows[i];
      const payload = buildSubmitPayload(row);

      const { isValid, errors: validationErrors } = await validateCreateUserForm(
        payload,
        false
      );
      if (!isValid) {
        const msg = Object.values(validationErrors).join(", ") || "Validation failed";
        errors.push({ row: i + 2, username: row.username, message: msg });
        setUploadProgress((p) => ({ ...p, current: i + 1, failed: errors.length, errors }));
        continue;
      }

      try {
        await postApiData(PAM_BACKEND_API.CREATE_USER, payload);
        const rolePermissions = parseRoleToSystemPermissions(row.role);
        if (rolePermissions.length) {
          await applyUserSystemPermissions(
            payload.username,
            [],
            rolePermissions,
            patchApiData,
            PAM_BACKEND_API.USER_PERMISSIONS(payload.username)
          );
        }
        successCount++;
        setUploadProgress((p) => ({ ...p, current: i + 1, success: successCount }));
      } catch (err) {
        const msg =
          err?.response?.data?.message?.message ??
          err?.response?.data?.message ??
          err?.message ??
          "Unknown error";
        errors.push({ row: i + 2, username: row.username, message: msg });
        setUploadProgress((p) => ({ ...p, current: i + 1, failed: errors.length, errors }));
      }
    }

    setProcessing(false);
    if (successCount > 0) {
      toast.success(`${successCount} user(s) created successfully`);
      onSuccess?.();
      if (errors.length === 0) onClose?.();
    }
    if (errors.length > 0) {
      toast.error(`${errors.length} row(s) failed`);
    }
  };

  const handleClose = () => {
    setParsedData(null);
    setUploadProgress({ current: 0, total: 0, success: 0, failed: 0, errors: [] });
    onClose?.();
  };

  const isRowValid = (row) =>
    row.name?.trim() &&
    row.username?.trim() &&
    row.email?.trim() &&
    row.password?.length >= PASSWORD_MIN_LENGTH &&
    row.date_expired?.trim();

  const progress =
    uploadProgress.total > 0
      ? Math.round((uploadProgress.current / uploadProgress.total) * 100)
      : 0;

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Bulk Create Users" size="lg">
      {processing ? (
        <div className="space-y-4 py-4">
          <Loader />
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-sm text-gray-600 dark:text-slate-400">
              {uploadProgress.current} / {uploadProgress.total}
            </span>
          </div>
          <p className="text-sm text-gray-600 dark:text-slate-400">
            Created: {uploadProgress.success} | Failed: {uploadProgress.failed}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-sm text-gray-600 dark:text-slate-400">
            Required: {REQUIRED_COLUMNS.join(", ")} (password min {PASSWORD_MIN_LENGTH} characters;
            dates YYYY-MM-DD, not before today). Optional: valid_from (enable date, defaults to
            today), organization, role ({OPTIONAL_ROLE_VALUES}).
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              className="btn btn-secondary flex items-center justify-center gap-2"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-4 h-4" />
              Choose CSV File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="btn btn-secondary flex items-center justify-center gap-2"
              onClick={handleDownloadSample}
            >
              <Download className="w-4 h-4" />
              Download Sample CSV
            </button>
          </div>

          {parsedData && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700 dark:text-slate-200 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4" />
                  {parsedData.rows.length} row(s) ready
                </span>
                <button
                  type="button"
                  className="text-sm text-red-500 hover:text-red-600"
                  onClick={handleRemoveFile}
                >
                  Remove file
                </button>
              </div>

              <div className="overflow-x-auto max-h-48 border border-gray-200 dark:border-slate-700 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-slate-800 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-slate-400">#</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-slate-400">name</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-slate-400">username</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-slate-400">email</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-slate-400">organization</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-slate-400">role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                    {parsedData.rows.slice(0, 10).map((row, idx) => (
                      <tr key={idx} className={!isRowValid(row) ? "bg-red-50 dark:bg-red-900/10" : ""}>
                        <td className="px-3 py-2">{idx + 2}</td>
                        <td className="px-3 py-2 font-medium">{row.name || "—"}</td>
                        <td className="px-3 py-2">{row.username || "—"}</td>
                        <td className="px-3 py-2">{row.email || "—"}</td>
                        <td className="px-3 py-2">{row.organization || "—"}</td>
                        <td className="px-3 py-2">{row.role || "user"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedData.rows.length > 10 && (
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Showing first 10 of {parsedData.rows.length} rows
                </p>
              )}

              {uploadProgress.errors?.length > 0 && (
                <div className="border border-red-200 dark:border-red-800 rounded-lg p-3 bg-red-50 dark:bg-red-900/10">
                  <p className="text-sm font-medium text-red-700 dark:text-red-400 mb-2">Errors:</p>
                  <ul className="text-xs text-red-600 dark:text-red-300 space-y-1 max-h-24 overflow-y-auto">
                    {uploadProgress.errors.map((e, i) => (
                      <li key={i}>
                        Row {e.row} ({e.username}): {e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn btn-secondary" onClick={handleClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSubmit}
                  disabled={parsedData.rows.some((r) => !isRowValid(r))}
                >
                  Create {parsedData.rows.length} User(s)
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
};

export default UsersBulkUpload;
