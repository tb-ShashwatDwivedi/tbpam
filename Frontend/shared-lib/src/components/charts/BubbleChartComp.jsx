import { Scatter, ScatterChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ZAxis, Legend } from "recharts";
import Card from "../Common/Card";
import InfoPopover from "../reusables/InfoPopover";

const bubbleColors = [
    'rgba(255, 182, 193, 0.7)', // Light Pink
    'rgba(173, 216, 230, 0.7)', // Light Blue
    'rgba(144, 238, 144, 0.7)', // Light Green
    'rgba(255, 218, 185, 0.7)', // Peach Puff
    'rgba(221, 160, 221, 0.7)', // Plum
    'rgba(255, 228, 196, 0.7)', // Bisque
    'rgba(176, 224, 230, 0.7)', // Powder Blue
    'rgba(255, 240, 245, 0.7)', // Lavender Blush
    'rgba(240, 248, 255, 0.7)', // Alice Blue
    'rgba(245, 245, 220, 0.7)'  // Beige
];


const renderLegend = ({ payload }) => {
    if (!payload) return null;
    return (
        <ul style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            maxHeight: 150,
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch',
            /* Hide scrollbar for Chrome, Safari and Opera */
            scrollbarWidth: 'none', /* Firefox */
            msOverflowStyle: 'none', /* IE and Edge */
        }}
            /* Hide scrollbar for Chrome, Safari and Opera */
            className="hide-scrollbar"
        >
            {payload.map((entry, index) => {
                const fullText = entry.payload?.name || '';
                const displayText = fullText.length > 20 ? fullText.substring(0, 20) + '...' : fullText;

                return (
                    <li key={`item-${index}`} style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{
                            display: 'inline-block',
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            backgroundColor: entry.color,
                            marginRight: 8
                        }} />
                        <span
                            style={{
                                fontSize: 12,
                                marginLeft: 8,
                                cursor: fullText.length > 20 ? 'help' : 'default'
                            }}
                            title={fullText.length > 20 ? fullText : ''}
                        >
                            {displayText}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
};


const CustomTooltip = ({ active, payload, label }) => {
    console.log('Tooltip called:', { active, payload, label });

    if (active && payload && payload.length > 0) {
        console.log('Payload data:', payload[0].payload);
        const { time, version, count } = payload[0].payload;
        const date = new Date(time);
        const formattedDate = date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        return (
            <div style={{
                backgroundColor: 'rgba(0, 0, 0, 0.9)',
                color: '#ffffff',
                padding: '12px 16px',
                border: '1px solid #333',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                fontSize: '14px',
                zIndex: 9999,
                position: 'relative',
                pointerEvents: 'none',
                backdropFilter: 'blur(4px)',
                minWidth: '200px'
            }}>
                <div style={{
                    fontWeight: 'bold',
                    marginBottom: '8px',
                    color: '#ffffff',
                    fontSize: '16px'
                }}>
                    {formattedDate}
                </div>
                <div style={{
                    margin: '4px 0',
                    color: payload[0].color || '#ffffff',
                    fontSize: '13px'
                }}>
                    <strong>{`${version} : ${count?.toLocaleString()}`}</strong> 
                </div>
                
            </div>
        );
    }
    return null;
};



// Data transformation function
// const transformDataForBubbleChart = (input) => {
//     if (!input || !Array.isArray(input)) {
//         console.log("Invalid input data:", input);
//         return [];
//     }

//     // Check if this is requirements-based data structure
//     const isRequirementsData = input.length > 0 && input[0].count?.buckets &&
//         input[0].count.buckets.length > 0 &&
//         input[0].count.buckets[0].hasOwnProperty('key_as_string');

//     if (isRequirementsData) {
//         // Handle requirements-based data structure
//         const data = [];

//         input.forEach(requirement => {
//             const requirementKey = requirement.key;

//             if (requirement.count?.buckets) {
//                 requirement.count.buckets.forEach(bucket => {
//                     if (bucket.doc_count > 0) {
//                         data.push({
//                             x: new Date(bucket.key_as_string || bucket.key).getTime(),
//                             y: bucket.doc_count,
//                             z: bucket.doc_count,
//                             time: bucket.key_as_string || bucket.key,
//                             version: requirementKey, // Use requirement key as version
//                             count: bucket.doc_count
//                         });
//                     }
//                 });
//             }
//         });

//         console.log("Requirements data transformed:", data);
//         return data;
//     } else {
//         // Handle original version-based data structure
//         const dateSet = new Set();
//         const severitySet = new Set();

//         // Collect all unique dates and severities
//         input.forEach(item => {
//             const dateKey = item.key_as_string || item.key;
//             dateSet.add(dateKey);

//             if (item.count?.buckets) {
//                 item.count.buckets.forEach(bucket => {
//                     severitySet.add(bucket.key);
//                 });
//             }
//         });

//         const dates = Array.from(dateSet).sort();
//         const severities = Array.from(severitySet);

//         console.log("Unique dates:", dates);
//         console.log("Unique severities:", severities);

//         // Build recharts data array for bubble chart
//         const data = [];

//         dates.forEach(dateKey => {
//             const item = input.find(i => (i.key_as_string || i.key) === dateKey);

//             if (item && item.count?.buckets) {
//                 severities.forEach(severity => {
//                     const bucket = item.count.buckets.find(b => b.key === severity);
//                     if (bucket && bucket.doc_count > 0) {
//                         data.push({
//                             x: new Date(dateKey).getTime(), // Convert date string to timestamp
//                             y: bucket.doc_count, // Use doc_count as y value
//                             z: bucket.doc_count, // Use doc_count for bubble size
//                             time: dateKey, // Keep original date string for tooltip
//                             version: severity, // Use severity as version
//                             count: bucket.doc_count // Keep count for tooltip
//                         });
//                     }
//                 });
//             }
//         });

//         console.log("Version data transformed:", data);
//         return data;
//     }
// };
export function formatDateLabel(dateString) {
    const date = new Date(dateString);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

const BubbleChartComp = ({
    title,
    data,
    onBubbleClick = () => { },
    height = 250,
    showPopover = false,
    popoverContent = ''
}) => {
    // For scatter charts, we need to transform the data to have x, y, z coordinates

    console.log("Transformed data for BubbleChartComp:", data);

    return (
        <Card fullHeight fullWidth className="flex flex-col min-h-[300px] pr-32">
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
                {
                    data && data.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <ScatterChart
                                margin={{ top: 20, right: 30, bottom: 20, left: 20 }}
                            >

                                <XAxis
                                    dataKey="x"
                                    name="Date"
                                    type="number"
                                    tickFormatter={formatDateLabel}
                                    domain={['auto', 'auto']}
                                    allowDataOverflow={false}
                                    tick={{ fill: 'var(--text-secondary)' }}
                                    axisLine={{ stroke: 'var(--border-primary)' }}
                                />
                                <YAxis
                                    dataKey="y"
                                    name="Count"
                                    type="number"
                                    allowDecimals={false}
                                    domain={['auto', 'auto']}
                                    allowDataOverflow={false}
                                    tick={{ fill: 'var(--text-secondary)' }}
                                    axisLine={{ stroke: 'var(--border-primary)' }}
                                />
                                <ZAxis
                                    dataKey="z"
                                    name="Bubble Size"
                                    range={[100, 1000]}
                                />
                                <Tooltip
                                    cursor={{ fill: 'rgba(0, 0, 0, 0.1)' }}
                                    wrapperStyle={{ zIndex: 9999 }}
                                    isAnimationActive={false}
                                    content={<CustomTooltip />}
                                />
                                <Legend
                                    verticalAlign="middle"
                                    align="right"
                                    layout="vertical"
                                    iconType="circle"
                                    content={renderLegend}
                                />

                                {[...new Set(data.map(d => d.version))].map((version, idx) => (
                                    <Scatter
                                        key={version}
                                        name={version}
                                        data={data.filter(d => d.version === version)}
                                        fill={bubbleColors[idx % bubbleColors.length]}
                                        stroke={bubbleColors[idx % bubbleColors.length].replace('0.7', '1')}
                                        strokeWidth={1}
                                        cursor="pointer"
                                        onClick={(point, pointIndex) => {
                                            // point is the specific bubble's data (x, y, z, time, version, count, ...)
                                            onBubbleClick(point);
                                        }}
                                    />
                                ))}
                            </ScatterChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="flex justify-center items-center h-full">
                            <p className="text-gray-500">No data available for this range</p>
                        </div>
                    )
                }

            </div>
        </Card>
    );
};

export default BubbleChartComp;
