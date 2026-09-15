import { useState, useEffect, useMemo } from 'react';
import {
  Plus, Play, Terminal,
  History,
  FileCode, AlertTriangle,
  Cross,
  CircleX,
} from 'lucide-react';
import { DUMMY_SCRIPTS } from './data';
import CreateScriptModal from './CreateScriptModal';
import ExecutionDetailsModal from './ExecutionDetailsModal';
import { ScriptManagerHeaderCells } from './ScriptMangerHeaderCells';
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { deleteApiData, getApiData, postApiData } from '../../utils/api_new';
import toast from 'react-hot-toast';
import { ScriptHistoryHeaderCells } from './ScriptHistoryHeaderCells';

const TABS = ['Scripts', 'Execution History'];

const DAY_OPTIONS = [
  { value: '1d', label: 'Last 1 day' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

const ConfirmDeleteModal = ({ script, onConfirm, onCancel }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-2xl p-6 max-w-sm w-full mx-4">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-red-500" />
        </div>
        <div>
          <p className="font-semibold text-gray-800 dark:text-white text-sm">Delete Script</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">This action cannot be undone.</p>
        </div>
      </div>
      <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">
        Are you sure you want to delete <span className="font-semibold text-gray-800 dark:text-white">"{script?.script_name}"</span>?
      </p>
      <div className="flex gap-3 justify-end">
        <button onClick={onCancel} className="px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">
          Cancel
        </button>
        <button onClick={onConfirm} className="px-4 py-2 text-sm rounded-md bg-red-600 text-white font-medium hover:bg-red-700">
          Delete
        </button>
      </div>
    </div>
  </div>
);

const ScriptManager = () => {
  const [activeTab, setActiveTab] = useState('Scripts');
  const [scripts, setScripts] = useState(DUMMY_SCRIPTS);
  const [search, setSearch] = useState('');
  const [createModal, setCreateModal] = useState(false);
  const [editScript, setEditScript] = useState(null);
  const [deleteScript, setDeleteScript] = useState(null);
  const [execDetail, setExecDetail] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [timeRange, setTimeRange] = useState('1d');
  const [scriptDash, setScriptDash] = useState({});
  const [deleting, setDeleting] = useState(false);

  const tableExtraParams = useMemo(() => ({ interval: timeRange }), [timeRange]);

  const scriptDashboard = async () => {
    const res = await getApiData(PAM_BACKEND_API.SCRIPT_DASH, { interval: timeRange });
    setScriptDash(res.data);
  };

  useEffect(() => {
    scriptDashboard();
  }, [refreshKey, timeRange]);

  // ✅ FIXED RUN HANDLER
  const handleRunClick = async (script) => {
    const asset_ids = script?.assets?.map(a => a.asset_id) || [];
  
    if (!asset_ids.length) {
      toast.error("No assets selected to run the script");
      return;
    }
  
    const toastId = toast.loading("Running script...");
  
    try {
      const res = await postApiData(
        PAM_BACKEND_API.RUN_SCRIPT(script.id),
        { asset_ids }
      );
  
      if (res?.status === 200) {
        toast.success(res.message || "Script ran", { id: toastId });
        setRefreshKey(k => k + 1);
      } else {
        toast.error(res?.message || "Failed to run script", { id: toastId });
      }
  
    } catch (error) {
      console.error(error);
      toast.error(
        error?.response?.data?.message ||
        error?.message ||
        "Internal server error",
        { id: toastId }
      );
  
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
  
    setDeleting(true);
    try {
      const res = await deleteApiData(
        PAM_BACKEND_API.DELETE_SCRIPT(deleteScript.id)
      );
  
      if (res.status === 200) {
        toast.success(res.message || "Script deleted");
        setDeleteScript(null);
        setRefreshKey(k => k + 1);
      } else {
        toast.error(res.message || "Failed to delete script");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.message || "Internal server error");
    } finally {
      setDeleting(false);
    }
  };

  const statsCards = [
    { label: 'Total Scripts', value: scriptDash.total_scripts, icon: FileCode, color: 'blue' },
    { label: 'Total Executions', value: scriptDash.total_runs, icon: Play, color: 'green' },
    { label: 'Total Failed', value: scriptDash.failed_runs, icon: CircleX, color: 'emerald' },
    { label: 'Total Success', value: scriptDash.success_runs, icon: Terminal, color: 'orange' },
  ];

  const colorMap = {
    blue: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400',
    green: 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400',
    emerald: 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400',
    purple: 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400',
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-6">
      <div className=" space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              {/* <Terminal className="w-6 h-6 text-blue-500" /> */}
              Script Manager
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Manage and execute scripts across multiple devices with access control.
            </p>
          </div>
          <button
            onClick={() => setCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Script
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statsCards.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-center gap-4">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${colorMap[color]}`}>
                <Icon color={label === 'Total Failed' ? 'red' : color} />
              </div>
              <div>
                <p className="text-xl font-bold text-gray-800 dark:text-white">{value}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="flex border-b border-gray-200 dark:border-gray-700">
            {TABS.map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-5 py-3.5 text-sm font-medium border-b-2 transition-colors ${activeTab === tab
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
              >
                {tab === 'Scripts' ? <FileCode className="w-4 h-4" /> : <History className="w-4 h-4" />}
                {tab}
                {/* {tab === 'Scripts' && (
                  <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                    {scripts.length}
                  </span>
                )} */}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Date range</span>
            <select
              value={timeRange}
              onChange={(e) => {
                setTimeRange(e.target.value);
                setRefreshKey((k) => k + 1);
              }}
              className="block w-36 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
              aria-label="Date range"
            >
              {DAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Scripts Tab */}
          {activeTab === 'Scripts' && (
            <>
              <div className="w-96 my-4 ml-2">
                <DebouncedSearchBox setSearchQuery={setSearch} placeholder="Search scripts..." />
              </div>
              <Table
                apiEndpoint={PAM_BACKEND_API.GET_SCRIPT}
                showColumnSelector={false}
                max={8}
                columns={ScriptManagerHeaderCells(setEditScript, setDeleteScript, handleRunClick)}
                pagination={true}
                refreshTrigger={refreshKey}
                searchQuery={search}
                extraParams={tableExtraParams}
              />
            </>
          )}

          {/* Execution History Tab (RESTORED) */}
          {activeTab === 'Execution History' && (
            <>
              <div className="w-96 my-4 ml-2">
                <DebouncedSearchBox setSearchQuery={setSearch} placeholder="Search scripts..." />
              </div>
              <Table
                apiEndpoint={PAM_BACKEND_API.SCRIPT_HISTORY}
                showColumnSelector={false}
                max={10}
                columns={ScriptHistoryHeaderCells(setExecDetail)}
                pagination={true}
                refreshTrigger={refreshKey}
                searchQuery={search}
                extraParams={tableExtraParams}
              />
            </>
          )}
        </div>
      </div>

      {(createModal || editScript) && (
        <CreateScriptModal
          script={editScript}
          onClose={() => { setCreateModal(false); setEditScript(null); }}
          onSuccess={() => setRefreshKey(k => k + 1)}
        />
      )}

      {execDetail && (
        <ExecutionDetailsModal execution={execDetail} onClose={() => setExecDetail(null)} />
      )}

      {deleteScript && (
        <ConfirmDeleteModal script={deleteScript} onConfirm={handleDelete} onCancel={() => setDeleteScript(null)} />
      )}
    </div>
  );
};

export default ScriptManager;