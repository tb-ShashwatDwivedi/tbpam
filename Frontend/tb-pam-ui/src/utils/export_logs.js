import { getApiData } from "./api_new";
import toast from "react-hot-toast";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const EXPORT_FORMATS = Object.freeze({ CSV: "csv", PDF: "pdf" });

/** Humanize key for column header (e.g. asset_ip -> Asset / IP, created_at -> Created At). */
function keyToHeader(key) {
  if (!key || typeof key !== "string") return key;
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Flatten row: use row.row if present so we have a single-level object. */
function normalizeRow(row) {
  const r = row?.row ?? row;
  if (!r || typeof r !== "object") return {};
  return { ...r };
}

/** Get ordered list of column keys from data (union of all keys, order from first row). */
function getHeadersFromRows(rows) {
  if (!rows?.length) return [];
  const keySet = new Set();
  rows.forEach((row) => Object.keys(normalizeRow(row)).forEach((k) => keySet.add(k)));
  const firstKeys = Object.keys(normalizeRow(rows[0]));
  const ordered = [...firstKeys];
  keySet.forEach((k) => {
    if (!ordered.includes(k)) ordered.push(k);
  });
  return ordered;
}

const COMPACT_DATE_OPTIONS = {
  year: "2-digit",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
};

const DATE_FIELD_KEY_PATTERN =
  /(?:^|_)(at|date|time|timestamp)(?:$|_)|(?:At|Date|Time|Timestamp)$/;

function isDateFieldKey(key) {
  if (!key || typeof key !== "string") return false;
  return DATE_FIELD_KEY_PATTERN.test(key);
}

function isIsoDateString(str) {
  return /^\d{4}[-/]\d{2}[-/]\d{2}/.test(str);
}

/** Format a cell value for export: full data preserved, compact dates only. No truncation; wrapping is allowed. */
function formatCellValue(value, key = "") {
  if (value == null || value === "") return "-";
  if (typeof value === "object") {
    if (value?.label != null) return String(value.label);
    if (Object.prototype.toString.call(value) === "[object Date]") {
      return value.toLocaleString(undefined, COMPACT_DATE_OPTIONS);
    }
    return JSON.stringify(value);
  }
  const str = String(value);

  if (isDateFieldKey(key) || isIsoDateString(str)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime()) && date.getTime() !== 0) {
      return date.toLocaleString(undefined, COMPACT_DATE_OPTIONS);
    }
  }

  return str;
}

/** Build header labels (humanized) and body rows from normalized data. */
function buildExportData(rows, columns) {
  const normalized = rows.map(normalizeRow);
  const keys = Array.isArray(columns) && columns.length
    ? columns.map((col) => col.key).filter(Boolean)
    : getHeadersFromRows(normalized);
  const headers = Array.isArray(columns) && columns.length
    ? columns.map((col) => col.header || keyToHeader(col.key))
    : keys.map(keyToHeader);
  const body = normalized.map((row) =>
    keys.map((key) => formatCellValue(row[key], key))
  );
  return { headers, body };
}

function getNextExportFilename(base, ext) {
  const key = `export_counter_${base}_${ext}`;
  const current = Number(localStorage.getItem(key) || "0") + 1;
  localStorage.setItem(key, String(current));
  return `${base}_${current}.${ext}`;
}

function convertToCSV(headers, bodyRows) {
  const headerLine = headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(",");
  const dataLines = bodyRows.map((row) =>
    row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
  );
  return [headerLine, ...dataLines].join("\n");
}

function downloadCSV(csv, filename) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadPDF(headers, bodyRows, filename) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const fontSize = headers.length > 10 ? 7 : 8;
  autoTable(doc, {
    head: [headers],
    body: bodyRows,
    startY: 16,
    margin: { left: 8, right: 8, top: 12, bottom: 10 },
    tableWidth: "auto",
    styles: {
      fontSize,
      cellPadding: 1.6,
      overflow: "linebreak",
      valign: "middle",
      minCellHeight: 6,
    },
    headStyles: {
      fillColor: [71, 85, 105],
      textColor: 255,
      fontSize,
      fontStyle: "bold",
      overflow: "linebreak",
      halign: "left",
      valign: "middle",
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });
  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text(filename.replace(/_\d+\.\w+$/, "").replace(/_/g, " "), 8, 10);
  doc.save(filename);
}

/**
 * Generic export: fetches from apiUrl with params, derives columns from data,
 * exports as CSV or PDF. Works for any log type (login, command, etc.).
 * @param {string} apiUrl - Download API URL
 * @param {object} params - Query params (interval, format, type, etc.)
 * @param {string} [params.filenameBase='audit_logs'] - Base name for downloaded file
 */
export const exportLogs = async (apiUrl, params = {}) => {
  const {
    interval = "1d",
    format = EXPORT_FORMATS.CSV,
    filenameBase = "audit_logs",
    columns,
    transformRow,
    ...restParams
  } = params;

  try {
    const res = await getApiData(apiUrl, { interval, ...restParams });
    const rawRows = res?.data ?? res?.logs ?? [];
    const rows = typeof transformRow === "function" ? rawRows.map(transformRow) : rawRows;

    if (!rows.length) {
      toast.error("No data to export");
      return;
    }

    const { headers, body } = buildExportData(rows, columns);
    const ext = format === EXPORT_FORMATS.PDF ? "pdf" : "csv";
    const filename = getNextExportFilename(filenameBase, ext);

    if (format === EXPORT_FORMATS.PDF) {
      downloadPDF(headers, body, filename);
      toast.success("PDF exported successfully");
    } else {
      const csv = convertToCSV(headers, body);
      downloadCSV(csv, filename);
      toast.success("CSV exported successfully");
    }
  } catch (error) {
    console.error("Export error:", error);
    toast.error("Export failed");
  }
};

export { EXPORT_FORMATS };
