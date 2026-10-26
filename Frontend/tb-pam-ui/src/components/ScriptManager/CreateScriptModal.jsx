import { useState, useEffect } from 'react';
import { X, Terminal } from 'lucide-react';
import { CREATE_SCRIPT_TYPES } from './data';
import { FormInput, FormSelect, FormMultiSelect } from "@tb/cybersio-platform-shared";
import { getApiData, postApiData, putApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import toast from 'react-hot-toast';

const inputCls = 'w-full px-3 py-2 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

const LIMIT = 20;

const Field = ({ label, children }) => (
  <div className="flex flex-col gap-1">
    <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
      {label}
    </label>
    {children}
  </div>
);

const CreateScriptModal = ({ script, onClose, onSuccess }) => {
  const [form, setForm] = useState({
    name: '', type: 'Bash', description: '', tags: '', content: '',
    assets: [],
  });
  const [assetPage, setAssetPage] = useState(0);
  const [assetSearch, setAssetSearch] = useState('');
  const [allAssets, setAllAssets] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (script) {
      setForm({
        name: script.script_name,
        type: script.type,
        description: script.description,
        tags: script.tags.join(', '),
        content: script.script_content,
        assets: (script.assets || []).map(a => ({
          label: a.asset_name,
          value: String(a.asset_id),
          type: 'connection'
        })),
      });
    }
  }, [script]);

  const extractAssets = (node, result = []) => {
    node?.childConnections?.forEach(c =>
      result.push({ label: c.name, value: String(c.identifier), type: 'connection' })
    );
    node?.childConnectionGroups?.forEach(g => {
      result.push({ label: g.name, value: String(g.identifier), type: 'connectionGroup' });
      extractAssets(g, result);
    });
    return result;
  };

  const fetchAssets = async () => {
    const res = await getApiData(PAM_BACKEND_API.WORKBENCHASSET);
    const tree = res?.data ?? res ?? {};
    const mapped = extractAssets(tree);
    setAllAssets(mapped);
    setAssets(mapped.slice(0, LIMIT));
    setAssetPage(0);
  };

  useEffect(() => {
    fetchAssets();
  }, []);

  useEffect(() => {
    const filtered = assetSearch
      ? allAssets.filter(a => a.label.toLowerCase().includes(assetSearch.toLowerCase()))
      : allAssets;
    setAssets(filtered.slice(0, LIMIT));
    setAssetPage(0);
  }, [assetSearch, allAssets]);

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const loadMoreAssets = () => {
    const start = (assetPage + 1) * LIMIT;
    const filtered = assetSearch
      ? allAssets.filter(a => a.label.toLowerCase().includes(assetSearch.toLowerCase()))
      : allAssets;
    setAssets(p => [...p, ...filtered.slice(start, start + LIMIT)]);
    setAssetPage(p => p + 1);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setLoading(true);

    const payload = {
      script_name: form.name,
      type: form.type,
      description: form.description,
      tags: form.tags.split(',').map(t => t.trim()).filter(Boolean).join(','),
      script_content: form.content,
      asset_ids: form.assets.map(a => Number(a.value)),
    };

    try {
      let res;
      if (!script?.id) {
        res = await postApiData(PAM_BACKEND_API.CREATE_SCRIPT, payload);
        toast.success(res.message || "Script created.");
      } else {
        res = await putApiData(PAM_BACKEND_API.UPDATE_SCRIPT(script.id), payload);
        toast.success(res.message || "Script updated.");
      }
      // Reset loading BEFORE calling onSuccess/onClose so the button
      // doesn't stay disabled if the parent triggers a re-render that
      // keeps this component briefly mounted.
      setLoading(false);
      onSuccess?.();
      onClose();
    } catch (err) {
      console.error('Failed to save script:', err);
      toast.error(err.message || "Failed to save script");
      setLoading(false); // explicit reset — button becomes clickable again
    }
  };

  const filteredLength = assetSearch
    ? allAssets.filter(a => a.label.toLowerCase().includes(assetSearch.toLowerCase())).length
    : allAssets.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-blue-500" />
            <h2 className="text-base font-semibold text-gray-800 dark:text-white">
              {script ? 'Edit Script' : 'New Script'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <FormInput
              label="Script Name"
              value={form.name}
              required
              onChange={e => set('name', e.target.value)}
              placeholder="e.g. Health Check"
            />
            <FormSelect
              label="Type"
              value={form.type}
              onChange={e => set('type', e.target.value)}
              options={CREATE_SCRIPT_TYPES}
            />
          </div>

          <FormInput
            label="Description"
            value={form.description}
            onChange={e => set('description', e.target.value)}
            placeholder="Brief description of what this script does"
          />

          <FormInput
            label="Tags (comma separated)"
            value={form.tags}
            onChange={e => set('tags', e.target.value)}
            placeholder="e.g. monitoring, security, audit"
          />

          <Field label="Script Content">
            <textarea
              className={`${inputCls} font-mono text-xs min-h-[160px] resize-y`}
              value={form.content}
              onChange={e => set('content', e.target.value)}
              placeholder="Paste or write your script here..."
              spellCheck={false}
            />
          </Field>

          <FormMultiSelect
            label="Assets (Connections)"
            options={assets}
            value={form.assets}
            searchable
            infiniteScroll
            hasMore={(assetPage + 1) * LIMIT < filteredLength}
            onSearch={setAssetSearch}
            onLoadMore={loadMoreAssets}
            onChange={v => set('assets', v)}
          />
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-md text-sm text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!form.name.trim() || loading}
            className="px-4 py-2 rounded-md text-sm bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
          >
            {loading ? (
              <>
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                {script ? 'Saving...' : 'Creating...'}
              </>
            ) : (
              script ? 'Save Changes' : 'Create Script'
            )}
          </button>
        </div>

      </div>
    </div>
  );
};

export default CreateScriptModal;