export function RingComp({
    percentage = 18,
    label = 'Cases Resolution Rate',
    sizeClass = 'h-28 w-28',
    valueClass = 'text-2xl',
    labelClass = 'text-[11px]',
    trackColor = 'rgba(71, 85, 105, 0.55)',
    progressColor = '#3b82f6',
}) {
    const safePct = Number.isFinite(Number(percentage))
        ? Math.min(100, Math.max(0, Number(percentage)))
        : 0;
    const radius = 44;
    const stroke = 10;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (safePct / 100) * circumference;

    return (
        <div className="flex flex-col items-center justify-center">
            <div className={`relative ${sizeClass}`}>
                <svg className={`${sizeClass} -rotate-90`} viewBox="0 0 120 120">
                    <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        stroke={trackColor}
                        strokeWidth={stroke}
                        fill="none"
                    />
                    <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        stroke={progressColor}
                        strokeWidth={stroke}
                        fill="none"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                    />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                    <span className={`${valueClass} font-bold theme-text-primary tabular-nums`}>
                        {safePct}%
                    </span>
                </div>
            </div>
            <p className={`${labelClass} font-medium theme-text-secondary mt-1.5`}>{label}</p>
        </div>
    );
}

export default RingComp;