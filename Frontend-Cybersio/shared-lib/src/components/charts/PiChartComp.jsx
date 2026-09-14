import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import Card from "../Common/Card";
import InfoPopover from "../reusables/InfoPopover";

const COLORS = [
    '#2563EB', // Blue
    '#059669', // Emerald
    '#F59E0B', // Amber
    '#EF4444', // Red
    '#6B7280', // Gray
    '#7C3AED', // Violet
    '#DB2777', // Pink
    '#0891B2', // Cyan
    '#65A30D', // Lime
    '#EA580C', // Orange
];


const renderLegend = ({ payload, compact = false }) => {
    if (!payload) return null;

    return (
        <ul
            className="hide-scrollbar"
            style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                maxHeight: 250,
                overflowY: 'auto',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
            }}
        >
            {payload.map((entry, index) => {
                const fullText =
                    entry.payload?.name ||
                    entry.payload?.key ||
                    entry.payload?.label ||
                    '';

                const displayText =
                    fullText.length > 20
                        ? fullText.substring(0, 20) + '...'
                        : fullText;

                const value = entry.payload?.value || entry.payload?.doc_count || 0;

                return (
                    <li
                        key={`item-${index}`}
                        style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}
                    >
                        <span
                            style={{
                                display: 'inline-block',
                                width: 12,
                                height: 12,
                                borderRadius: '50%',
                                backgroundColor: entry.color,
                                marginRight: 8
                            }}
                        />
                        <span
                            style={{
                                fontSize: compact ? 10 : 12,
                                marginLeft: 8,
                                cursor: fullText.length > 20 ? 'help' : 'default'
                            }}
                            title={fullText.length > 20 ? fullText : ''}
                        >
                            {displayText}
                        </span>
                        <span className="text-xs text-theme-text-secondary">
                            : {value}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
};

const PieChartCard = ({
    title,
    data = [],
    dataKey = "value",
    nameKey = "name",
    colors = COLORS,
    height = 300,
    outerRadius = 100,
    onPieClick = () => { },
    showPopover = false,
    popoverContent = '',
    showPercentLabel = true,
    compact = false
}) => {

    const isDataEmpty = !data || data.length === 0;
    const titleClassName = compact ? "text-base font-semibold theme-text-primary mb-4" : "text-lg font-semibold theme-text-primary mb-4";
    const titleInlineClassName = compact ? "text-base font-semibold theme-text-primary" : "text-lg font-semibold theme-text-primary";
    const minHeightClassName = compact ? "flex flex-col min-h-[220px]" : "flex flex-col min-h-[300px]";

    if (isDataEmpty) {
        return (
            <Card fullHeight fullWidth className={minHeightClassName}>
                <h3 className={titleClassName}>
                    {title}
                </h3>
                <div className="flex justify-center items-center h-full">
                    <p className="text-gray-500">No data available for this range</p>
                </div>
            </Card>
        );
    }

    return (
        <Card fullHeight fullWidth className={minHeightClassName}>
            <div className="flex items-center justify-between mb-4">
                <h3 className={titleInlineClassName}>
                    {title}
                </h3>

                {showPopover && (
                    <InfoPopover
                        tooltipText="Click to view info"
                        title=""
                        position="right"
                        width="w-44"
                    >
                        {popoverContent}
                    </InfoPopover>
                )}
            </div>

            <div
                className="flex-grow w-full"
                style={{ minHeight: `${height}px`, height: `${height}px` }}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            dataKey={dataKey}
                            nameKey={nameKey}
                            cx="50%"
                            cy="50%"
                            outerRadius="80%"
                            labelLine={false}
                            label={showPercentLabel
                                ? ({ percent }) =>
                                    percent > 0.08 ? `${(percent * 100).toFixed(0)}%` : ""
                                : false
                            }
                            onClick={onPieClick}
                        >

                            {data.map((entry, index) => (
                                <Cell
                                    key={`cell-${index}`}
                                    fill={colors[index % colors.length]}
                                    cursor="pointer"
                                />
                            ))}
                        </Pie>

                        <Tooltip
                            content={({ active, payload }) => {
                                if (active && payload && payload.length > 0) {
                                    const { [nameKey]: label, [dataKey]: value } =
                                        payload[0].payload;

                                    return (
                                        <div
                                            style={{
                                                background: '#1a2a3a',
                                                padding: '8px 12px',
                                                borderRadius: 8,
                                                color: '#fff',
                                                fontSize: 14
                                            }}
                                        >
                                            <strong>{label}: {value}</strong>
                                        </div>
                                    );
                                }
                                return null;
                            }}
                        />

                        <Legend
                            verticalAlign="middle"
                            align="right"
                            layout="vertical"
                            iconType="circle"
                            content={(legendProps) => renderLegend({ ...legendProps, compact })}
                        />
                    </PieChart>
                </ResponsiveContainer>
            </div>
        </Card>
    );
};

export default PieChartCard;
