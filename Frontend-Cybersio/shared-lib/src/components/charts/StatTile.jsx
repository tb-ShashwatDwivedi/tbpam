import { useCallback } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import Card from "../Common/Card";

const interactiveSurfaceClass =
    "cursor-pointer rounded-md transition-[opacity,transform,box-shadow] hover:opacity-95 hover:shadow-md active:scale-[0.995] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent";

/**
 * KPI tile; navigation must be supplied by the host app via `onNavigate`
 * so this component works without a react-router `<Router>` (e.g. microfrontends).
 */
export function StatTile({
    title,
    value,
    sub,
    icon: Icon,
    trend,
    trendPositive,
    onNavigate,
}) {
    const go = useCallback(() => {
        onNavigate?.();
    }, [onNavigate]);

    const TrendIcon = trendPositive ? TrendingUp : TrendingDown;
    const trendColor = trendPositive ? "text-emerald-500" : "text-rose-500";

    return (
        <Card
            role={onNavigate ? "link" : undefined}
            tabIndex={onNavigate ? 0 : undefined}
            padding="p-2.5"
            onClick={onNavigate ? go : undefined}
            onKeyDown={
                onNavigate
                    ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              go();
                          }
                      }
                    : undefined
            }
            className={`theme-border-primary border rounded-md shadow-sm min-h-[88px] flex flex-col ${onNavigate ? interactiveSurfaceClass : ""}`}
        >
            <div className="flex items-start justify-between gap-1 mb-1">
                <span className="text-[10px] font-medium uppercase tracking-wide theme-text-secondary leading-tight">
                    {title}
                </span>
                {Icon && (
                    <span className="shrink-0 rounded-md bg-sky-500/10 dark:bg-sky-400/15 p-1">
                        <Icon className="w-3.5 h-3.5 text-sky-500" strokeWidth={2} />
                    </span>
                )}
            </div>
            <p className="text-lg font-bold theme-text-primary tabular-nums leading-tight">{value}</p>
            <p className="text-[10px] theme-text-secondary mt-0.5 leading-tight">{sub}</p>
            {trend != null && String(trend).trim() !== "" && (
                <div className={`mt-auto pt-1 flex items-center gap-0.5 text-[10px] font-medium ${trendColor}`}>
                    <TrendIcon className="w-3 h-3 shrink-0" strokeWidth={2} />
                    <span className="tabular-nums">{trend}</span>
                </div>
            )}
        </Card>
    );
}
