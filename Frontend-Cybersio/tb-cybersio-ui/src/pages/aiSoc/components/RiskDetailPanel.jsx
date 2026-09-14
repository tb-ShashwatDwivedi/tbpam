import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { panelCard } from './themeClasses';
import DetailMetricColumn from './DetailMetricColumn';
import DetailPanelListFooter from './DetailPanelListFooter';

function formatProcessLabel(key) {
  const normalized = String(key || '').replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || key;
}

function riskLevelClass(level) {
  const value = String(level || '').toLowerCase();
  if (value === 'critical' || value === 'high') return 'text-rose-500';
  if (value === 'medium') return 'text-amber-500';
  if (value === 'low') return 'text-emerald-500';
  return 'theme-text-secondary';
}

export default function RiskDetailPanel({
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

  const isEntities = detail.type === 'entities';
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
            {isEntities
              && rows.map((row) => (
                <li
                  key={`${row.entityValue}-${row.entityType}`}
                  className="rounded-lg border theme-border-primary theme-bg-primary p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold theme-text-primary truncate">
                        {row.entityValue}
                      </p>
                      {row.entityType && (
                        <p className="text-[10px] theme-text-secondary capitalize mt-0.5">
                          {row.entityType}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-1.5">
                      <DetailMetricColumn
                        label="Risk Score"
                        value={row.riskScore != null ? Number(row.riskScore).toFixed(2) : '—'}
                      />
                      <DetailMetricColumn
                        label="Risk Level"
                        value={row.riskLevel || '—'}
                        valueClassName={`capitalize ${riskLevelClass(row.riskLevel)}`}
                      />
                    </div>
                  </div>
                </li>
              ))}
            {!isEntities
              && rows.map((row) => (
                <li
                  key={row.key}
                  className="rounded-lg border theme-border-primary theme-bg-primary p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className="text-[11px] font-semibold theme-text-primary truncate"
                        title={row.key}
                      >
                        {detail.bucketLabel === 'process' ? formatProcessLabel(row.key) : row.key}
                      </p>
                      <p className="text-[10px] theme-text-secondary mt-1 tabular-nums">
                        {row.occurrences ?? row.docCount ?? '—'} occurrence
                      </p>
                    </div>
                    <DetailMetricColumn
                      label="Risk Score"
                      value={row.maxRisk != null ? Number(row.maxRisk).toFixed(2) : '—'}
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
