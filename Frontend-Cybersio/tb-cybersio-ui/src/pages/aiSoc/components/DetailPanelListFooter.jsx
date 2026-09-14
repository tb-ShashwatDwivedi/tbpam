import React from 'react';

export default function DetailPanelListFooter({ loadingMore }) {
  if (!loadingMore) return null;

  return (
    <li className="text-[10px] theme-text-secondary py-1 text-center">Loading more…</li>
  );
}
