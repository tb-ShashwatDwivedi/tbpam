import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

/** Asset picker — list is loaded once; search filters locally (no API per keystroke). */
const LinuxAssetFilter = ({
  assets,
  loading,
  query,
  onQueryChange,
  connectionId,
  selectedAsset,
  onConnectionIdChange,
  onSelectAsset,
  assetCount = 0,
  error = '',
  allLabel = 'All Linux assets',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const selected = useMemo(() => {
    if (selectedAsset && String(selectedAsset.connection_id) === String(connectionId)) return selectedAsset;
    return assets.find((a) => String(a.connection_id) === String(connectionId));
  }, [assets, connectionId, selectedAsset]);

  useEffect(() => {
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const clear = () => {
    onSelectAsset?.(null);
    onConnectionIdChange('');
    onQueryChange('');
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative min-w-[220px] flex-1 max-w-md">
      <label className="block text-xs text-slate-500 mb-1">Asset</label>
      {connectionId ? (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
          <span className="truncate flex-1" title={selected?.hostname}>
            {selected?.connection_name || selected?.hostname || `Asset #${connectionId}`}
            {selected?.hostname && selected?.connection_name ? (
              <span className="text-slate-400 font-mono text-xs ml-1">({selected.hostname})</span>
            ) : null}
          </span>
          <button type="button" className="text-slate-400 hover:text-slate-600" aria-label="Clear asset" onClick={clear}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:placeholder:text-slate-500"
              placeholder="Search asset name or hostname…"
              value={query}
              onChange={(e) => { onQueryChange(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
            />
          </div>
          {open && (
            <ul
              className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
              role="listbox"
            >
              <li>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600"
                  onClick={() => { onSelectAsset?.(null); onConnectionIdChange(''); onQueryChange(''); setOpen(false); }}
                >
                  {allLabel}
                </button>
              </li>
              {loading && assets.length === 0 ? (
                <li className="px-3 py-2 text-xs text-slate-500">Loading assets…</li>
              ) : null}
              {error && !loading ? (
                <li className="px-3 py-2 text-xs text-red-500">{error}</li>
              ) : null}
              {assets.map((a) => (
                <li key={a.connection_id}>
                  <button
                    type="button"
                    role="option"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                    onClick={() => {
                      onSelectAsset?.(a);
                      onConnectionIdChange(String(a.connection_id));
                      onQueryChange('');
                      setOpen(false);
                    }}
                  >
                    <span className="font-medium">{a.connection_name || a.hostname || `#${a.connection_id}`}</span>
                    {a.hostname ? (
                      <span className="block font-mono text-xs text-slate-500 truncate">{a.hostname}</span>
                    ) : null}
                  </button>
                </li>
              ))}
              {!loading && !error && assets.length === 0 ? (
                <li className="px-3 py-2 text-xs text-slate-500">
                  {query ? 'No assets match' : `No SSH assets (${assetCount} loaded)`}
                </li>
              ) : null}
            </ul>
          )}
        </>
      )}
    </div>
  );
};

export default LinuxAssetFilter;
