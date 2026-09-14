import React, { useState } from 'react';
import { Modal, useSharedUser } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import Header from '../../components/header/Header';
import ReportSummaryCards from './components/ReportSummaryCards';
import ReportCard from './components/ReportCard';
import ConfigureReportModal from './components/ConfigureReportModal';
import { REPORT_CATALOG, REPORT_SUMMARY } from './data/reportsData';
import { allColumns } from './helper/allAvailableColumns';
import {
  REPORT_CONFIG,
  FREQUENCY_OPTIONS,
  MAX_SCHEDULE_RECIPIENT_EMAILS,
  buildCronExpression,
  mapRelativeToTimeRangeType,
  normalizeExecutionTime,
  toReportDateOnly,
} from './helper/reportsConfig';
import {
  handleCsvDownload,
  handlePdfDownload,
  handleInventoryDownload,
  handleSoarReportDownload,
  resolveSoarReportTemplate,
} from './helper/reportDownload';
import {
  createDefaultGroupBy,
  groupByToPayload,
} from './helper/groupBy';
import { postData } from '../../components/api/fetchApi';
import { API } from '../../components/api/main';

export default function GenerateReport() {
  const securityReports = REPORT_CATALOG.filter((r) => r.category === 'security');
  const complianceReports = REPORT_CATALOG.filter((r) => r.category === 'compliance');
  const { user_info } = useSharedUser();

  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [selectedSection, setSelectedSection] = useState(null);
  const [generatingStates, setGeneratingStates] = useState({});
  const [reportFilters, setReportFilters] = useState({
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
  const [agentIdInput, setAgentIdInput] = useState('');
  const [isSchedule, setIsSchedule] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    frequency: 'daily',
    executionTime: '09:00',
    customCron: '',
    timezone: 'Asia/Kolkata',
    recipients: [''],
    username: '',
  });

  const handleSelectReport = (report) => {
    const config = REPORT_CONFIG[report.id];
    if (!config) {
      toast('This report is not available yet.', { id: 'report-unavailable' });
      return;
    }

    const isAnyGenerating = Object.values(generatingStates).some((state) => state === true);
    if (isAnyGenerating) return;

    const defaultFormat = config.type === 'inventory'
      ? 'xlsx'
      : (config.defaultFormat || 'csv');

    setSelectedSection({
      id: config.service,
      name: config.name,
      catalogId: report.id,
      type: config.type || 'event',
      module: config.module,
      templateName: config.templateName,
      downloadPath: config.downloadPath,
      exportColumns: config.exportColumns || [],
      searchPlaceholder: config.searchPlaceholder,
      description: config.description,
    });
    setReportFilters({
      startDate: '',
      endDate: '',
      format: defaultFormat,
      selectedColumns: config.defaultColumns ? [...config.defaultColumns] : [],
      searchQuery: '',
      agentId: '',
      filters: config.defaultFilters ? config.defaultFilters.map((f) => ({ ...f })) : [],
      timeRangeType: config.type === 'soar' ? 'last_7_days' : 'last_24_hours',
      groupBy: createDefaultGroupBy(),
    });
    setAgentIdInput('');
    setScheduleForm({
      frequency: 'daily',
      executionTime: '09:00',
      customCron: '',
      timezone: 'Asia/Kolkata',
      recipients: [''],
      username: '',
    });
    setIsSchedule(false);
    setIsPopupOpen(true);
  };

  const handleColumnToggle = (columnKey) => {
    setReportFilters((prev) => {
      const selectedColumns = prev.selectedColumns.includes(columnKey)
        ? prev.selectedColumns.filter((col) => col !== columnKey)
        : [...prev.selectedColumns, columnKey];
      return {
        ...prev,
        selectedColumns,
      };
    });
  };

  const handleSelectAllColumns = (newSelectedColumns) => {
    setReportFilters((prev) => ({
      ...prev,
      selectedColumns: newSelectedColumns,
    }));
  };

  const handleStartDateChange = (startDate) => {
    setReportFilters((prev) => ({ ...prev, startDate }));
  };

  const handleEndDateChange = (endDate) => {
    setReportFilters((prev) => ({ ...prev, endDate }));
  };

  const handleRelativeTimeChange = (relativeValue) => {
    setReportFilters((prev) => ({
      ...prev,
      timeRangeType: relativeValue == null
        ? 'custom_range'
        : mapRelativeToTimeRangeType(relativeValue),
    }));
  };

  const handleTimeModeChange = (mode) => {
    if (mode === 'absolute') {
      setReportFilters((prev) => ({ ...prev, timeRangeType: 'custom_range' }));
    }
  };

  const handleFiltersChange = (newFilters) => {
    setReportFilters((prev) => ({ ...prev, filters: newFilters }));
  };

  const handleAgentIdChange = (value) => {
    setAgentIdInput(value);
    const agentIdColumn = 'agent.id';

    if (value && value.trim() !== '') {
      const trimmed = value.trim();
      const formattedQuery = `agent.id = "${trimmed}"`;
      setReportFilters((prev) => {
        const selectedColumns = prev.selectedColumns.includes(agentIdColumn)
          ? prev.selectedColumns
          : [...prev.selectedColumns, agentIdColumn];
        return {
          ...prev,
          searchQuery: formattedQuery,
          selectedColumns,
        };
      });
    } else {
      setReportFilters((prev) => {
        const selectedColumns = prev.selectedColumns.filter((col) => col !== agentIdColumn);
        return {
          ...prev,
          searchQuery: '',
          selectedColumns,
        };
      });
    }
  };

  const handleSubmitReport = async () => {
    if (!selectedSection?.id) {
      toast.error('Invalid report selected');
      return;
    }

    const isInventory = selectedSection.type === 'inventory';
    const isSoar = selectedSection.type === 'soar';

    if (!isInventory) {
      if (!reportFilters.startDate || !reportFilters.endDate) {
        toast.error('Please select start and end dates');
        return;
      }

      if (!isSoar && reportFilters.selectedColumns.length === 0) {
        toast.error('Please select at least one column');
        return;
      }
    }

    setGeneratingStates((prev) => ({ ...prev, [selectedSection.id]: true }));

    try {
      if (isInventory) {
        const fallbackName = `${selectedSection.id}_${new Date().toISOString().split('T')[0]}.xlsx`;
        await handleInventoryDownload(
          selectedSection.downloadPath,
          reportFilters.searchQuery,
          fallbackName,
          reportFilters.groupBy,
        );
      } else if (isSoar) {
        await handleSoarReportDownload({
          module: selectedSection.module,
          format: reportFilters.format || 'csv',
          timeRangeType: reportFilters.timeRangeType || 'last_7_days',
          startDate: reportFilters.startDate,
          endDate: reportFilters.endDate,
        });
      } else {
        const isPdf = (reportFilters.format || 'csv') === 'pdf';
        const downloadHandler = isPdf ? handlePdfDownload : handleCsvDownload;
        await downloadHandler(
          selectedSection.id,
          reportFilters.startDate,
          reportFilters.endDate,
          reportFilters.searchQuery,
          reportFilters.filters,
          reportFilters.selectedColumns,
          reportFilters.agentId,
          reportFilters.groupBy,
        );
      }

      setIsPopupOpen(false);
    } catch (error) {
      toast.error('Report generation failed: ' + (error.message || 'Unknown error'));
    } finally {
      setGeneratingStates((prev) => ({ ...prev, [selectedSection.id]: false }));
    }
  };

  const updateScheduleField = (field, value) => {
    setScheduleForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleRecipientChange = (index, value) => {
    setScheduleForm((prev) => {
      const next = [...prev.recipients];
      next[index] = value;
      return { ...prev, recipients: next };
    });
  };

  const addRecipient = () => {
    setScheduleForm((prev) => {
      if (prev.recipients.length >= MAX_SCHEDULE_RECIPIENT_EMAILS) {
        toast.error(`A maximum of ${MAX_SCHEDULE_RECIPIENT_EMAILS} recipient emails is allowed`);
        return prev;
      }
      return { ...prev, recipients: [...prev.recipients, ''] };
    });
  };

  const removeRecipient = (index) => {
    setScheduleForm((prev) => ({
      ...prev,
      recipients: prev.recipients.filter((_, i) => i !== index),
    }));
  };

  const handleScheduleSubmit = async () => {
    if (!isSchedule) return;

    const isSoar = selectedSection?.type === 'soar';

      if (isSoar) {
        if (scheduleForm.frequency === 'custom' && !scheduleForm.customCron.trim()) {
          toast.error('Please enter a cron expression');
          return;
        }
        if (scheduleForm.frequency !== 'custom' && !scheduleForm.executionTime) {
          toast.error('Please select an execution time');
          return;
        }
        if (
          reportFilters.timeRangeType === 'custom_range'
          && (!reportFilters.startDate || !reportFilters.endDate)
        ) {
          toast.error('Please select start and end dates');
          return;
        }
      } else {
        if (!reportFilters.startDate || !reportFilters.endDate) {
          toast.error('Please select start and end dates before scheduling');
          return;
        }

        if (reportFilters.selectedColumns.length === 0) {
          toast.error('Please select at least one column before scheduling');
          return;
        }

        if (scheduleForm.frequency === 'custom' && !scheduleForm.customCron.trim()) {
          toast.error('Please enter a cron expression');
          return;
        }
      }

    const emails = scheduleForm.recipients.map((e) => e.trim()).filter(Boolean);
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

    const createdBy =
      user_info?.user_name
      || JSON.parse(localStorage.getItem('user_info') || '{}')?.user_name
      || 'admin';

    try {
      setIsScheduling(true);

      if (isSoar) {
        const frequency = scheduleForm.frequency || 'daily';
        const executionTime = scheduleForm.executionTime || '09:00';

        // Prefer live template `name` from GET /tbsoar/v1/reports (by module).
        let templateName = null;
        if (selectedSection?.module) {
          try {
            const template = await resolveSoarReportTemplate(selectedSection.module);
            templateName = template?.name || null;
          } catch {
            templateName = null;
          }
        }
        templateName = templateName
          || selectedSection?.templateName
          || REPORT_CONFIG[selectedSection?.catalogId]?.templateName;
        if (!templateName) {
          toast.error('SOAR report template not found');
          return;
        }

        const format = String(reportFilters.format || 'csv').toLowerCase();
        const timeRangeType = reportFilters.timeRangeType || 'last_7_days';
        const isCustomRange = timeRangeType === 'custom_range';

        const payload = {
          scheduler_name: selectedSection?.name || 'SOAR Report',
          template_name: templateName,
          timeRangeType: isCustomRange ? 'custom' : timeRangeType,
          formats: format,
          recipients: emails,
          status: 'ACTIVE',
          created_by: createdBy,
        };

        // Custom cron overrides the preset frequency + execution time cadence.
        if (frequency === 'custom') {
          payload.cronExpression = buildCronExpression(
            frequency,
            executionTime,
            scheduleForm.customCron,
          );
        } else {
          payload.frequency = frequency;
          payload.execution_time = normalizeExecutionTime(executionTime);
        }

        if (isCustomRange) {
          payload.startDate = toReportDateOnly(reportFilters.startDate);
          payload.endDate = toReportDateOnly(reportFilters.endDate);
        }

        await postData(API.SOAR_SCHEDULE_REPORT, payload);
      } else {
        const cronExpression = buildCronExpression(
          scheduleForm.frequency,
          scheduleForm.executionTime,
          scheduleForm.customCron,
        );

        const payload = {
          service: selectedSection?.id,
          columns: reportFilters.selectedColumns,
          // Strip the UI-only `locked` flag from default filters before sending.
          filters: (reportFilters.filters || []).map(({ locked, ...rest }) => rest),
          search: reportFilters.searchQuery || '',
          agentId: reportFilters.agentId || null,
          format: reportFilters.format || 'csv',
          cronExpression,
          timezone: scheduleForm.timezone,
          timeRangeType: reportFilters.timeRangeType || 'last_24_hours',
          recipients: emails,
          groupBy: groupByToPayload(reportFilters.groupBy).groupBy,
          username: createdBy,
        };
        await postData(API.SIEM_SCHEDULE_REPORT, payload);
      }

      toast.success('Report scheduled successfully');
      setIsPopupOpen(false);
      setIsSchedule(false);
    } catch (error) {
      toast.error(
        'Failed to schedule report: '
        + (error?.response?.data?.message || error.message || 'Unknown error'),
      );
    } finally {
      setIsScheduling(false);
    }
  };

  return (
    <div className="space-y-5">
      <Header
        heading="Generate Report"
        description="Select a report from the catalog. Only reports for products your organization has purchased are shown."
      />

      <ReportSummaryCards summary={REPORT_SUMMARY} />

      <div>
        <h2 className="text-[11px] font-semibold tracking-wider uppercase theme-text-secondary mb-3">
          Security & Operational
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {securityReports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              onSelect={handleSelectReport}
            />
          ))}
        </div>
      </div>

      {complianceReports.length > 0 && (
        <div>
          <h2 className="text-[11px] font-semibold tracking-wider uppercase theme-text-secondary mb-3">
            Compliance
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {complianceReports.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                onSelect={handleSelectReport}
              />
            ))}
          </div>
        </div>
      )}

      <Modal
        isOpen={isPopupOpen}
        onClose={() => { setIsPopupOpen(false); setIsSchedule(false); }}
        title="Configure Report"
        size="lg"
      >
        <ConfigureReportModal
          filters={{
            reportFilters,
            setReportFilters,
            agentIdInput,
            allColumns,
          }}
          schedule={{
            isSchedule,
            setIsSchedule,
            scheduleForm,
            updateScheduleField,
            FREQUENCY_OPTIONS,
            isScheduling,
          }}
          handlers={{
            handleStartDateChange,
            handleEndDateChange,
            handleRelativeTimeChange,
            handleTimeModeChange,
            handleAgentIdChange,
            handleColumnToggle,
            handleSelectAllColumns,
            handleFiltersChange,
            handleRecipientChange,
            addRecipient,
            removeRecipient,
            handleSubmitReport,
            handleScheduleSubmit,
            setIsPopupOpen,
          }}
          generatingStates={generatingStates}
          selectedSection={selectedSection}
        />
      </Modal>
    </div>
  );
}
