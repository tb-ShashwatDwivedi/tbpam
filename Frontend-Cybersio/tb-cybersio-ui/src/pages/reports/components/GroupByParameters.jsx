import React, { useMemo, useState } from 'react';
import { CalendarDays, Columns3, Layers, Search } from 'lucide-react';
import { createDefaultGroupBy } from '../helper/groupBy';

/**
 * Optional group-by: nothing selected by default.
 * Pick Time or Column (one only); click again to clear.
 */
export default function GroupByParameters({
  groupBy,
  columnOptions = [],
  onChange,
}) {
  const [search, setSearch] = useState('');
  const value = groupBy && typeof groupBy === 'object' ? groupBy : createDefaultGroupBy();
  const mode = value.mode === 'time' || value.mode === 'column' ? value.mode : 'none';
  const selectedColumn = value.mode === 'column' ? value.column : null;
  const timeBucket = value.timeBucket === 'month' ? 'month' : 'week';

  const columns = useMemo(() => {
    const all = [...new Set((Array.isArray(columnOptions) ? columnOptions : []).filter(Boolean))];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((col) => col.toLowerCase().includes(q));
  }, [columnOptions, search]);

  const emit = (next) => {
    if (typeof onChange === 'function') onChange(next);
  };

  const handleSelectTime = () => {
    if (mode === 'time') {
      emit(createDefaultGroupBy());
      return;
    }
    emit({
      mode: 'time',
      timeBucket: timeBucket || 'week',
      column: null,
    });
  };

  const handleSelectColumn = () => {
    if (mode === 'column') {
      emit(createDefaultGroupBy());
      return;
    }
    emit({
      mode: 'column',
      timeBucket: 'week',
      column: selectedColumn || null,
    });
  };

  const handleTimeBucket = (bucket) => {
    emit({
      mode: 'time',
      timeBucket: bucket === 'month' ? 'month' : 'week',
      column: null,
    });
  };

  const handleColumnSelect = (columnKey) => {
    if (selectedColumn === columnKey) {
      emit({
        mode: 'column',
        timeBucket: 'week',
        column: null,
      });
      return;
    }
    emit({
      mode: 'column',
      timeBucket: 'week',
      column: columnKey,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-cyan-400/90">
        <Layers className="w-3.5 h-3.5 shrink-0" />
        <span>Optional — pick Time or Column (one only). Leave unset for raw rows.</span>
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={handleSelectTime}
          className={`w-full text-left rounded-xl border p-3 transition-all ${
            mode === 'time'
              ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_0_1px_rgba(34,211,238,0.35)]'
              : 'theme-border-primary theme-bg-primary hover:theme-bg-tertiary'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                mode === 'time' ? 'border-cyan-400 bg-cyan-400' : 'theme-border-primary'
              }`}
            >
              {mode === 'time' ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <CalendarDays className={`w-3.5 h-3.5 shrink-0 ${mode === 'time' ? 'text-cyan-500' : 'theme-text-secondary'}`} />
                <p className="text-sm font-semibold theme-text-primary">Time</p>
              </div>
              <p className="text-[11px] theme-text-secondary mt-0.5">
                Bucket into week or month summaries
              </p>
              {mode === 'time' && (
                <div
                  className="mt-3 inline-flex rounded-lg border theme-border-primary p-0.5 theme-bg-secondary"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  {[
                    { id: 'week', label: 'Week' },
                    { id: 'month', label: 'Month' },
                  ].map((opt) => {
                    const active = timeBucket === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleTimeBucket(opt.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                          active
                            ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-300'
                            : 'theme-text-secondary hover:theme-text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleSelectColumn}
          className={`w-full text-left rounded-xl border p-3 transition-all ${
            mode === 'column'
              ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_0_1px_rgba(34,211,238,0.35)]'
              : 'theme-border-primary theme-bg-primary hover:theme-bg-tertiary'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                mode === 'column' ? 'border-cyan-400 bg-cyan-400' : 'theme-border-primary'
              }`}
            >
              {mode === 'column' ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Columns3 className={`w-3.5 h-3.5 shrink-0 ${mode === 'column' ? 'text-cyan-500' : 'theme-text-secondary'}`} />
                <p className="text-sm font-semibold theme-text-primary">Column</p>
              </div>
              <p className="text-[11px] theme-text-secondary mt-0.5">
                Group by a single field
                {selectedColumn ? (
                  <>
                    {' · '}
                    <span className="font-mono text-cyan-600 dark:text-cyan-300">{selectedColumn}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
        </button>
      </div>

      {mode === 'column' && (
        <div className="rounded-xl border theme-border-primary theme-bg-primary px-3.5 py-3 space-y-2">
          <p className="text-xs theme-text-secondary">Select a single column</p>
          {columnOptions.length > 8 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 theme-text-secondary" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search columns…"
                className="w-full pl-9 pr-3 py-2 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-xs outline-none focus:ring-1 focus:ring-cyan-500/60"
              />
            </div>
          )}
          {columns.length === 0 ? (
            <p className="text-[11px] theme-text-secondary rounded-lg border border-dashed theme-border-primary px-3 py-2.5">
              {search.trim() ? 'No columns match your search.' : 'No group-by columns available.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
              {columns.map((col) => {
                const active = selectedColumn === col;
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => handleColumnSelect(col)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-mono transition-colors ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                        : 'border theme-border-primary theme-bg-primary theme-text-secondary hover:theme-bg-tertiary'
                    }`}
                  >
                    {col}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
