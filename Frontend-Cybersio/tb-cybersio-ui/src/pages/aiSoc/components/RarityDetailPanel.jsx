import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { panelCard } from './themeClasses';
import DetailMetricColumn from './DetailMetricColumn';
import DetailPanelListFooter from './DetailPanelListFooter';

function formatEntityLabel(value, entityType) {
  const text = String(value || '');
  if (String(entityType || '').toLowerCase() === 'process') {
    const normalized = text.replace(/\\/g, '/');
    const parts = normalized.split('/');
    return parts[parts.length - 1] || text;
  }
  return text;
}

export default function RarityDetailPanel({
  detail,
  onClose,
  onListScroll,
  loadingMore = false,
  hasMore = false,
  listRef,
  sentinelRef,
}) {
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (!detail) return null;

  const rows = detail.rows || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={onClose} aria-hidden />

      <div className={`relative w-full max-w-lg shadow-2xl overflow-hidden ${panelCard}`}>
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold theme-text-primary">{detail.title}</h2>
              <p className="text-[11px] theme-text-secondary mt-0.5">
                {detail.total != null ? `${detail.total} total` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <ul
            ref={listRef}
            className="max-h-[360px] overflow-y-auto overflow-x-hidden space-y-2 border-t theme-border-primary pt-3"
            onScroll={onListScroll}
          >
            {rows.length === 0 && !loadingMore && (
              <li className="text-[11px] theme-text-secondary py-2">No details available</li>
            )}
            {rows.map((row) => (
              <li
                key={row.id || `${row.entityValue}-${row.entityType}`}
                className="rounded-lg border theme-border-primary theme-bg-primary p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className="text-[11px] font-semibold theme-text-primary truncate"
                      title={row.entityValue}
                    >
                      {formatEntityLabel(row.entityValue, row.entityType)}
                    </p>
                    {row.entityType && (
                      <p className="text-[10px] theme-text-secondary capitalize mt-0.5">
                        {row.entityType}
                      </p>
                    )}
                    <p className="text-[10px] theme-text-secondary mt-1 tabular-nums">
                      {row.occurrences ?? '—'} occurrence / {row.historicalAverage ?? '—'} avg
                    </p>
                  </div>
                  <DetailMetricColumn
                    label="Rarity Score"
                    value={row.rarityScore != null ? Number(row.rarityScore).toFixed(2) : '—'}
                  />
                </div>
              </li>
            ))}
            {hasMore && <li ref={sentinelRef} className="h-1 list-none" aria-hidden />}
            <DetailPanelListFooter loadingMore={loadingMore} />
          </ul>
        </div>
      </div>
    </div>
  );
}
