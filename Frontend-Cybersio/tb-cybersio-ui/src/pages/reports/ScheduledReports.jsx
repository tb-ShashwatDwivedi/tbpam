import React, { useState } from 'react';
import { Table, Modal, ConfirmDialog, useSharedUser } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import Header from '../../components/header/Header';
import ConfigureReportModal from './components/ConfigureReportModal';
import { scheduledReportsHeaderCells } from '../../components/headerCells/ReportsHeaderCells';
import { allColumns } from './helper/allAvailableColumns';
import {
  SIEM_REPORT_CONFIG,
  SOAR_REPORT_CONFIG,
  FREQUENCY_OPTIONS,
  MAX_SCHEDULE_RECIPIENT_EMAILS,
  ADMIN_ROLES,
  buildCronExpression,
  mapRelativeToTimeRangeType,
  normalizeExecutionTime,
  toReportDateOnly,
} from './helper/reportsConfig';
import {
  scheduleFormFromCronExpression,
  getAgentIdFromScheduleRow,
  getExecutionTimeFromCron,
} from './helper/scheduleHelpers';
import {
  createDefaultGroupBy,
  hydrateGroupByFromRow,
  groupByToPayload,
} from './helper/groupBy';
import { patchData, deleteData, putData } from '../../components/api/fetchApi';
import { API } from '../../components/api/main';

const PRODUCT_SOURCES = [
  { value: 'siem', label: 'tbSIEM' },
  { value: 'soar', label: 'tbSOAR' },
];

const sectionForRow = (row) => {
  const hasSoarMarkers = Boolean(
    row?.scheduler_name
    || row?.template_name
    || row?.uuid
    || row?.last_run_status
    || row?.timeRangeType
    || row?.formats
    || row?.execution_time
    || row?.frequency,
  );

  if (hasSoarMarkers) {
    const templateName = String(row?.template_name || row?.scheduler_name || row?.report_name || '').trim();
    const soarEntry = Object.values(SOAR_REPORT_CONFIG).find((cfg) =>
      cfg.templateName === templateName
      || cfg.name === templateName
      || cfg.service === row?.service,
    );

    return {
      id: row?.service || soarEntry?.service || row?.template_name || row?.scheduler_name || row?.uuid || 'report',
      name: soarEntry?.name || row?.scheduler_name || row?.report_name || row?.template_name || row?.service || 'SOAR Report',
      type: 'soar',
      description: soarEntry?.description || row?.description || '',
      exportColumns: soarEntry?.exportColumns || [],
      module: soarEntry?.module,
      templateName: soarEntry?.templateName || row?.template_name,
    };
  }

  const entry = Object.values(SIEM_REPORT_CONFIG).find((c) => c.service === row?.service);
  return {
    id: row?.service || row?.template_name || row?.scheduler_name || row?.uuid || 'report',
    name: entry?.name || row?.scheduler_name || row?.report_name || row?.template_name || row?.service || 'Report',
    type: 'event',
    description: row?.description || '',
    exportColumns: entry?.exportColumns || [],
  };
};

