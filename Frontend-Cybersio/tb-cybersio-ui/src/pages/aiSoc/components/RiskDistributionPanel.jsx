import React, { useMemo } from 'react';
import { PieChart } from 'lucide-react';
import { iconWell } from './themeClasses';
import { RISK_DISTRIBUTION_TIERS } from '../data/aiSocKpiData';
import PartitionBarList from './PartitionBarList';

function tierMeta(key) {
  const match = RISK_DISTRIBUTION_TIERS.find(
    (tier) => tier.key === String(key || '').toLowerCase(),
  );
  return (
    match ?? {
      key,
      label: String(key || '').replace(/^\w/, (c) => c.toUpperCase()),
      barClass: 'bg-slate-500',
      dotClass: 'bg-slate-500',
    }
  );
}

export default function RiskDistributionPanel({
  distribution,
  loading,
  onTierClick,
}) {
  const rows = useMemo(() => {
    const tierMap = new Map((distribution?.tiers || []).map((tier) => [tier.key, tier.count]));
    const ordered = RISK_DISTRIBUTION_TIERS.map((tier) => ({
      ...tier,
      count: tierMap.get(tier.key) ?? 0,
    }));
    const knownKeys = new Set(RISK_DISTRIBUTION_TIERS.map((tier) => tier.key));
    const extras = (distribution?.tiers || [])
      .filter((tier) => !knownKeys.has(tier.key))
      .map((tier) => ({ ...tierMeta(tier.key), count: tier.count }));

    return [...ordered.filter((row) => row.count > 0), ...extras];
  }, [distribution]);

  const total =
    distribution?.count ??
    rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <div className="mt-4 pt-4 border-t theme-border-primary min-w-0">
      <div className="flex items-center gap-2 mb-1">
        <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
          <PieChart className="h-3.5 w-3.5 theme-text-secondary" />
        </div>
        <h4 className="text-[10px] font-semibold theme-text-primary">Risk Distribution</h4>
      </div>
      <p className="text-[10px] theme-text-secondary mb-3">
        {loading ? 'Loading…' : `${total} entities by risk tier · click for details`}
      </p>
      <PartitionBarList
        rows={rows}
        loading={loading}
        layout="stacked"
        showPercent
        onRowClick={onTierClick}
        maxHeight="max-h-[180px]"
        emptyMessage="No distribution data"
        listClassName="space-y-2.5"
      />
    </div>
  );
}
