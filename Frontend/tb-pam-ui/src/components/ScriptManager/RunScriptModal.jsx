import { useState, useEffect } from 'react';
import { X, Play, CheckCircle, XCircle, Loader, Monitor, Search } from 'lucide-react';
import { DUMMY_DEVICES } from './data';
import StatusBadge from './StatusBadge';

const RunScriptModal = ({ script, onClose }) => {
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [phase, setPhase] = useState('select'); // 'select' | 'running' | 'done'
  const [progress, setProgress] = useState({});
  const [groupFilter, setGroupFilter] = useState('All');

  const groups = ['All', ...new Set(DUMMY_DEVICES.map(d => d.group))];

  const filtered = DUMMY_DEVICES.filter(d => {
    const matchGroup = groupFilter === 'All' || d.group === groupFilter;
    const matchSearch = d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.ip.includes(search);
    return matchGroup && matchSearch;
  });

  const toggleDevice = (id) =>
    setSelectedIds(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);

  const toggleAll = () => {
    const onlineFiltered = filtered.filter(d => d.status === 'online').map(d => d.id);
    const allSelected = onlineFiltered.every(id => selectedIds.includes(id));
    setSelectedIds(p =>
      allSelected
        ? p.filter(id => !onlineFiltered.includes(id))
        : [...new Set([...p, ...onlineFiltered])]
    );
  };

  const handleRun = () => {
    if (!selectedIds.length) return;
    const initial = {};
    selectedIds.forEach(id => { initial[id] = 'running'; });
    setProgress(initial);
    setPhase('running');

    selectedIds.forEach((id, i) => {
      const delay = 800 + i * 400 + Math.random() * 500;
      setTimeout(() => {
        const outcome = Math.random() > 0.15 ? 'success' : 'failed';
        setProgress(p => ({ ...p, [id]: outcome }));
      }, delay);
    });
  };

  useEffect(() => {
    if (phase !== 'running') return;
    const allDone = selectedIds.every(id => progress[id] === 'success' || progress[id] === 'failed');
    if (allDone && selectedIds.length > 0) setPhase('done');
  }, [progress, phase, selectedIds]);

  const selectedDevices = DUMMY_DEVICES.filter(d => selectedIds.includes(d.id));
  const successCount = Object.values(progress).filter(v => v === 'success').length;
  const failedCount = Object.values(progress).filter(v => v === 'failed').length;
  const runningCount = Object.values(progress).filter(v => v === 'running').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-800 dark:text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-blue-500" />
              Run Script: <span className="text-blue-500">{script.name}</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Select one or more target devices to execute this script simultaneously.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {phase === 'select' && (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="px-6 pt-4 pb-3 space-y-3 shrink-0">
              <div className="flex gap-2 flex-wrap">
                {groups.map(g => (
                  <button key={g} onClick={() => setGroupFilter(g)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${groupFilter === g ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-blue-400'}`}>
                    {g}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Search by name or IP..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1 px-6 pb-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 dark:text-gray-400 uppercase border-b border-gray-200 dark:border-gray-700">
                    <th className="pb-2 pr-3">
                      <input type="checkbox"
                        checked={filtered.filter(d => d.status === 'online').every(d => selectedIds.includes(d.id)) && filtered.some(d => d.status === 'online')}
                        onChange={toggleAll}
                        className="rounded border-gray-300"
                      />
                    </th>
                    <th className="pb-2">Device</th>
                    <th className="pb-2">IP Address</th>
                    <th className="pb-2">OS</th>
                    <th className="pb-2">Group</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filtered.map(device => (
                    <tr key={device.id} className={`hover:bg-gray-50 dark:hover:bg-gray-800/50 ${device.status === 'offline' ? 'opacity-40' : ''}`}>
                      <td className="py-2.5 pr-3">
                        <input type="checkbox"
                          disabled={device.status === 'offline'}
                          checked={selectedIds.includes(device.id)}
                          onChange={() => toggleDevice(device.id)}
                          className="rounded border-gray-300"
                        />
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <Monitor className="w-4 h-4 text-gray-400" />
                          <span className="font-medium text-gray-800 dark:text-gray-100">{device.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 text-gray-500 dark:text-gray-400 font-mono text-xs">{device.ip}</td>
                      <td className="py-2.5 text-gray-600 dark:text-gray-300 text-xs">{device.os}</td>
                      <td className="py-2.5 text-gray-500 dark:text-gray-400 text-xs">{device.group}</td>
                      <td className="py-2.5"><StatusBadge status={device.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {selectedIds.length} device{selectedIds.length !== 1 ? 's' : ''} selected
              </span>
              <div className="flex gap-3">
                <button onClick={onClose} className="px-4 py-2 rounded-md text-sm text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800">
                  Cancel
                </button>
                <button
                  onClick={handleRun}
                  disabled={!selectedIds.length}
                  className="flex items-center gap-2 px-4 py-2 rounded-md text-sm bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50">
                  <Play className="w-4 h-4" />
                  Run on {selectedIds.length || ''} Device{selectedIds.length !== 1 ? 's' : ''}
                </button>
              </div>
            </div>
          </div>
        )}

        {(phase === 'running' || phase === 'done') && (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="px-6 pt-4 pb-3 shrink-0">
              <div className="flex items-center gap-6 text-sm">
                <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                  <Loader className={`w-4 h-4 ${runningCount > 0 ? 'animate-spin' : ''}`} />
                  Running: {runningCount}
                </span>
                <span className="flex items-center gap-1.5 text-green-600 dark:text-green-400">
                  <CheckCircle className="w-4 h-4" />
                  Success: {successCount}
                </span>
                <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
                  <XCircle className="w-4 h-4" />
                  Failed: {failedCount}
                </span>
              </div>

              {phase === 'running' && (
                <div className="mt-3 h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-500"
                    style={{ width: `${((successCount + failedCount) / selectedIds.length) * 100}%` }}
                  />
                </div>
              )}
            </div>

            <div className="overflow-y-auto flex-1 px-6 pb-4 space-y-2">
              {selectedDevices.map(device => {
                const status = progress[device.id] || 'running';
                const outputMap = {
                  success: 'Script executed successfully. Exit code: 0',
                  failed: 'Script failed. Exit code: 1 — Permission denied or host unreachable.',
                  running: '',
                };
                return (
                  <div key={device.id} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                    <div className="mt-0.5">
                      {status === 'running' && <Loader className="w-4 h-4 text-blue-500 animate-spin" />}
                      {status === 'success' && <CheckCircle className="w-4 h-4 text-green-500" />}
                      {status === 'failed' && <XCircle className="w-4 h-4 text-red-500" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-gray-800 dark:text-gray-100">{device.name}</span>
                        <span className="text-xs text-gray-400 font-mono">{device.ip}</span>
                      </div>
                      {status !== 'running' && (
                        <p className={`mt-1 text-xs font-mono ${status === 'failed' ? 'text-red-500' : 'text-gray-500 dark:text-gray-400'}`}>
                          {outputMap[status]}
                        </p>
                      )}
                      {status === 'running' && (
                        <p className="mt-1 text-xs text-gray-400">Connecting and executing...</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <button onClick={onClose} className="px-4 py-2 rounded-md text-sm bg-gray-800 dark:bg-gray-700 text-white font-medium hover:bg-gray-700 dark:hover:bg-gray-600">
                {phase === 'done' ? 'Close' : 'Close & Background'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RunScriptModal;
