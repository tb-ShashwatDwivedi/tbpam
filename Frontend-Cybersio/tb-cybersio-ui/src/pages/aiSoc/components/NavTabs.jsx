import React from 'react';
import { tabActive, tabInactive } from './themeClasses';

export default function NavTabs({ tabs, activeTab, onTabChange }) {
  return (
    <div className="flex flex-wrap gap-1.5 mb-4">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`px-3 py-1.5 text-[11px] rounded-lg border transition-colors whitespace-nowrap ${
              isActive ? tabActive : tabInactive
            }`}
          >
            {tab.label}
            {tab.count != null ? ` (${tab.count})` : ''}
          </button>
        );
      })}
    </div>
  );
}
