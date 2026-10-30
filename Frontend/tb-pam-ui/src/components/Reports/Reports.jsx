import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText, Calendar, Clock, Play, Plus, Search, RefreshCw, Mail,
  Filter, ChevronDown, AlertTriangle,
  Send, Loader2,
} from 'lucide-react';
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import GenerateModal from './GenerateModal';
import ScheduleReportModal from './ScheduleReportModal';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { getApiData, postApiData, putApiData, deleteApiData } from '../../utils/api_new';
import { ScheduleReportHeaderCells } from './ScheduleReportHeaderCells';
import toast from 'react-hot-toast';
import { ReportHistoryHeaderCells } from './ReportHistoryHeaderCells';

const TABS = ['Report Types', 'Scheduled Reports', 'Report History'];

const downloadBase64File = ({ filename, contentType, content } = {}) => {
  if (!content) return false;
  const binary = atob(content);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: contentType || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'report';
  link.click();
  URL.revokeObjectURL(url);
  return true;
};

const DAY_OPTIONS = [
  { value: '1d', label: 'Last 1 day' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

const REPORT_TYPES = [
  {
    id: 'audit', title: 'Audit Report',
    description: 'Login, session, and operational audit trail across all assets.',
    icon: FileText, color: 'blue',
  },

  {
    id: 'session', title: 'Session Activity',
    description: 'Active and historical connection sessions with duration and user info.',
    icon: Clock, color: 'purple',
  },
  {
    id: 'password', title: 'Password Rotation',
    description: 'Password reset and parallel rotation history across all managed assets.',
    icon: RefreshCw, color: 'orange',
  },

];


const colorMap = {
  blue: { card: 'bg-blue-50 dark:bg-blue-900/20', icon: 'text-blue-600 dark:text-blue-400', badge: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' },
  green: { card: 'bg-green-50 dark:bg-green-900/20', icon: 'text-green-600 dark:text-green-400', badge: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' },
  purple: { card: 'bg-purple-50 dark:bg-purple-900/20', icon: 'text-purple-600 dark:text-purple-400', badge: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300' },
  orange: { card: 'bg-orange-50 dark:bg-orange-900/20', icon: 'text-orange-600 dark:text-orange-400', badge: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300' },
  indigo: { card: 'bg-indigo-50 dark:bg-indigo-900/20', icon: 'text-indigo-600 dark:text-indigo-400', badge: 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300' },
  pink: { card: 'bg-pink-50 dark:bg-pink-900/20', icon: 'text-pink-600 dark:text-pink-400', badge: 'bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300' },
};

const StatusPill = ({ status }) => {
  const map = {
    completed: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    failed: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
    running: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
    active: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    paused: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${map[status] || 'bg-gray-100 text-gray-500'}`}>
      {status}
    </span>
  );
};



const ConfirmDeleteModal = ({ item, onConfirm, onCancel }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-2xl p-6 max-w-sm w-full mx-4">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-red-500" />
        </div>
        <div>
          <p className="font-semibold text-gray-800 dark:text-white text-sm">Remove Scheduled Report</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">This action cannot be undone.</p>
        </div>
      </div>
      <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">
        Are you sure you want to remove <span className="font-semibold text-gray-800 dark:text-white">"{item?.name}"</span>?
      </p>
      <div className="flex gap-3 justify-end">
        <button onClick={onCancel} className="px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">
          Cancel
        </button>
        <button onClick={onConfirm} className="px-4 py-2 text-sm rounded-md bg-red-600 text-white font-medium hover:bg-red-700">
          Remove
        </button>
      </div>
    </div>
  </div>
);

const Reports = () => {
  const [activeTab, setActiveTab] = useState('Report Types');
  const [generateFor, setGenerateFor] = useState(null);
  const [scheduleFor, setScheduleFor] = useState(null);
  const [editSchedule, setEditSchedule] = useState(null);
  const [deleteSchedule, setDeleteSchedule] = useState(null);


  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState('All');
  const [reportId, setReportId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("")
  const [reload, setReload] = useState(false)
  const [timeRange, setTimeRange] = useState('7d');

  const tableExtraParams = useMemo(() => ({ interval: timeRange }), [timeRange]);

  const [stats, setStats] = useState({ activeScheduled: 0, reportsThisMonth: 0, emailDistributions: 0, failedReports: 0 });

  const statsColorMap = {
    blue: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400',
    green: 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400',
    purple: 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400',
    red: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400',
  };

  const fetchStats = useCallback(async () => {
    try {
      const res = await getApiData(PAM_BACKEND_API.REPORTS_STATS);
      if (res?.success) setStats(res.data);
    } catch (err) {
      console.error('Failed to fetch report stats:', err);
    }
  }, []);


  useEffect(() => {
    fetchStats();
  }, []);


  const statsCards = [
    { label: 'Scheduled Reports', value: stats.activeScheduled, icon: Calendar, color: 'blue' },
    { label: 'Reports This Month', value: stats.reportsThisMonth, icon: FileText, color: 'green' },
    { label: 'Email Distributions', value: stats.emailDistributions, icon: Mail, color: 'purple' },
    { label: 'Failed Reports', value: stats.failedReports, icon: AlertTriangle, color: 'red' },
  ];

  const handleGenerate = async (payload) => {
    const { emailOnly, ...requestPayload } = payload;
    const username = localStorage.getItem('username') || 'system';
    const res = await postApiData(PAM_BACKEND_API.REPORTS_GENERATE, { ...requestPayload, generated_by: username });
    if (!res?.success) {
      throw new Error(res?.message || 'Failed to generate report');
    }
    if (emailOnly) {
      const count = requestPayload.emailDistribution?.length || 0;
      toast.success(`Report emailed to ${count} recipient${count === 1 ? '' : 's'}`);
    } else {
      const downloaded = downloadBase64File(res.file);
      if (!downloaded) {
        throw new Error('Report generated but the file could not be downloaded');
      }
      const count = requestPayload.emailDistribution?.length || 0;
      toast.success(
        count > 0
          ? `${payload.format} downloaded and emailed to ${count} recipient${count === 1 ? '' : 's'}`
          : `${payload.format} downloaded`
      );
    }
    fetchStats();
    setReload((prev) => !prev);
  };

  const handleSaveSchedule = async (data) => {
    try {
      const payload = {
        name: data.name,
        type: data.type,
        format: data.format,
        frequency: data.frequency,
        run_time: data.runTime,
        day_of_week: data.dayOfWeek,
        day_of_month: data.dayOfMonth,
        recipients: data.recipients,
      };
      if (editSchedule) {
        const res = await putApiData(PAM_BACKEND_API.REPORTS_SCHEDULE(editSchedule.id), payload);
        toast.success("Report schedule updated successfully!")
        setReload((prev) => !prev);
        setEditSchedule(null);
      } else {
        const res = await postApiData(PAM_BACKEND_API.REPORTS_SCHEDULES, payload);
        setReload((prev) => !prev);
        toast.success("Report Scheduled Successfully!")
        setScheduleFor(null);
      }
      fetchStats();
    } catch (err) {
      console.error('Failed to save schedule:', err);
    }
  };

  const handleDeleteSchedule = async () => {
    try {
      const res = await deleteApiData(PAM_BACKEND_API.REPORTS_SCHEDULE(deleteSchedule.id));
      console.log(res)
      toast.success(res.message)
      setReload((prev) => !prev);
      setDeleteSchedule(null);
      fetchStats();
    } catch (err) {
      toast.error(err);
      console.error('Failed to delete schedule:', err);
    }
  };


  const handleHistoryDownload = async (row, format) => {
    try {
      await handleGenerate({
        type: row?.type,
        format,
        dateRange: row?.date_range,
        table: row?.data_source,
        emailDistribution: [],
      });
    } catch (err) {
      toast.error(err?.message || 'Failed to download report');
    }
  };

  const openEditModal = (id) => {
    setEditSchedule(id);
  };

  const onDeleteClick = (id) => {
    setDeleteSchedule(id);
  };
  const filteredHistory = history;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-6">
      <div className=" space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FileText className="w-6 h-6 text-blue-500" />
              Reports
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Run reports on-demand, by frequency, or on schedule — with automatic email distribution.
            </p>
          </div>
          <button
            onClick={() => setScheduleFor({ id: 'audit', title: 'Audit Report' })}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Scheduled Report
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statsCards.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-center gap-4">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${statsColorMap[color]}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xl font-bold text-gray-800 dark:text-white">{value}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Compliance Banner */}
        {/* <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl px-5 py-3.5 flex items-start gap-3">
        <CheckCircle className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">Compliance — Section O, Clause 2</p> */}
        {/* <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">
              All reports can be executed on-demand, by frequency (daily / weekly / monthly), or on a fixed schedule with automatic email distribution to designated recipients.
            </p> */}
        {/* </div> */}
        {/* </div> */}

        {/* Tabs */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="flex border-b border-gray-200 dark:border-gray-700">
            {TABS.map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-5 py-3.5 text-sm font-medium border-b-2 transition-colors ${activeTab === tab
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                  }`}
              >
                {tab === 'Report Types' && <FileText className="w-4 h-4" />}
                {tab === 'Scheduled Reports' && <Calendar className="w-4 h-4" />}
                {tab === 'Report History' && <Clock className="w-4 h-4" />}
                {tab}
                {tab === 'Scheduled Reports'}
              </button>
            ))}
          </div>

          {/* Report Types Tab */}
          {activeTab === 'Report Types' && (
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {REPORT_TYPES.map(rt => {
                const Icon = rt.icon;
                const c = colorMap[rt.color];
                return (
                  <div key={rt.id} className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 flex flex-col gap-3 hover:shadow-md transition-shadow bg-white dark:bg-gray-900">
                    <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${c.card}`}>
                      <Icon className={`w-5 h-5 ${c.icon}`} />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-800 dark:text-white text-sm">{rt.title}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{rt.description}</p>
                    </div>
                    <div className="flex gap-2 mt-auto pt-2 border-t border-gray-100 dark:border-gray-800">
                      <button
                        onClick={() => setGenerateFor(rt)}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Run Now
                      </button>
                      <button
                        onClick={() => setScheduleFor(rt)}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-medium transition-colors"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        Schedule
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Scheduled Reports Tab */}
          {activeTab === 'Scheduled Reports' && (
            <div className="">
              <div className="flex flex-col sm:flex-row gap-3 p-4 border-b border-gray-200 dark:border-gray-700">
                <div className="relative flex-1">
                  <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search scheduled reports..." />
                </div>
                <select
                  value={timeRange}
                  onChange={(e) => {
                    setTimeRange(e.target.value);
                    setReload((prev) => !prev);
                  }}
                  className="block w-36 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
                  aria-label="Date range"
                >
                  {DAY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <>
                <Table
                  apiEndpoint={PAM_BACKEND_API.REPORTS_SCHEDULES}
                  showColumnSelector={false}
                  max={10}
                  columns={ScheduleReportHeaderCells(setReportId, openEditModal, onDeleteClick)}
                  pagination={true}
                  emptyMessage={"No Scheduled Reports Found"}
                  searchQuery={searchQuery}
                  refreshTrigger={reload}
                  extraParams={tableExtraParams}
                />
              </>
            </div>
          )}

          {/* Report History Tab */}
          {activeTab === 'Report History' && (
            <div>
              <div className="flex flex-col sm:flex-row gap-3 p-4 border-b border-gray-200 dark:border-gray-700">
                <div className="relative flex-1">
                  <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search report history..." />
                </div>
                <select
                  value={timeRange}
                  onChange={(e) => {
                    setTimeRange(e.target.value);
                    setReload((prev) => !prev);
                  }}
                  className="block w-36 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
                  aria-label="Date range"
                >
                  {DAY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <>
                <Table
                  apiEndpoint={PAM_BACKEND_API.REPORTS_HISTORY}
                  showColumnSelector={false}
                  max={10}
                  columns={ReportHistoryHeaderCells(handleHistoryDownload)}
                  pagination={true}
                  emptyMessage={"No report history found"}
                  searchQuery={searchQuery}
                  refreshTrigger={reload}
                  extraParams={tableExtraParams}
                />
              </>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {generateFor && (
        <GenerateModal
          reportType={generateFor}
          isOpen={!!generateFor}
          onClose={() => setGenerateFor(null)}
          onGenerate={handleGenerate}
        />
      )}
      {(scheduleFor || editSchedule) && (
        <ScheduleReportModal
          reportType={scheduleFor}
          schedule={editSchedule}
          onClose={() => { setScheduleFor(null); setEditSchedule(null); }}
          onSave={handleSaveSchedule}
        />
      )}
      {deleteSchedule && (
        <ConfirmDeleteModal
          item={deleteSchedule}
          onConfirm={handleDeleteSchedule}
          onCancel={() => setDeleteSchedule(null)}
        />
      )}
    </div>
  );
};

export default Reports;