export default function ScheduledReports() {
  const [productSource, setProductSource] = useState('siem');
  const [refreshTrigger, setRefreshTrigger] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toggleLoadingId, setToggleLoadingId] = useState(null);
  const [editScheduleSubmitting, setEditScheduleSubmitting] = useState(false);

  const [editReportFilters, setEditReportFilters] = useState({
    startDate: '',
    endDate: '',
    format: 'csv',
    selectedColumns: [],
    searchQuery: '',
    agentId: '',
    filters: [],
    timeRangeType: 'last_24_hours',
    groupBy: createDefaultGroupBy(),
  });
  const [editAgentIdInput, setEditAgentIdInput] = useState('');
  const [editIsSchedule, setEditIsSchedule] = useState(false);
  const [editScheduleForm, setEditScheduleForm] = useState({
    frequency: 'daily',
    executionTime: '',
    customCron: '',
    timezone: 'Asia/Kolkata',
    recipients: [],
    username: '',
  });

  const isSiem = productSource === 'siem';

  // Same RBAC gate as SIEM: only admin roles see pause/edit/delete actions.
  const { user_info, userProfile } = useSharedUser();
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace('cyb.', ''),
  );
  const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
  const hasPermissions = userRoles?.some((role) => ADMIN_ROLES.includes(role));

  const scheduleApiEndpoint = isSiem
    ? API.SIEM_GET_SCHEDULE_REPORTS
    : API.SOAR_GET_SCHEDULE_REPORTS;

  const handleProductSourceChange = (value) => {
    setProductSource(value);
    setIsEditOpen(false);
    setEditRow(null);
    setConfirmOpen(false);
    setPendingDelete(null);
    // Table fetch effect keys off refreshTrigger (apiEndpoint alone is not a dep).
    setRefreshTrigger((prev) => !prev);
  };

  const handleToggleStatus = async (row) => {
    const id = row?.id ?? row?.uuid;
    if (!id) return;

    const rawStatus = String(row?.status || row?.last_run_status || '').toLowerCase();
    const isActive = rawStatus === 'active' || rawStatus === 'enabled';

    setToggleLoadingId(id);
    try {
      const url = isActive
        ? isSiem
          ? API.SIEM_PAUSE_SCHEDULE_REPORT(id)
          : API.SOAR_PAUSE_SCHEDULE_REPORT(id)
        : isSiem
          ? API.SIEM_RESUME_SCHEDULE_REPORT(id)
          : API.SOAR_RESUME_SCHEDULE_REPORT(id);

      await patchData(url, {
        status: isActive ? 'PAUSED' : 'ACTIVE',
      });

      toast.success(isActive ? 'Schedule paused' : 'Schedule resumed');
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to update schedule');
    } finally {
      setToggleLoadingId(null);
    }
  };

  const onDeleteClick = (row) => {
    setPendingDelete(row);
    setConfirmOpen(true);
  };

  const handleDelete = async () => {
    const id = pendingDelete?.id ?? pendingDelete?.uuid;
    if (!id) return;

    setDeleteLoading(true);
    try {
      const url = isSiem
        ? API.SIEM_DELETE_SCHEDULE_REPORT(id)
        : API.SOAR_DELETE_SCHEDULE_REPORT(id);
      await deleteData(url);
      toast.success('Schedule deleted');
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to delete schedule');
    } finally {
      setDeleteLoading(false);
      setConfirmOpen(false);
      setPendingDelete(null);
    }
  };

  const handleEdit = (row) => {
    const agentStr = getAgentIdFromScheduleRow(row);
    const cronExpr = row?.cron_expression ?? row?.cronExpression;
    const cronDerived = scheduleFormFromCronExpression(cronExpr);
    const selectedSection = sectionForRow(row);
    const isSoarRow = selectedSection?.type === 'soar';

    const scheduleFrequency = row?.frequency || cronDerived.frequency || 'daily';
    const scheduleExecutionTime = row?.execution_time || row?.executionTime || cronDerived.executionTime || '09:00';
    const timeRangeType = row?.timeRangeType || row?.time_range_type || 'last_7_days';

    setEditReportFilters({
      startDate: row?.startDate || row?.start_date || '',
      endDate: row?.endDate || row?.end_date || '',
      format: row?.formats || row?.format || 'csv',
      selectedColumns: isSoarRow ? [] : (Array.isArray(row?.columns) ? row.columns : []),
      searchQuery: row?.search || '',
      agentId: agentStr,
      filters: Array.isArray(row?.filters) ? row.filters : [],
      timeRangeType,
      groupBy: hydrateGroupByFromRow(row),
    });
    setEditAgentIdInput(agentStr);
    setEditIsSchedule(true);
    setEditScheduleForm({
      frequency: isSoarRow && !cronExpr ? scheduleFrequency : cronDerived.frequency,
      executionTime: isSoarRow && !cronExpr ? String(scheduleExecutionTime).slice(0, 5) : cronDerived.executionTime,
      customCron: cronDerived.customCron,
      timezone: row?.timezone || 'Asia/Kolkata',
      recipients: Array.isArray(row?.recipients) ? row.recipients : [],
      username: row?.created_by || '',
    });

    setEditRow(row);
    setIsEditOpen(true);
  };

  const updateEditScheduleField = (field, value) => {
    setEditScheduleForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditStartDateChange = (value) => {
    setEditReportFilters((prev) => ({ ...prev, startDate: value }));
  };

  const handleEditEndDateChange = (value) => {
    setEditReportFilters((prev) => ({ ...prev, endDate: value }));
  };

  const handleEditRelativeTimeChange = (relativeValue) => {
    setEditReportFilters((prev) => ({
      ...prev,
      timeRangeType: mapRelativeToTimeRangeType(relativeValue),
    }));
  };

  const handleEditTimeModeChange = (mode) => {
    if (mode === 'absolute') {
      setEditReportFilters((prev) => ({ ...prev, timeRangeType: 'custom_range' }));
    }
  };

  const handleEditAgentIdChange = (value) => {
    setEditAgentIdInput(value);
    const agentIdColumn = 'agent.id';

    if (value != null && String(value).trim() !== '') {
      const trimmed = String(value).trim();
      const formattedQuery = `agent.id = "${trimmed}"`;
      setEditReportFilters((prev) => {
        const selectedColumns = prev.selectedColumns.includes(agentIdColumn)
          ? prev.selectedColumns
          : [...prev.selectedColumns, agentIdColumn];
        return {
          ...prev,
          agentId: trimmed,
          searchQuery: formattedQuery,
          selectedColumns,
        };
      });
    } else {
      setEditReportFilters((prev) => {
        const selectedColumns = prev.selectedColumns.filter((col) => col !== agentIdColumn);
        return {
          ...prev,
          agentId: '',
          searchQuery: '',
          selectedColumns,
        };
      });
    }
  };

  const handleEditColumnToggle = (columnKey) => {
    setEditReportFilters((prev) => {
      const selectedColumns = prev.selectedColumns.includes(columnKey)
        ? prev.selectedColumns.filter((col) => col !== columnKey)
        : [...prev.selectedColumns, columnKey];
      return {
        ...prev,
        selectedColumns,
      };
    });
  };

  const handleEditSelectAllColumns = (newSelected) => {
    setEditReportFilters((prev) => ({
      ...prev,
      selectedColumns: newSelected,
    }));
  };

  const handleEditFiltersChange = (newFilters) => {
    setEditReportFilters((prev) => ({ ...prev, filters: newFilters }));
  };

  const handleEditRecipientChange = (index, value) => {
    setEditScheduleForm((prev) => {
      const next = [...(prev.recipients || [])];
      next[index] = value;
      return { ...prev, recipients: next };
    });
  };

  const addEditRecipient = () => {
    setEditScheduleForm((prev) => {
      const current = prev.recipients || [];
      if (current.length >= MAX_SCHEDULE_RECIPIENT_EMAILS) {
        toast.error(`A maximum of ${MAX_SCHEDULE_RECIPIENT_EMAILS} recipient emails is allowed`);
        return prev;
      }
      return { ...prev, recipients: [...current, ''] };
    });
  };

  const removeEditRecipient = (index) => {
    setEditScheduleForm((prev) => ({
      ...prev,
      recipients: (prev.recipients || []).filter((_, i) => i !== index),
    }));
  };

  const handleEditScheduleSubmit = async () => {
    if (!editRow) return;
    const id = editRow.id ?? editRow.uuid;
    if (!id) return;

    if (!editReportFilters.startDate || !editReportFilters.endDate) {
      toast.error('Please select start and end dates before saving');
      return;
    }

    // if (!editReportFilters.selectedColumns || editReportFilters.selectedColumns.length === 0) {
    //   toast.error('Please select at least one column before saving');
    //   return;
    // }

    const emails = (editScheduleForm.recipients || []).map((e) => e.trim()).filter(Boolean);
    if (emails.length === 0) {
      toast.error('Please add at least one recipient email');
      return;
    }

    if (emails.length > MAX_SCHEDULE_RECIPIENT_EMAILS) {
      toast.error(`A maximum of ${MAX_SCHEDULE_RECIPIENT_EMAILS} recipient emails is allowed`);
      return;
    }

    const normalizedEmails = emails.map((e) => e.toLowerCase());
    if (new Set(normalizedEmails).size !== normalizedEmails.length) {
      toast.error('Duplicate recipient email is not allowed.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalid = emails.find((e) => !emailRegex.test(e));
    if (invalid) {
      toast.error('Please enter valid email address(es)');
      return;
    }

    if (editScheduleForm.frequency === 'custom' && !editScheduleForm.customCron.trim()) {
      toast.error('Please enter a cron expression');
      return;
    }

    const executionTimeForSubmit =
      (editScheduleForm.executionTime || '').trim()
      || getExecutionTimeFromCron(editRow?.cron_expression ?? editRow?.cronExpression)
      || '00:00';
    const cronExpression = buildCronExpression(
      editScheduleForm.frequency,
      executionTimeForSubmit,
      editScheduleForm.customCron,
    );

    const groupByValue = groupByToPayload(editReportFilters.groupBy).groupBy;

    const payload = {
      service: editRow.service,
      columns: editReportFilters.selectedColumns,
      filters: (editReportFilters.filters || []).map(({ locked, ...rest }) => rest),
      search: editReportFilters.searchQuery || '',
      agentId: editReportFilters.agentId || null,
      format: editReportFilters.format || editRow.format || 'csv',
      // cronExpression,
      timezone: editScheduleForm.timezone,
      timeRangeType: editReportFilters.timeRangeType || editRow.time_range_type,
      recipients: emails,
      groupBy: groupByValue,
      username: editRow.created_by || '',
    };

    setEditScheduleSubmitting(true);
    try {
      const url = isSiem
        ? API.SIEM_PUT_SCHEDULE_REPORT(id)
        : API.SOAR_PUT_SCHEDULE_REPORT(id);
      await putData(url, isSiem ? payload : {
        ...payload,
        status: editRow?.status || 'ACTIVE',
        frequency: editScheduleForm.frequency,
        execution_time: normalizeExecutionTime(editScheduleForm.executionTime || '09:00'),
        recipients: emails,
        scheduler_name: editRow?.scheduler_name || editRow?.report_name || editRow?.service || 'SOAR Report',
        template_name: editRow?.template_name || editRow?.report_name || editRow?.service || 'report',
        timeRangeType: editReportFilters.timeRangeType || editRow.time_range_type || 'last_7_days',
        formats: editReportFilters.format || editRow.format || 'csv',
      }, {
        'Content-Type': 'application/json',
      });
      toast.success('Schedule updated successfully');
      setIsEditOpen(false);
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to update schedule');
    } finally {
      setEditScheduleSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Header
        heading="Scheduled Reports"
        description={
          isSiem
            ? 'Manage recurring tbSIEM report jobs for your organization.'
            : 'Manage recurring tbSOAR report jobs for your organization.'
        }
        actions={(
          <select
            value={productSource}
            onChange={(e) => handleProductSourceChange(e.target.value)}
            aria-label="Report product source"
            className="min-w-[140px] px-3 py-2 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
          >
            {PRODUCT_SOURCES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      />

      <Table
        key={productSource}
        columns={scheduledReportsHeaderCells(
          handleToggleStatus,
          onDeleteClick,
          handleEdit,
          hasPermissions,
          toggleLoadingId,
          productSource,
        )}
        apiEndpoint={scheduleApiEndpoint}
        pagination
        max={20}
        showTotal
        totalLabel="Total Scheduled Reports"
        refreshTrigger={refreshTrigger}
        showColumnSelector={false}
        emptyMessage={
          isSiem
            ? 'No scheduled SIEM reports.'
            : 'No scheduled SOAR reports.'
        }
        rowIdKey={isSiem ? 'id' : 'uuid'}
      />

      {isEditOpen && (
        <Modal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          title="Edit Scheduled Report"
          size="lg"
        >
          <ConfigureReportModal
            filters={{
              reportFilters: editReportFilters,
              setReportFilters: setEditReportFilters,
              agentIdInput: editAgentIdInput,
              allColumns,
            }}
            schedule={{
              isSchedule: editIsSchedule,
              setIsSchedule: setEditIsSchedule,
              scheduleForm: editScheduleForm,
              updateScheduleField: updateEditScheduleField,
              FREQUENCY_OPTIONS,
              isScheduling: editScheduleSubmitting,
            }}
            handlers={{
              handleStartDateChange: handleEditStartDateChange,
              handleEndDateChange: handleEditEndDateChange,
              handleRelativeTimeChange: handleEditRelativeTimeChange,
              handleTimeModeChange: handleEditTimeModeChange,
              handleAgentIdChange: handleEditAgentIdChange,
              handleColumnToggle: handleEditColumnToggle,
              handleSelectAllColumns: handleEditSelectAllColumns,
              handleFiltersChange: handleEditFiltersChange,
              removeRecipient: removeEditRecipient,
              handleRecipientChange: handleEditRecipientChange,
              addRecipient: addEditRecipient,
              handleSubmitReport: () => { },
              handleScheduleSubmit: handleEditScheduleSubmit,
              setIsPopupOpen: setIsEditOpen,
            }}
            generatingStates={{}}
            selectedSection={sectionForRow(editRow)}
            isEdit
          />
        </Modal>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Scheduled Report"
        message="Are you sure you want to delete this scheduled report?"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />
    </div>
  );
}
