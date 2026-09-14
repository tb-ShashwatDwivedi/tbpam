import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card from "../Common/Card";
import InfoPopover from "../reusables/InfoPopover";

const COLORS = [
    '#3BA3C6', // Sky Blue
    '#C68642', // Warm Brown
    '#F6D155', // Soft Yellow
    '#6EC1B2', // Teal Mint
    '#F57F17', // Rich Orange
    '#A25DDC', // Soft Purple
    '#FFB74D', // Light Orange
    '#81C784', // Light Green
    '#FFD166', // Golden Yellow
    '#C94C4C'  // Muted Red
];



export function formatDateTimeLabel(dateString, timeType = 'date') {

    const date = new Date(dateString);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const sec = String(date.getSeconds()).padStart(2, '0');

    if (timeType === 'time') {
        return `${hh}:${min}:${sec}`;
    }
    else if (timeType === 'date') {
        return `${yyyy}-${mm}-${dd}`;
    }
    else if (timeType === 'datetime') {
        return `${yyyy}-${mm}-${dd} ${hh}:${min}:${sec}`;
    }
    else {
        return dateString;
    }
}

const AreaChartComp = ({ title, data, colors = COLORS, xAxisDataKey, areaChartDefault = true, height = 250, margin = { top: 5, right: 20, left: -10, bottom: 5 }, timetype= 'date', onAreaClick = () => { } , showPopover = false, popoverContent = '' }) => {
    // Dynamically get the data keys to plot, excluding the 'date' axis key.
    const hasData = Array.isArray(data) && data.length > 0;
    const keys = hasData ? Object.keys(data[0]).filter(key => key !== xAxisDataKey) : [];

    return (
        <Card fullHeight fullWidth className="flex flex-col min-h-0 h-full">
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
                {hasData ? (
                    <ResponsiveContainer width="100%" height="100%">
                            <AreaChart
                                data={data}
                                margin={margin}

                            >
                                {/* Use lowercase <defs> for standard SVG definitions */}
                                <defs>
                                    {keys.map((key, idx) => (
                                        <linearGradient key={key} id={`color_${key}`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={colors[idx % colors.length]} stopOpacity={0.8} />
                                            <stop offset="95%" stopColor={colors[idx % colors.length]} stopOpacity={0} />
                                        </linearGradient>
                                    ))}
                                </defs>
                                <XAxis
                                    dataKey={xAxisDataKey}
                                    tickFormatter={(value) => formatDateTimeLabel(value, timetype)}
                                    stroke="var(--text-secondary)"
                                    fontSize={12}

                                />
                                <YAxis
                                    stroke="var(--text-secondary)"
                                    fontSize={12}

                                />
                                <Tooltip
                                    labelFormatter={(value) => formatDateTimeLabel(value, timetype)}
                                    wrapperStyle={{ zIndex: 9999 }}
                                    contentStyle={{
                                        backgroundColor: '#ffffff',
                                        color: 'rgba(0, 0, 0, 0.9)',
                                        border: '1px solid #333',
                                        borderRadius: '8px',
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                                        fontSize: '14px'
                                    }}
                                />
                                {/* <CartesianGrid strokeDasharray="3 3" stroke="var(--border-primary)" /> */}
                                {keys.map((key, idx) => (
                                    <Area
                                        key={key}
                                        type="monotone"
                                        dataKey={key}
                                        stroke={colors[idx % colors.length]}
                                        fill={`url(#color_${key})`}
                                        strokeWidth={2}
                                        cursor="pointer"
                                        activeDot={{
                                            r: 6,
                                            cursor: 'pointer',
                                            onClick: (event, payload) => onAreaClick(payload) 
                                        }}
                                    />
                                ))}
                            </AreaChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="flex items-center justify-center h-full w-full">
                        <p className="text-sm theme-text-secondary text-center">
                            No data available for this range
                        </p>
                    </div>
                )}
            </div>
        </Card>
    );
};
export default AreaChartComp;