import React from 'react';
import { Activity, Clock, Shield, Sparkles, Zap } from 'lucide-react';
import { ACCENT_ICON, panelCard } from './themeClasses';

const ICONS = { shield: Shield, activity: Activity, zap: Zap, clock: Clock, sparkles: Sparkles };

export default function SummaryCards({ cards }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((card) => {
        const Icon = ICONS[card.icon] || Shield;
        return (
          <div key={card.id} className={`${panelCard} p-3 flex items-start gap-3`}>
            <div className={`p-2 rounded-lg shrink-0 ${ACCENT_ICON[card.accent] || ACCENT_ICON.sky}`}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] theme-text-secondary">{card.title}</p>
              <p className="text-xl font-bold theme-text-primary tabular-nums mt-0.5">{card.value}</p>
              <p className="text-[10px] theme-text-secondary mt-0.5">{card.sub}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
