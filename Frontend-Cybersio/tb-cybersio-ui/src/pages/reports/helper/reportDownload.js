import toast from 'react-hot-toast';
import { getBackendAPI, api } from '@tb/cybersio-platform-shared';
import { getAuthToken, getData } from '../../../components/api/fetchApi';
import { API } from '../../../components/api/main';
import {
  mapRelativeToSoarDateRange,
  mapTimeRangeTypeToSoarDateRange,
} from './reportsConfig';
import { appendGroupByQueryParams } from './groupBy';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const triggerBlobDownload = (data, mimeType, filename) => {
  const blob = new Blob([data], { type: mimeType });
  const urlBlob = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = urlBlob;
  link.download = filename;
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(urlBlob);
};

const filenameFromDisposition = (headers, fallback) => {
  const contentDisposition = headers?.['content-disposition'];
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) return match[1];
  }
  return fallback;
};

const buildQueryParams = (service, startDate, endDate, search, filters, columnKeys, agentId, groupBy) => {
  const keysArray = Array.isArray(columnKeys) ? columnKeys : [];
  const visibleColumns = keysArray.filter((key) => key !== 'id');
  const columnFields = visibleColumns.join(',');

  const queryParams = new URLSearchParams({
    service,
    start: startDate,
    end: endDate,
    search: search || '',
    agentId: agentId || '',
  });

  if (columnFields) {
    queryParams.append('columns', columnFields);
  }

  // `locked` is a UI-only flag (non-removable default filters); don't send it to the backend.
  const cleanFilters = (Array.isArray(filters) ? filters : []).map(
    ({ locked, ...rest }) => rest,
  );
  queryParams.append('filters', JSON.stringify(cleanFilters));
  appendGroupByQueryParams(queryParams, groupBy);

  return queryParams;
};

