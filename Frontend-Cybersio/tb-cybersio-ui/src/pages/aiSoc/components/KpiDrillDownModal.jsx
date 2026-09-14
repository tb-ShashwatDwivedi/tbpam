import React, { useEffect, useRef } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { panelCard } from './themeClasses';
import DetailPanelListFooter from './DetailPanelListFooter';
import DrillEntityRow from './DrillEntityRow';
import DrillRecordCard from './DrillRecordCard';
import { isDrillLeafView } from './drillRowUtils';

export default function KpiDrillDownModal({
  open,
  kpi,
  stack,
  rows,
  insight,
  total,
  loading,
  loadingMore,
  hasMore,
  drillNotice,
  onClose,
  onRowClick,
  onNavigate,
  onLoadMore,
}) {
  const listRef = useRef(null);
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);

    return () => document.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !hasMore) {
      return undefined;
    }

    const sentinel = sentinelRef.current;
    const root = listRef.current;
    if (!sentinel || !root) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore?.();
        }
      },
      { root, rootMargin: '64px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, hasMore, onLoadMore, rows.length]);

  if (!open) {
    return null;
  }

  const currentStep = stack[stack.length - 1];
  const view = currentStep?.view;
  const title = currentStep?.title || kpi?.title || 'Details';
  const isLeaf = isDrillLeafView(view, currentStep);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/40 dark:bg-black/60"
        onClick={onClose}
        aria-hidden
      />

      <div
        className={`relative w-full max-w-lg shadow-2xl overflow-hidden ${panelCard}`}
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="min-w-0">
              {stack.length > 1 && (
                <nav className="flex flex-wrap items-center gap-1 mb-2 text-[10px] theme-text-secondary">
                  {stack.map((step, index) => (
                    <React.Fragment
                      key={`${step.view || step.clientView}-${index}`}
                    >
                      {index > 0 && (
                        <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate(index)}
                        className={`truncate max-w-[120px] hover:theme-text-primary transition-colors ${
                          index === stack.length - 1
                            ? 'font-semibold theme-text-primary'
                            : ''
                        }`}
                      >
                        {step.breadcrumb || step.title}
                      </button>
                    </React.Fragment>
                  ))}
                </nav>
              )}

              <h2 className="text-lg font-bold theme-text-primary">{title}</h2>

              <p className="text-[11px] theme-text-secondary mt-0.5">
                {drillNotice ||
                  currentStep?.subtitle ||
                  (total != null ? `${total} total` : kpi?.sub || '')}
              </p>
              {drillNotice && (
                <p className="text-[10px] theme-text-secondary mt-1 opacity-80">
                  {currentStep?.subtitle ||
                    (total != null ? `${total} total` : '')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {(insight || currentStep?.insight) && (
            <div className="mb-4 rounded-lg border theme-border-primary theme-bg-primary p-3 space-y-2">
              {(insight || currentStep?.insight)?.value != null && (
                <p className="text-2xl font-bold theme-text-primary tabular-nums">
                  {(insight || currentStep?.insight).value}
                </p>
              )}
              {(insight || currentStep?.insight)?.formula && (
                <p className="text-[10px] theme-text-secondary">
                  {(insight || currentStep?.insight).formula}
                </p>
              )}
              {(insight || currentStep?.insight)?.source && (
                <p className="text-[10px] theme-text-secondary opacity-70">
                  Source: {(insight || currentStep?.insight).source}
                </p>
              )}
              {(insight || currentStep?.insight)?.sub && (
                <p className="text-[10px] theme-text-secondary">
                  {(insight || currentStep?.insight).sub}
                </p>
              )}
            </div>
          )}

          {loading && (
            <p className="text-[11px] theme-text-secondary py-4 text-center">
              Loading…
            </p>
          )}

          {!loading && (
            <ul
              ref={listRef}
              className={`max-h-[360px] overflow-y-auto overflow-x-hidden border-t theme-border-primary pt-3 ${
                isLeaf ? 'space-y-2.5' : 'space-y-1.5'
              }`}
              onScroll={(e) => {
                const el = e.currentTarget;
                if (!hasMore || loadingMore) return;
                const nearBottom =
                  el.scrollTop + el.clientHeight >= el.scrollHeight - 64;
                if (nearBottom) onLoadMore?.();
              }}
            >
              {rows.length === 0 && !loadingMore && (
                <li className="text-[11px] theme-text-secondary py-2">
                  No details available
                </li>
              )}

              {rows.map((row) => {
                const clickable = row.drillable !== false && !isLeaf;
                return (
                  <li key={row.id || row.key}>
                    {isLeaf ? (
                      <DrillRecordCard row={row} view={view} />
                    ) : (
                      <DrillEntityRow
                        row={row}
                        view={view}
                        clickable={clickable}
                        onClick={() => onRowClick(row)}
                      />
                    )}
                  </li>
                );
              })}

              {hasMore && (
                <li ref={sentinelRef} className="h-1 list-none" aria-hidden />
              )}

              <DetailPanelListFooter loadingMore={loadingMore} />
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
