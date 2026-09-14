import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSharedUser } from '@tb/cybersio-platform-shared';
import {
  CalendarClock,
  Clock,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Play,
  Search,
  Shield,
} from 'lucide-react';
import { getData } from '../../../components/api/fetchApi';
import { API } from '../../../components/api/main';
import SearchByTime from './SearchByTime';
import ColumnSelector from './ColumnSelector';
import FilterParameters from './FilterParameters';
import GroupByParameters from './GroupByParameters';
import { MAX_SCHEDULE_RECIPIENT_EMAILS, ADMIN_ROLES, SOAR_REPORT_RELATIVE_OPTIONS } from '../helper/reportsConfig';
import { TOTAL_MAPPING_FIELDS } from '../helper/allAvailableColumns';
import { createDefaultGroupBy, sanitizeGroupByForColumns, GROUP_BY_ALLOWED_COLUMNS } from '../helper/groupBy';

const AGENT_PAGE_LIMIT = 20;
const PDF_COLUMN_LIMIT = 9;

const mapAgentOptions = (data) => {
  const raw = Array.isArray(data)
    ? data
    : Array.isArray(data?.agents)
      ? data.agents
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.data)
          ? data.data
          : [];
  return raw
    .map((a) => ({
      value: String(a?.id ?? ''),
      label: a?.id != null ? String(a.id) : '',
    }))
    .filter((o) => o.value !== '');
};

