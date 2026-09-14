import React from 'react';
import { LinearAccordion } from '@tb/cybersio-platform-shared';
import ExecutiveOverviewPanel from './ExecutiveOverviewPanel';
import { headerTabs } from './dashboardData';

const PlaceholderPanel = ({ title, description }) => (
  <div className="theme-bg-primary rounded-lg border theme-border-primary p-2 min-h-[220px] flex items-center justify-center">
    <div className="text-center">
      <h3 className="text-xs font-semibold theme-text-primary">{title}</h3>
      <p className="text-[10px] theme-text-secondary mt-0.5">{description}</p>
    </div>
  </div>
);

function CompactDashboard() {
  const tabContent = {
    'ciso-view': () => <ExecutiveOverviewPanel />,
    'soc-view': () => (
      <PlaceholderPanel
        title="SOC Dashboard"
        description="Compact SOC summary panel placeholder using shared theme."
      />
    ),
    'red-team-view': () => (
      <PlaceholderPanel
        title="Red Team Dashboard"
        description="Compact attack operations panel placeholder using shared theme."
      />
    ),
    'ai-insights': () => (
      <PlaceholderPanel
        title="AI Insights"
        description="Compact predictive intelligence panel placeholder using shared theme."
      />
    ),
  };

  const allOptions = headerTabs.map((tab) => ({
    key: tab.key,
    label: tab.label,
    component: tabContent[tab.key],
  }));

  return (
    <div className="-m-6 -mt-7 px-3 pt-0 pb-1 space-y-1 [&&_.accordion]:gap-1 [&&_.accordion]:!h-auto [&&_.accordion_.mb-4]:!mb-0.5 [&&_.accordion_button]:!px-2.5 [&&_.accordion_button]:!py-0.5 [&&_.accordion_button]:!text-xs">
      <style>
        {`
          .accordion button {
            font-size: 12px;
            line-height: 1.1;
          }
        `}
      </style>
      <div className="mb-0.5">
        <h1 className="text-base font-semibold leading-tight theme-text-primary">CyberSIO</h1>
        <p className="text-[10px] leading-tight theme-text-secondary">
          Red Teaming Intelligence Platform
        </p>
      </div>
      <LinearAccordion allOptions={allOptions} bodyClassName="!pt-0 !mt-0">
        {/* <div className="h-[1px] w-full theme-bg-tertiary -mt-1 mb-0.5" /> */}
      </LinearAccordion>
    </div>
  );
}

export default CompactDashboard;
