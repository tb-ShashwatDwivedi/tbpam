import React from 'react';

export default function ReportSummaryCards({ summary }) {
  const cards = [
    { value: summary.entitled, label: 'TotalReports', accent: true },
    { value: summary.security, label: 'Security & Operational', accent: true },
    { value: summary.compliance, label: 'Compliance', accent: false },
  ];

  return (
    <div className="grid grid-cols-3 gap-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border theme-border-primary theme-bg-primary px-4 py-3"
        >
          <p
            className={`text-2xl font-bold tabular-nums ${
              card.accent ? 'text-cyan-500' : 'theme-text-primary'
            }`}
          >
            {card.value}
          </p>
          <p className="text-xs theme-text-secondary mt-1">{card.label}</p>
        </div>
      ))}
    </div>
  );
}
