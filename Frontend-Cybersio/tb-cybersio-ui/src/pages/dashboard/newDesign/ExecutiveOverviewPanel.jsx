import React from 'react';
import { Card, HorizontalBarRow, RingComp } from '@tb/cybersio-platform-shared';
import { metricCards, ringCards } from './dashboardData';

const riskDomainBreakdown = [
  { label: 'Identity & Access Management', value: 84, max: 100, colorClass: 'bg-rose-500' },
  { label: 'Endpoint Security', value: 61, max: 100, colorClass: 'bg-orange-500' },
  { label: 'Network Perimeter', value: 55, max: 100, colorClass: 'bg-yellow-500' },
  { label: 'Data Protection', value: 72, max: 100, colorClass: 'bg-rose-400' },
  { label: 'Cloud Posture', value: 48, max: 100, colorClass: 'bg-yellow-500' },
  { label: 'Application Security', value: 67, max: 100, colorClass: 'bg-orange-400' },
];

const businessImpactRows = [
  { category: 'Ransomware', impact: '12Cr', likelihood: 'High', trend: 'up' },
  { category: 'Data Exfiltration', impact: '8Cr', likelihood: 'High', trend: 'up' },
  { category: 'Supply Chain Attack', impact: '6Cr', likelihood: 'Medium', trend: 'stable' },
  { category: 'Insider Threat', impact: '3Cr', likelihood: 'Medium', trend: 'down' },
  { category: 'DDoS / Disruption', impact: '1.5Cr', likelihood: 'Low', trend: 'down' },
];

const idtrMetrics = [
  { label: 'Privileged Account Anomalies', value: 14, tone: 'rose' },
  { label: 'Lateral Movement Attempts', value: 37, tone: 'orange' },
  { label: 'Identity-based Attack Blocks', value: 219, tone: 'emerald' },
  { label: 'Compromised Credentials Detected', value: 6, tone: 'yellow' },
];

const likelihoodClass = {
  High: 'text-rose-300 bg-rose-500/10 border border-rose-400/20',
  Medium: 'text-yellow-300 bg-yellow-500/10 border border-yellow-400/20',
  Low: 'text-emerald-300 bg-emerald-500/10 border border-emerald-400/20',
};

const trendClass = {
  up: 'text-rose-400',
  down: 'text-emerald-400',
  stable: 'text-yellow-300',
};

const metricTrendClass = {
  positive: 'text-emerald-400 bg-emerald-500/10 border border-emerald-400/20',
  negative: 'text-rose-400 bg-rose-500/10 border border-rose-400/20',
  neutral: 'theme-text-secondary bg-white/5 border border-white/10',
};

const idtrToneClass = {
  rose: 'text-rose-400',
  orange: 'text-orange-400',
  emerald: 'text-emerald-400',
  yellow: 'text-yellow-300',
};

function ExecutiveOverviewPanel() {
  return (
    <div className="-mt-1 space-y-1.5">
      <div>
        <div className="mb-0.5">
          <h2 className="text-xs font-semibold theme-text-primary">Executive Risk Overview</h2>
          <p className="text-[10px] theme-text-secondary">
            Organization-wide security posture - Q2 2026
          </p>
        </div>

        <Card className="grid grid-cols-2 lg:grid-cols-4 gap-1 !p-1.5">
          {ringCards.map((ring) => (
            <div key={ring.key} className="p-1 min-h-[128px]">
              <div className="flex h-full flex-col items-center justify-center text-center">
                <RingComp
                  percentage={ring.value}
                  label=""
                  sizeClass="h-16 w-16"
                  valueClass="text-sm"
                  progressColor={ring.color}
                />
                <p className="mt-1 text-[10px] font-semibold theme-text-primary">{ring.title}</p>
                <p className="text-[10px] theme-text-secondary">{ring.subtitle}</p>
              </div>
            </div>
          ))}
        </Card>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1">
        {metricCards.map((item) => (
          <Card key={item.key} className="!p-2" fullHeight>
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[10px] theme-text-secondary">{item.title}</p>
                <p className="text-lg font-bold leading-none mt-0.5 theme-text-primary">{item.value}</p>
              </div>
              <span
                className={`text-[9px] px-1 py-0.5 rounded-full whitespace-nowrap ${
                  metricTrendClass[item.trendTone] || metricTrendClass.neutral
                }`}
              >
                {item.trend}
              </span>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Card className="!p-2">
          <div className="text-[11px] font-semibold theme-text-primary mb-1.5">Risk Domain Breakdown</div>
          {riskDomainBreakdown.map((item) => (
            <HorizontalBarRow
              key={item.label}
              label={item.label}
              value={item.value}
              max={item.max}
              colorClass={item.colorClass}
            />
          ))}
        </Card>

        <Card className="!p-2">
          <div className="text-[11px] font-semibold theme-text-primary mb-1.5">Business Impact Mapping</div>
          <div className="grid grid-cols-4 text-[9px] theme-text-secondary border-b theme-border-primary pb-1 mb-1.5">
            <span>Category</span>
            <span>Est. Impact</span>
            <span>Likelihood</span>
            <span className="text-right">Trend</span>
          </div>
          <div className="space-y-1">
            {businessImpactRows.map((row) => (
              <div key={row.category} className="grid grid-cols-4 items-center text-[10px] gap-1">
                <span className="theme-text-primary truncate">{row.category}</span>
                <span className="text-orange-300 font-semibold">{row.impact}</span>
                <span>
                  <span className={`inline-flex rounded-full px-1 py-0.5 text-[9px] ${likelihoodClass[row.likelihood]}`}>
                    {row.likelihood}
                  </span>
                </span>
                <span className={`text-right text-[11px] font-semibold ${trendClass[row.trend]}`}>
                  {row.trend === 'up' ? '^^' : row.trend === 'down' ? 'vv' : '--'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="!p-2 !theme-bg-primary !border theme-border-primary">
        <div className="flex items-center justify-between mb-1.5">
          <div className="text-[11px] font-semibold theme-text-primary">
            Identity Threat Detection & Response (ITDR) - CyberSIO Differentiator
          </div>
          <span className="text-[9px] px-1.5 py-0.5 rounded-full border theme-border-primary theme-text-secondary">
            Exclusive
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1">
          {idtrMetrics.map((item) => (
            <div
              key={item.label}
              className="rounded-md border theme-border-primary theme-bg-secondary p-1.5 text-center"
            >
              <div className={`text-xl leading-none font-bold ${idtrToneClass[item.tone]}`}>{item.value}</div>
              <div className="text-[9px] mt-1 theme-text-secondary">{item.label}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export default ExecutiveOverviewPanel;
