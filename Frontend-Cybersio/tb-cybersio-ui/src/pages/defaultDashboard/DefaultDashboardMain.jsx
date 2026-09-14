import React, { useMemo } from 'react';
import { useSharedUser } from '@tb/cybersio-platform-shared';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  filterDashboardModulesByUserProfile,
} from './dashboardCategories';
import { DashboardProvider, useDashboard } from '../../hooks/useDashboard';

function DashboardTimeframeToolbar() {
  const { timeframes, timeframeId, setTimeframeId, loading } = useDashboard();

  return (
    <label className="flex items-center gap-2 text-[10px] theme-text-secondary ml-auto">
      <span className="whitespace-nowrap">Time frame</span>
      <select
        className="text-[10px] rounded border theme-border-primary theme-bg-primary theme-text-primary px-2 py-1 min-w-[140px]"
        value={timeframeId}
        onChange={(e) => setTimeframeId(e.target.value)}
        disabled={loading}
      >
        {timeframes.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function DefaultDashboardInner() {
  const { userProfile } = useSharedUser();
  const modulesByCategory = useMemo(
    () => filterDashboardModulesByUserProfile(userProfile),
    [userProfile],
  );
  const visibleCategories = CATEGORY_ORDER.filter(
    (category) => (modulesByCategory[category]?.length ?? 0) > 0,
  );

  return (
    <div className="-m-6 -mt-3 px-3 pt-0 pb-2 max-w-[1920px] mx-auto space-y-3">
      <header className="mb-0.5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold leading-tight theme-text-primary">CyberSio</h1>
          <p className="text-[10px] leading-tight theme-text-secondary">
            SOC platform — unified visibility by security domain
          </p>
        </div>
        <DashboardTimeframeToolbar />
      </header>

      {visibleCategories.length === 0 ? (
        <p className="text-[11px] theme-text-secondary rounded-lg border theme-border-primary theme-bg-primary p-3">
          No dashboards available for your assigned products. Contact an administrator if you
          need access.
        </p>
      ) : null}

      {visibleCategories.map((category) => {
        const modules = modulesByCategory[category] ?? [];
        if (modules.length === 0) return null;

        return (
          <section key={category} className="space-y-1.5">
            <h2 className="text-sm font-semibold theme-text-primary">
              {CATEGORY_LABELS[category]}
            </h2>
            <div className="rounded-lg border theme-border-primary theme-bg-primary p-2 flex flex-col gap-3">
              {modules.map(({ id, Component }) => (
                <div key={id} className="min-w-0 w-full">
                  <Component />
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DefaultDashboardMain() {
  return (
    <DashboardProvider>
      <DefaultDashboardInner />
    </DashboardProvider>
  );
}

export default DefaultDashboardMain;