export const handleCsvDownload = async (service, startDate, endDate, search, filters, columnKeys, agentId, groupBy) => {
  const backend = await getBackendAPI();
  const token = getAuthToken();
  const queryParams = buildQueryParams(service, startDate, endDate, search, filters, columnKeys, agentId, groupBy);
  const fullUrl = `${backend}/tbsiem/download/csv?${queryParams.toString()}`;

  const response = await api.get(fullUrl, {
    headers: {
      Accept: XLSX_MIME,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    responseType: 'blob',
  });

  const filename = filenameFromDisposition(
    response.headers,
    `${service}_${new Date().toISOString().split('T')[0]}.xlsx`,
  );
  triggerBlobDownload(response.data, XLSX_MIME, filename);
  toast.success(`${filename} downloaded successfully`, { id: 'report-download' });
};

export const handlePdfDownload = async (service, startDate, endDate, search, filters, columnKeys, agentId, groupBy) => {
  const backend = await getBackendAPI();
  const token = getAuthToken();
  const queryParams = buildQueryParams(service, startDate, endDate, search, filters, columnKeys, agentId, groupBy);
  const fullUrl = `${backend}/tbsiem/download/pdf?${queryParams.toString()}`;

  const response = await api.get(fullUrl, {
    headers: {
      Accept: 'application/pdf',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    responseType: 'blob',
  });

  const filename = filenameFromDisposition(
    response.headers,
    `${service}_${new Date().toISOString().split('T')[0]}.pdf`,
  );
  triggerBlobDownload(response.data, 'application/pdf', filename);
  toast.success(`${filename} downloaded successfully`, { id: 'report-download' });
};

/** Re-download a previously generated report from SIEM/SOAR report history. */
export const handleHistoryDownload = async (historyItemPath, options = {}) => {
  const backend = await getBackendAPI();
  const token = getAuthToken();
  const fullUrl = `${backend}${historyItemPath}`;
  const pathParts = String(historyItemPath).split('/').filter(Boolean);
  const reportId = pathParts[pathParts.length - 1] === 'download'
    ? pathParts[pathParts.length - 2]
    : pathParts[pathParts.length - 1];
  const preferPdf = String(options?.reportType || '').toLowerCase() === 'pdf';

  const response = await api.get(fullUrl, {
    headers: {
      Accept: preferPdf ? 'application/pdf' : XLSX_MIME,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    responseType: 'blob',
  });

  const contentType = response.headers?.['content-type'] || '';
  if (contentType.includes('application/json')) {
    const text = await response.data.text();
    let message = 'Failed to download report';
    try {
      message = JSON.parse(text)?.message || message;
    } catch {
      message = text || message;
    }
    throw new Error(message);
  }

  const isPdf = preferPdf || contentType.includes('application/pdf');
  const mime = isPdf ? 'application/pdf' : XLSX_MIME;
  const fallbackExt = isPdf ? 'pdf' : 'xlsx';
  const filename = filenameFromDisposition(
    response.headers,
    `report-${reportId}.${fallbackExt}`,
  );
  triggerBlobDownload(response.data, mime, filename);
  toast.success(`${filename} downloaded successfully`, { id: 'report-history-download' });
};

/** Agent / Network inventory Excel export — same as SIEM inventory page downloads. */
export const handleInventoryDownload = async (
  downloadPath,
  search = '',
  fallbackName = 'inventory.xlsx',
  groupBy,
) => {
  const backend = await getBackendAPI();
  const token = getAuthToken();
  const queryParams = new URLSearchParams({
    search: search || '',
  });
  appendGroupByQueryParams(queryParams, groupBy);
  const fullUrl = `${backend}${downloadPath}?${queryParams.toString()}`;

  const response = await api.get(fullUrl, {
    headers: {
      Accept: XLSX_MIME,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    responseType: 'blob',
  });

  const filename = filenameFromDisposition(response.headers, fallbackName);
  triggerBlobDownload(response.data, XLSX_MIME, filename);
  toast.success(`${filename} downloaded successfully`, { id: 'report-download' });
};

const toDateOnly = (value) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    const str = String(value);
    return str.length >= 10 ? str.slice(0, 10) : null;
  }
  return d.toISOString().slice(0, 10);
};

/** Resolve a seeded tbSOAR default report template by module key. */
export const resolveSoarReportTemplate = async (module) => {
  const response = await getData(API.SOAR_REPORTS, {
    module,
    limit: 20,
    page: 0,
  });
  const rows = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response)
      ? response
      : [];

  const match = rows.find(
    (row) =>
      String(row?.module || '').toLowerCase() === String(module).toLowerCase()
      && (row?.is_default === true || String(row?.is_default).toLowerCase() === 'true'),
  ) || rows.find(
    (row) => String(row?.module || '').toLowerCase() === String(module).toLowerCase(),
  );

  if (!match?.uuid && !match?.report_id) {
    throw new Error(`SOAR report template not found for module "${module}"`);
  }
  return match;
};

/**
 * Download a tbSOAR default report (PDF or Excel).
 * Uses download query overrides — same API as SOAR Reports v2 Generate.
 */
export const handleSoarReportDownload = async ({
  module,
  format = 'csv',
  timeRangeType = 'last_7_days',
  startDate = null,
  endDate = null,
}) => {
  const template = await resolveSoarReportTemplate(module);
  const reportId = template.uuid || template.report_id;
  const resolvedFormat = String(format || 'csv').toLowerCase() === 'pdf' ? 'pdf' : 'csv';

  const backend = await getBackendAPI();
  const token = getAuthToken();
  const queryParams = new URLSearchParams({ format: resolvedFormat });

  const soarRange = mapTimeRangeTypeToSoarDateRange(timeRangeType)
    || mapRelativeToSoarDateRange(timeRangeType);
  const isCustom = !soarRange || timeRangeType === 'custom_range';

  if (isCustom) {
    const start = toDateOnly(startDate);
    const end = toDateOnly(endDate);
    if (!start || !end) {
      throw new Error('Please select start and end dates');
    }
    queryParams.set('date_range', 'CUSTOM');
    queryParams.set('relative_time', 'false');
    queryParams.set('start_date', start);
    queryParams.set('end_date', end);
  } else {
    queryParams.set('date_range', soarRange);
    queryParams.set('relative_time', 'true');
  }

  const downloadPath = `/tbsoar/v1/reports/${encodeURIComponent(String(reportId))}/download`;
  const fullUrl = `${backend}${downloadPath}?${queryParams.toString()}`;

  const response = await api.get(fullUrl, {
    headers: {
      Accept: resolvedFormat === 'pdf' ? 'application/pdf' : XLSX_MIME,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    responseType: 'blob',
  });

  const contentType = response.headers?.['content-type'] || '';
  if (contentType.includes('application/json')) {
    const text = await response.data.text();
    let message = 'Failed to download SOAR report';
    try {
      message = JSON.parse(text)?.message || message;
    } catch {
      message = text || message;
    }
    throw new Error(message);
  }

  const fallbackExt = resolvedFormat === 'pdf' ? 'pdf' : 'xlsx';
  const fallbackName = `${String(template.name || module).replace(/[^\w.-]+/g, '_')}_${new Date().toISOString().split('T')[0]}.${fallbackExt}`;
  const filename = filenameFromDisposition(response.headers, fallbackName);
  const mime = resolvedFormat === 'pdf' ? 'application/pdf' : XLSX_MIME;
  triggerBlobDownload(response.data, mime, filename);
  toast.success(`${filename} downloaded successfully`, { id: 'report-download' });
};
