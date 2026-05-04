import React from 'react'
import { Bar, BarChart, Tooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
// Function to format date ticks in IST 24-hour format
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
function BarChartComp({ data = [], xAxisKey, yAxisKey, color = '#22c55e', height = 250, barSize = 12 }) {
    return (   
        <ResponsiveContainer width="100%" height={height}>
            {
                data.length > 0 ? (
                    <BarChart data={data} barCategoryGap="30%">
                        <XAxis
                            dataKey={xAxisKey}
                            tick={{ fill: 'var(--text-secondary)' }}
                            axisLine={{ stroke: 'var(--border-primary)' }}
                            tickFormatter={formatDateTick}
                        />
                        <YAxis
                            tick={{ fill: 'var(--text-secondary)' }}
                            axisLine={{ stroke: 'var(--border-primary)' }}
                        />
                        <Tooltip cursor={false} />
                        <Bar dataKey={yAxisKey} fill={color} barSize={barSize} />
                    </BarChart>

                ) : (
                    <div className="flex justify-center items-center h-full">
                        <p className="text-gray-500">No data available for this range</p>
                    </div>
                )
            }

        </ResponsiveContainer>
    )
}
 
export default BarChartComp