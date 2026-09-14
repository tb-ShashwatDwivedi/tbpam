import React from 'react'
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis, ResponsiveContainer, Cell } from 'recharts'
import Card from "../Common/Card";
import InfoPopover from '../reusables/InfoPopover';
// Function to format date ticks in IST 24-hour format
const formatDateTick = (tickItem, type = "dateAndTime") => {
    // Check if the tick is a date string
    const date = new Date(tickItem);
    if (!isNaN(date.getTime())) {
        // Convert to IST (UTC+5:30) and format as 24-hour without comma
        const istDate = new Date(date.getTime());
        const day = istDate.getDate().toString().padStart(2, '0');
        const month = (istDate.getMonth() + 1).toString().padStart(2, '0');
        const year = istDate.getFullYear();
        const hours = istDate.getHours().toString().padStart(2, '0');
        const minutes = istDate.getMinutes().toString().padStart(2, '0');
        switch (type) {
            case "time":
                return `${hours}:${minutes}`;

            case "date":
                return `${day}/${month}/${year}`;

            case "raw":
                return tickItem;

            case "dateAndTime":
            default:
                return `${day}/${month}/${year} ${hours}:${minutes}`;
        }
    }
    return tickItem;
};

// Function to format Y-axis tick values with abbreviated notation
const formatYTick = (value) => {
    // Check if value is a number and has more than 6 digits
    if (typeof value === 'number' && value.toString().length > 6) {
        if (value >= 1000000) {
            return (value / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
        } else if (value >= 1000) {
            return (value / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
        }
    }
    return value;
};
function BarChartComp({ styles={}, showPopover = false, popoverContent = '', data = [], xAxisKey, yAxisKey, color = '#22c55e', height = 250, barSize = 12, title = "", onBarClick = () => { }, type = "dateAndTime", compact = false }) {

    const hasData = Array.isArray(data) && data.length > 0;
    const titleClassName = compact ? "text-base font-semibold theme-text-primary" : "text-lg font-semibold theme-text-primary";
    const axisFontSize = compact ? 10 : 12;

    return (
        <Card fullHeight fullWidth className="flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-4">
                <h3 className={titleClassName}>
                    {title}
                </h3>

                {
                    showPopover && (
                        <InfoPopover
                            tooltipText="Click to view info"
                            title=""
                            position="right"
                            width="w-44"
                        >
                            {popoverContent}
                        </InfoPopover>
                    )
                }
            </div>
            {hasData ? (
                <ResponsiveContainer width="100%" height={height}>
                        <BarChart data={data} barCategoryGap="30%">
                            {
                                styles?.cartisian && 
                                <CartesianGrid
                                    stroke="var(--border-primary)"
                                    strokeDasharray="3 3"
                                />
                            }
                            <XAxis
                                dataKey={xAxisKey}
                                tick={{ fill: 'var(--text-secondary)', fontSize: axisFontSize }}
                                axisLine={{ stroke: 'var(--border-primary)' }}
                                // tickFormatter={formatDateTick}
                                 tickFormatter={(value) => formatDateTick(value, type)}
                            />
                            <YAxis
                                tick={{ fill: 'var(--text-secondary)', fontSize: axisFontSize }}
                                axisLine={{ stroke: 'var(--border-primary)' }}
                                tickFormatter={formatYTick}
                            />
                            <Tooltip
                                cursor={false}
                                labelFormatter={(label) => formatDateTick(label, type)}
                                contentStyle={{
                                    backgroundColor: 'white',
                                    border: '1px solid var(--border-primary)',
                                    borderRadius: '8px',
                                    color: 'black',
                                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                                }}
                                labelStyle={{
                                    color: 'black',
                                    fontWeight: '500'
                                }}
                                itemStyle={{
                                    color: 'black'
                                }}
                            />
                            <Bar radius={styles?.radius  || [0,0,0,0]} dataKey={yAxisKey} barSize={barSize} onClick={(data, index) => onBarClick(data, index)}>
                                {data.map((entry, index) => (
                                    <Cell key={`cell-${index}`} cursor="pointer"  fill={Array.isArray(color)
        ? color[index % color.length]
        : color} />
                                ))}
                            </Bar>

                        </BarChart>
                </ResponsiveContainer>
            ) : (
                <div
                    className="flex items-center justify-center w-full"
                    style={{ height }}
                >
                    <p className="text-sm theme-text-secondary text-center">
                        No data available for this range
                    </p>
                </div>
            )}
        </Card>
    )
}

export default BarChartComp