function SectionCard({ number, title, badge, children }) {
  const isRequired = badge === 'Required';
  return (
    <section className="rounded-xl border theme-border-primary theme-bg-secondary p-4 space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-cyan-500/20 text-cyan-400 text-xs font-bold">
          {number}
        </span>
        <h3 className="text-[11px] font-semibold tracking-wider uppercase text-cyan-600 dark:text-cyan-300/90">
          {title}
        </h3>
        {badge && (
          <span className={`text-[11px] font-medium ${isRequired ? 'text-red-400' : 'theme-text-secondary'}`}>
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function ConfigureReportModal({
  filters = {
    reportFilters: {},
    agentIdInput: '',
    allColumns: [],
    setReportFilters: () => { },
  },
  schedule = {},
  handlers = {},
  generatingStates = {},
  selectedSection,
  isEdit = false,
}) {
  const {
    reportFilters = {},
    setReportFilters = () => { },
    agentIdInput = '',
    allColumns = [],
  } = filters || {};

  const {
    isSchedule = false,
    setIsSchedule = () => { },
    scheduleForm = {
      frequency: 'daily',
      executionTime: '09:00',
      customCron: '',
      recipients: [],
    },
    updateScheduleField = () => { },
    FREQUENCY_OPTIONS = [],
    isScheduling = false,
  } = schedule || {};

  const { user_info, userProfile } = useSharedUser();
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace('cyb.', ''),
  );
  const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
  const hasPermissions = userRoles?.some((role) => ADMIN_ROLES.includes(role));

  const {
    handleStartDateChange = () => { },
    handleEndDateChange = () => { },
    handleRelativeTimeChange = () => { },
    handleTimeModeChange = () => { },
    handleAgentIdChange = () => { },
    handleColumnToggle = () => { },
    handleSelectAllColumns = () => { },
    handleFiltersChange = () => { },
    removeRecipient = () => { },
    handleSubmitReport = () => { },
    handleScheduleSubmit = () => { },
    setIsPopupOpen = () => { },
  } = handlers || {};

  const fieldsAvailable = allColumns.length || TOTAL_MAPPING_FIELDS;
  const isInventory = selectedSection?.type === 'inventory';
  const isSoar = selectedSection?.type === 'soar';
  const inventoryColumns = selectedSection?.exportColumns || [];
  const inventoryFieldsCount = inventoryColumns.length;
  const soarColumns = selectedSection?.exportColumns || [];
  const soarFieldsCount = soarColumns.length;
  const groupByColumnPool = useMemo(() => {
    if (isInventory) return inventoryColumns;
    return [...GROUP_BY_ALLOWED_COLUMNS];
  }, [isInventory, inventoryColumns]);

  const handleGroupByChange = useCallback((next) => {
    setReportFilters((prev) => ({
      ...prev,
      groupBy: sanitizeGroupByForColumns(next, groupByColumnPool),
    }));
  }, [groupByColumnPool, setReportFilters]);

  const [recipientDraft, setRecipientDraft] = useState('');

  const [agentOptions, setAgentOptions] = useState([]);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [agentsLoadingMore, setAgentsLoadingMore] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [debouncedAgentSearch, setDebouncedAgentSearch] = useState('');
  const [agentPage, setAgentPage] = useState(0);
  const [agentHasMore, setAgentHasMore] = useState(true);
  const [agentDropdownOpen, setAgentDropdownOpen] = useState(false);
  const agentFetchIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedAgentSearch(agentSearch), 300);
    return () => clearTimeout(timer);
  }, [agentSearch]);

  useEffect(() => {
    if (agentIdInput == null || agentIdInput === '') return;
    if (agentDropdownOpen) return;
    setAgentSearch(String(agentIdInput));
  }, [agentIdInput, agentDropdownOpen]);

  const fetchAgents = useCallback(async (page, search, { append }) => {
    const fetchId = ++agentFetchIdRef.current;
    try {
      if (append) setAgentsLoadingMore(true);
      else setAgentsLoading(true);

      const params = { page, limit: AGENT_PAGE_LIMIT };
      if (search) params.search = search;

      const data = await getData(API.SIEM_AGENT_LIST, params);
      if (fetchId !== agentFetchIdRef.current) return;

      const mapped = mapAgentOptions(data);
      setAgentHasMore(mapped.length >= AGENT_PAGE_LIMIT);
      setAgentOptions((prev) => {
        if (!append) return mapped;
        const seen = new Set(prev.map((o) => o.value));
        return [...prev, ...mapped.filter((o) => !seen.has(o.value))];
      });
      setAgentPage(page);
    } catch {
      if (fetchId !== agentFetchIdRef.current) return;
      if (!append) setAgentOptions([]);
      setAgentHasMore(false);
    } finally {
      if (fetchId === agentFetchIdRef.current) {
        setAgentsLoading(false);
        setAgentsLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isInventory || isSoar) return undefined;
    setAgentHasMore(true);
    fetchAgents(0, debouncedAgentSearch, { append: false });
  }, [debouncedAgentSearch, fetchAgents, isInventory, isSoar]);

  const handleAgentListScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 40) return;
    if (!agentHasMore || agentsLoading || agentsLoadingMore) return;
    fetchAgents(agentPage + 1, debouncedAgentSearch, { append: true });
  };

  const handleAgentInputChange = (e) => {
    const val = e.target.value;
    setAgentSearch(val);
    setAgentDropdownOpen(true);
    if (val === '') handleAgentIdChange('');
  };

  const handleAgentSelect = (option) => {
    handleAgentIdChange(option.value);
    setAgentSearch(option.label);
    setAgentDropdownOpen(false);
  };

  const agentSelectOptions = useMemo(() => {
    const list = [...agentOptions];
    const v = agentIdInput != null && agentIdInput !== '' ? String(agentIdInput) : '';
    if (v && !list.some((o) => o.value === v)) list.push({ value: v, label: v });
    return list;
  }, [agentOptions, agentIdInput]);

  const format = reportFilters.format || 'csv';
  const isGenerating = selectedSection && generatingStates?.[selectedSection.id];

  const filledRecipients = (scheduleForm.recipients || []).map((e) => e.trim()).filter(Boolean);

  const handleAddRecipient = () => {
    const email = recipientDraft.trim();
    if (!email) return;
    if (filledRecipients.length >= MAX_SCHEDULE_RECIPIENT_EMAILS) return;
    updateScheduleField('recipients', [...filledRecipients, email]);
    setRecipientDraft('');
  };

  return (
    <div className="space-y-4">
      {/* Report meta header inside modal body */}
      <div className="pb-1 -mt-1">
        <p className="text-[11px] theme-text-secondary mb-1">
          Reports / {selectedSection?.name || 'Report'}
        </p>
        <p className="text-sm theme-text-secondary">
          {isInventory
            ? (selectedSection?.description
              || `${selectedSection?.name || 'Inventory'} Excel export from tbSIEM.`)
            : isSoar
              ? (selectedSection?.description
                || `${selectedSection?.name || 'SOAR'} report export from tbSOAR.`)
              : (
                <>
                  Comprehensive {selectedSection?.name?.toLowerCase() || 'security'} log with up to{' '}
                  <span className="text-cyan-400 font-medium">{fieldsAvailable}</span> fields from tbSIEM event indices.
                </>
              )}
        </p>
      </div>

      {/* 1. Report Name */}
      <SectionCard number={1} title="Report Name">
        <label className="block text-xs theme-text-secondary mb-1.5">Report Name</label>
        <div className="relative">
          <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-400 pointer-events-none" />
          <input
            type="text"
            readOnly
            value={`${selectedSection?.name || 'Report'} Report`}
            className="w-full pl-10 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none"
          />
        </div>
        <div className="mt-2 rounded-lg border theme-border-primary theme-bg-primary px-3 py-2 text-xs theme-text-secondary">
          {isInventory ? (
            <>
              <span className="text-cyan-400 font-semibold">{inventoryFieldsCount}</span> export columns
              <span className="mx-2 opacity-40">|</span>
              Format: <span className="text-cyan-400 font-semibold">Excel only</span>
            </>
          ) : isSoar ? (
            <>
              <span className="text-cyan-400 font-semibold">{soarFieldsCount}</span> export columns
              <span className="mx-2 opacity-40">|</span>
              Source: <span className="text-cyan-400 font-semibold">tbSOAR</span>
            </>
          ) : (
            <>
              <span className="text-cyan-400 font-semibold">{fieldsAvailable}</span> fields available
              <span className="mx-2 opacity-40">|</span>
              PDF limit: <span className="text-cyan-400 font-semibold">{PDF_COLUMN_LIMIT}</span> cols
            </>
          )}
        </div>
        {(isInventory || isSoar) && (isInventory ? inventoryColumns : soarColumns).length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {(isInventory ? inventoryColumns : soarColumns).map((col) => (
              <span
                key={col}
                className="px-2 py-0.5 rounded-md border theme-border-primary theme-bg-primary text-[11px] theme-text-secondary"
              >
                {col}
              </span>
            ))}
          </div>
        )}
      </SectionCard>

      {isInventory ? (
        <>
          {/* 2. Search (inventory APIs only support free-text search) */}
          <SectionCard number={2} title="Search Filter" badge="Optional">
            <label className="block text-xs theme-text-secondary mb-1.5">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-400 pointer-events-none" />
              <input
                type="text"
                value={reportFilters.searchQuery || ''}
                onChange={(e) =>
                  setReportFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                }
                placeholder={selectedSection?.searchPlaceholder || 'Optional search...'}
                className="w-full pl-10 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
              />
            </div>
            <p className="text-[11px] theme-text-secondary mt-1.5">
              Same free-text search SIEM uses on the inventory export. Leave empty to export all.
            </p>
          </SectionCard>

          <SectionCard number={3} title="Group By Parameters" badge="Optional">
            <GroupByParameters
              groupBy={reportFilters.groupBy || createDefaultGroupBy()}
              columnOptions={groupByColumnPool}
              onChange={handleGroupByChange}
            />
          </SectionCard>

          {/* 4. Export Format — Excel only (SIEM inventory endpoints) */}
          <SectionCard number={4} title="Export Format" badge="Required">
            <div className="grid grid-cols-1 gap-3">
              <div className="rounded-xl border border-cyan-400 bg-cyan-500/10 shadow-[0_0_0_1px_rgba(34,211,238,0.35)] p-4">
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="w-5 h-5 mt-0.5 text-cyan-400" />
                  <div>
                    <p className="text-sm font-semibold theme-text-primary">Excel</p>
                    <p className="text-xs theme-text-secondary mt-0.5">
                      Fixed columns from tbSIEM inventory export (.xlsx)
                    </p>
                  </div>
                </div>
              </div>
            </div>
            {/* <p className="text-[11px] text-amber-500/90 mt-2">
              PDF, scheduling, time range, and column picker are not supported by this SIEM export API.
            </p> */}
          </SectionCard>
        </>
      ) : isSoar ? (
        <>
          {/* 2. Time Range — SOAR default report date windows */}
          <SectionCard number={2} title="Time Range" badge="Required">
            <label className="block text-xs theme-text-secondary mb-1.5">
              Time Range <span className="text-red-400">*</span>
            </label>
            <SearchByTime
              startDate={reportFilters.startDate}
              endDate={reportFilters.endDate}
              timeRangeType={reportFilters.timeRangeType}
              onStartDateChange={handleStartDateChange}
              onEndDateChange={handleEndDateChange}
              onRelativeTimeChange={handleRelativeTimeChange}
              onModeChange={handleTimeModeChange}
              relativeOptions={SOAR_REPORT_RELATIVE_OPTIONS}
            />
          </SectionCard>

          {/* 3. Export Format — Excel or PDF (same as SOAR Reports) */}
          <SectionCard number={3} title="Export Format" badge="Required">
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: 'csv', label: 'Excel', desc: 'Spreadsheet (.xlsx)', icon: FileSpreadsheet },
                { value: 'pdf', label: 'PDF', desc: 'Printable document', icon: FileText },
              ].map((opt) => {
                const active = format === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setReportFilters((prev) => ({ ...prev, format: opt.value }))}
                    className={`text-left rounded-xl border p-4 transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_0_1px_rgba(34,211,238,0.35)]'
                        : 'theme-border-primary theme-bg-primary hover:theme-border-primary'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Icon className={`w-5 h-5 mt-0.5 ${active ? 'text-cyan-400' : 'theme-text-secondary'}`} />
                      <div>
                        <p className="text-sm font-semibold theme-text-primary">{opt.label}</p>
                        <p className="text-xs theme-text-secondary mt-0.5">{opt.desc}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </SectionCard>

          {/* 4. Schedule — tbSOAR report-schedules */}
          {hasPermissions && (
            <SectionCard number={4} title="Schedule">
              <div className="flex items-center justify-between gap-3 rounded-xl border theme-border-primary theme-bg-primary px-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-cyan-500/15 text-cyan-400 shrink-0">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium theme-text-primary">Schedule this report</p>
                    <p className="text-xs theme-text-secondary">Will run automatically and email recipients</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isSchedule}
                  onClick={() => setIsSchedule(!isSchedule)}
                  className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                    isSchedule ? 'bg-cyan-400' : 'theme-bg-tertiary'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      isSchedule ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>

              {isSchedule && (
                <div className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs theme-text-secondary mb-1.5">
                      Frequency <span className="text-red-400">*</span>
                    </label>
                    <div className="inline-flex rounded-lg border theme-border-primary p-0.5 theme-bg-primary">
                      {FREQUENCY_OPTIONS.filter((o) => o.value !== 'custom').map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateScheduleField('frequency', opt.value)}
                          className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                            scheduleForm.frequency === opt.value
                              ? 'bg-cyan-400 text-slate-950'
                              : 'theme-text-secondary hover:theme-text-primary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {scheduleForm.frequency !== 'custom' && (
                    <div>
                      <label className="block text-xs theme-text-secondary mb-1.5">
                        Execution Time <span className="text-red-400">*</span>
                      </label>
                      <div className="relative max-w-xs">
                        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-400 pointer-events-none" />
                        <input
                          type="time"
                          value={scheduleForm.executionTime}
                          onChange={(e) => updateScheduleField('executionTime', e.target.value)}
                          className="w-full pl-10 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
                        />
                      </div>
                      <p className="text-[11px] theme-text-secondary mt-1.5">
                        Interpreted in tenant timezone ({scheduleForm.timezone || 'UTC'})
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs theme-text-secondary mb-1.5">
                      Recipient Emails <span className="text-red-400">*</span>{' '}
                      <span className="theme-text-secondary">(at least one required)</span>
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-400 pointer-events-none" />
                        <input
                          type="email"
                          value={recipientDraft}
                          onChange={(e) => setRecipientDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddRecipient();
                            }
                          }}
                          placeholder="recipient@example.com"
                          className="w-full pl-10 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddRecipient}
                        disabled={filledRecipients.length >= MAX_SCHEDULE_RECIPIENT_EMAILS}
                        className="px-3 py-2 rounded-lg border theme-border-primary text-sm theme-text-primary hover:bg-cyan-500/10 disabled:opacity-40"
                      >
                        + Add
                      </button>
                    </div>

                    <div className="mt-2 rounded-lg border border-dashed theme-border-primary min-h-[52px] p-2.5">
                      {filledRecipients.length === 0 ? (
                        <p className="text-xs theme-text-secondary py-2 text-center">No recipients added yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {scheduleForm.recipients.map((email, index) => {
                            if (!email?.trim()) return null;
                            return (
                              <span
                                key={`${email}-${index}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 text-xs text-cyan-300"
                              >
                                {email}
                                <button type="button" onClick={() => removeRecipient(index)}>
                                  ×
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] theme-text-secondary mt-2">
                      External recipients are validated against tenant allow-list policy before delivery
                    </p>
                  </div>
                </div>
              )}
            </SectionCard>
          )}
        </>
      ) : (
        <>
          {/* 2. Time Range */}
          <SectionCard number={2} title="Time Range" badge="Required">
            <label className="block text-xs theme-text-secondary mb-1.5">
              Time Range <span className="text-red-400">*</span>
            </label>
            <SearchByTime
              startDate={reportFilters.startDate}
              endDate={reportFilters.endDate}
              timeRangeType={reportFilters.timeRangeType}
              onStartDateChange={handleStartDateChange}
              onEndDateChange={handleEndDateChange}
              onRelativeTimeChange={handleRelativeTimeChange}
              onModeChange={handleTimeModeChange}
            />
          </SectionCard>

          {/* 3. Scope Filter */}
          <SectionCard number={3} title="Scope Filter (Agent)" badge="Optional">
            <label className="block text-xs theme-text-secondary mb-1.5">Agent ID</label>
            <div className="relative">
              <input
                type="text"
                value={agentSearch}
                onChange={handleAgentInputChange}
                onFocus={() => setAgentDropdownOpen(true)}
                onBlur={() => setTimeout(() => setAgentDropdownOpen(false), 150)}
                placeholder="All agents (entitled scope)"
                className="w-full px-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
              />
              {agentDropdownOpen && (
                <div
                  className="absolute z-20 w-full mt-1 rounded-lg border theme-border-primary theme-bg-primary shadow-xl max-h-60 overflow-y-auto"
                  onScroll={handleAgentListScroll}
                >
                  {agentsLoading && agentSelectOptions.length === 0 ? (
                    <div className="px-3 py-3 flex justify-center">
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                    </div>
                  ) : agentSelectOptions.length === 0 ? (
                    <div className="px-3 py-2 text-sm theme-text-secondary">No agents found</div>
                  ) : (
                    agentSelectOptions.map((option) => (
                      <div
                        key={option.value}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleAgentSelect(option)}
                        className="w-full px-3 py-2 text-left hover:bg-cyan-500/10 theme-text-primary cursor-pointer text-sm"
                      >
                        {option.label}
                      </div>
                    ))
                  )}
                  {agentsLoadingMore && (
                    <div className="px-3 py-2 flex justify-center">
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </SectionCard>

          {/* 4. Filter Parameters */}
          <SectionCard number={4} title="Filter Parameters" badge="Optional">
            <FilterParameters
              filters={reportFilters.filters || []}
              onFiltersChange={handleFiltersChange}
            />
          </SectionCard>

          {/* 5. Column Selection */}
          <SectionCard number={5} title="Column Selection" badge="Required">
            <ColumnSelector
              headerCells={allColumns || []}
              selectedColumns={reportFilters.selectedColumns}
              onColumnToggle={handleColumnToggle}
              onSelectAll={handleSelectAllColumns}
            />
          </SectionCard>

          <SectionCard number={6} title="Group By Parameters" badge="Optional">
            <GroupByParameters
              groupBy={reportFilters.groupBy || createDefaultGroupBy()}
              columnOptions={groupByColumnPool}
              onChange={handleGroupByChange}
            />
          </SectionCard>

          {/* 7. Export Format */}
          <SectionCard number={7} title="Export Format" badge="Required">
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: 'csv', label: 'CSV', desc: 'Universal, no column limit', icon: FileSpreadsheet },
                { value: 'pdf', label: 'PDF', desc: `Max ${PDF_COLUMN_LIMIT} columns`, icon: FileText },
              ].map((opt) => {
                const active = format === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setReportFilters((prev) => ({ ...prev, format: opt.value }))}
                    className={`text-left rounded-xl border p-4 transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_0_1px_rgba(34,211,238,0.35)]'
                        : 'theme-border-primary theme-bg-primary hover:theme-border-primary'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Icon className={`w-5 h-5 mt-0.5 ${active ? 'text-cyan-400' : 'theme-text-secondary'}`} />
                      <div>
                        <p className="text-sm font-semibold theme-text-primary">{opt.label}</p>
                        <p className="text-xs theme-text-secondary mt-0.5">{opt.desc}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </SectionCard>

          {/* 8. Schedule */}
          {hasPermissions && (
            <SectionCard number={8} title="Schedule">
              <div className="flex items-center justify-between gap-3 rounded-xl border theme-border-primary theme-bg-primary px-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-cyan-500/15 text-cyan-400 shrink-0">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium theme-text-primary">Schedule this report</p>
                    <p className="text-xs theme-text-secondary">Will run automatically and email recipients</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isSchedule}
                  onClick={() => setIsSchedule(!isSchedule)}
                  className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                    isSchedule ? 'bg-cyan-400' : 'theme-bg-tertiary'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      isSchedule ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>

              {isSchedule && (
                <div className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs theme-text-secondary mb-1.5">
                      Frequency <span className="text-red-400">*</span>
                    </label>
                    <div className="inline-flex rounded-lg border theme-border-primary p-0.5 theme-bg-primary">
                      {FREQUENCY_OPTIONS.filter((o) => o.value !== 'custom').map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateScheduleField('frequency', opt.value)}
                          className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                            scheduleForm.frequency === opt.value
                              ? 'bg-cyan-400 text-slate-950'
                              : 'theme-text-secondary hover:theme-text-primary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {scheduleForm.frequency !== 'custom' && (
                    <div>
                      <label className="block text-xs theme-text-secondary mb-1.5">
                        Execution Time <span className="text-red-400">*</span>
                      </label>
                      <div className="relative max-w-xs">
                        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-400 pointer-events-none" />
                        <input
                          type="time"
                          value={scheduleForm.executionTime}
                          onChange={(e) => updateScheduleField('executionTime', e.target.value)}
                          className="w-full pl-10 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
                        />
                      </div>
                      <p className="text-[11px] theme-text-secondary mt-1.5">
                        Interpreted in tenant timezone ({scheduleForm.timezone || 'UTC'})
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs theme-text-secondary mb-1.5">
                      Recipient Emails <span className="text-red-400">*</span>{' '}
                      <span className="theme-text-secondary">(at least one required)</span>
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-400 pointer-events-none" />
                        <input
                          type="email"
                          value={recipientDraft}
                          onChange={(e) => setRecipientDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddRecipient();
                            }
                          }}
                          placeholder="recipient@example.com"
                          className="w-full pl-10 pr-3 py-2.5 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddRecipient}
                        disabled={filledRecipients.length >= MAX_SCHEDULE_RECIPIENT_EMAILS}
                        className="px-3 py-2 rounded-lg border theme-border-primary text-sm theme-text-primary hover:bg-cyan-500/10 disabled:opacity-40"
                      >
                        + Add
                      </button>
                    </div>

                    <div className="mt-2 rounded-lg border border-dashed theme-border-primary min-h-[52px] p-2.5">
                      {filledRecipients.length === 0 ? (
                        <p className="text-xs theme-text-secondary py-2 text-center">No recipients added yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {scheduleForm.recipients.map((email, index) => {
                            if (!email?.trim()) return null;
                            return (
                              <span
                                key={`${email}-${index}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 text-xs text-cyan-300"
                              >
                                {email}
                                <button type="button" onClick={() => removeRecipient(index)}>
                                  ×
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] theme-text-secondary mt-2">
                      External recipients are validated against tenant allow-list policy before delivery
                    </p>
                  </div>
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-4 mt-2 border-t theme-border-primary">
        <button
          type="button"
          onClick={() => setIsPopupOpen(false)}
          className="px-4 py-2 rounded-lg border theme-border-primary text-sm theme-text-secondary hover:theme-text-primary hover:theme-bg-tertiary"
        >
          Cancel
        </button>

        {!isInventory && (isSchedule || isEdit) ? (
          <button
            type="button"
            onClick={handleScheduleSubmit}
            disabled={isScheduling}
            className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 text-sm font-semibold hover:bg-cyan-300 disabled:opacity-50"
          >
            {isScheduling
              ? (isEdit ? 'Saving...' : 'Scheduling...')
              : (isEdit ? 'Save Schedule' : 'Schedule Report')}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmitReport}
            disabled={
              isGenerating
              || (!isInventory && (
                !reportFilters.startDate
                || !reportFilters.endDate
                || (!isSoar && (
                  !Array.isArray(reportFilters.selectedColumns)
                  || reportFilters.selectedColumns.length === 0
                ))
              ))
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 text-sm font-semibold hover:bg-cyan-300 disabled:opacity-50"
          >
            <Play size={16} />
            {isGenerating ? 'Generating...' : 'Generate Report'}
          </button>
        )}
      </div>
    </div>
  );
}

export default ConfigureReportModal;
