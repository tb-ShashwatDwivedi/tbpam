import React from 'react';
import { progressTrack } from './themeClasses';

export default function PartitionBar({ widthPct, barClass, loading, className = '' }) {
  return (
    <div className={`h-1.5 rounded-full overflow-hidden ${progressTrack} ${className}`}>
      <div
        className={`h-full rounded-full transition-all ${barClass}`}
        style={{ width: loading ? '0%' : widthPct }}
      />
    </div>
  );
}
