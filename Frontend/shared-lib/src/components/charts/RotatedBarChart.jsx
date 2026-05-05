import React from 'react'
import Card from '../Common/Card'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import InfoPopover from '../reusables/InfoPopover';
const formatDateTick = (tickItem) => {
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
        return `${day}/${month}/${year} ${hours}:${minutes}`;
    }
    return tickItem;
};
function RotatedBarChart({showPopover=false , popoverContent='', onBarClick = () => { }, title, data, xAxisKey, yAxisKey, color = "#22c55e", barSize = 20, height = 250, radius = [0, 0, 0, 0] }) {
    console.log("RotatedBarChart data:", data);

    return (
        <Card fullHeight fullWidth className="flex flex-col min-h-[300px]">
             <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold theme-text-primary">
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
            <div className="flex-grow w-full" style={{ minHeight: `${height}px`, height: `${height}px` }}>
                {data && data.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} layout="vertical">
                            <XAxis
                                dataKey={yAxisKey}
                                type="number"
                                tick={{ fill: 'var(--text-secondary)' }}
                                axisLine={{ stroke: 'var(--border-primary)' }}
                            />
                            <YAxis
                                dataKey={xAxisKey}
                                type="category"
                                tick={{ fill: 'var(--text-secondary)' }}
                                axisLine={{ stroke: 'var(--border-primary)' }}
                                width={120}
                                tickFormatter={(value) =>
                                    value && value.length > 12 ? value.slice(0, 10) + "…" : value
                                }
                            />
                            <Tooltip
                                cursor={false}
                                content={({ active, payload }) => {
                                    if (active && payload && payload.length > 0) {
                                        const { key, doc_count } = payload[0].payload;
                                        return (
                                            <div style={{
                                                background: '#1a2a3a',
                                                padding: '8px 12px',
                                                borderRadius: 8,
                                                color: '#fff',
                                                fontSize: 14
                                            }}>
                                                <strong>{key}</strong>: {doc_count}
                                            </div>
                                        );
                                    }
                                    return null;
                                }}
                            />
                            <Bar onClick={(data, index) => onBarClick(data, index)} dataKey={yAxisKey} fill={color} barSize={barSize} radius={radius} >
                                {data.map((entry, index) => (
                                    <Cell
                                        key={`cell-${index}`}
                                        cursor="pointer"
                                    />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="flex justify-center items-center h-full">
                        <p className="text-gray-500">No data available for this range</p>
                    </div>
                )}
            </div>


        </Card>
    )
}

export default RotatedBarChart
