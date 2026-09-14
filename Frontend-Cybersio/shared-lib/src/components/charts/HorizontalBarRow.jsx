export function HorizontalBarRow({ label, value, max, colorClass }) {
    const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
    return (
        <div className="mb-2 last:mb-0">
            <div className="flex justify-between text-[10px] theme-text-secondary mb-0.5 leading-tight">
                <span className="truncate pr-1">{label}</span>
                <span className="theme-text-primary font-semibold tabular-nums shrink-0">{value}</span>
            </div>
            <div className="h-1 rounded-full bg-gray-200/20 dark:bg-gray-700/40 overflow-hidden">
                <div className={`h-full rounded-sm ${colorClass}`} style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}
