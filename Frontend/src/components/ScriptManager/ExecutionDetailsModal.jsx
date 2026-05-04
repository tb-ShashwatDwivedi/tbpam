import { X, CheckCircle, XCircle, Terminal, Clock, Monitor } from 'lucide-react';

const ExecutionDetailsModal = ({ execution, onClose }) => {
  if (!execution) return null;

  const isSuccess = execution.status === 'success';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="relative w-full max-w-2xl max-h-[85vh] flex flex-col bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-800 dark:text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-blue-500" />
              Execution Details
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {execution.script_name} · by {execution.initiated_by}
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Meta info strip */}
        <div className="flex flex-wrap gap-4 px-6 py-3 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <Monitor className="w-3.5 h-3.5" />
            <span className="font-mono">{execution.host || "-"}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <Clock className="w-3.5 h-3.5" />
            <span>{execution.executed_at ? new Date(execution.executed_at).toLocaleString() : "-"}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <span>Duration:</span>
            <span className="font-mono">{execution.duration != null ? `${execution.duration}s` : "-"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
              isSuccess
                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
            }`}>
              {isSuccess
                ? <CheckCircle className="w-3 h-3" />
                : <XCircle className="w-3 h-3" />}
              {execution.status || "-"}
            </span>
          </div>
        </div>

        {/* Output */}
        <div className="overflow-y-auto flex-1 px-6 py-5">
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className={`flex items-center justify-between px-4 py-2.5 ${
              isSuccess ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'
            }`}>
              <div className="flex items-center gap-2">
                {isSuccess
                  ? <CheckCircle className="w-4 h-4 text-green-500" />
                  : <XCircle className="w-4 h-4 text-red-500" />}
                <span className="text-sm font-medium text-gray-800 dark:text-gray-100">
                  {execution.host || "Output"}
                </span>
              </div>
              <span className={`text-xs font-semibold ${
                isSuccess ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
              }`}>
                {isSuccess ? 'EXIT 0' : 'EXIT 1'}
              </span>
            </div>
            <div className="px-4 py-3 bg-gray-900 dark:bg-gray-950">
              <pre className="text-xs text-green-400 font-mono whitespace-pre-wrap break-all">
                {execution.output || "(no output)"}
              </pre>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
          <button onClick={onClose} className="px-4 py-2 rounded-md text-sm text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExecutionDetailsModal;