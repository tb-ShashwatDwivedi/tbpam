import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card from "../Common/Card";
import InfoPopover from "../reusables/InfoPopover";
const COLORS = [
    '#82ca9d', '#8884d8', '#ffc658', '#ff8042', '#8dd1e1', '#a4de6c', '#d0ed57', '#d8854f', '#888888', '#b8860b'
];
if (typeof window !== 'undefined') {
    const style = document.createElement('style');
    style.innerHTML = `
      .hide-scrollbar::-webkit-scrollbar { display: none; }
      .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
    `;
    document.head.appendChild(style);
}
function formatDateLabel(value) {
    // If it's a number or a stringified number (e.g., timestamp)
    if (!isNaN(Number(value)) && String(value).length >= 10) {
        const date = new Date(Number(value));
        if (!isNaN(date)) {
            const yyyy = date.getFullYear();
            const mm = String(date.getMonth() + 1).padStart(2, '0');
            const dd = String(date.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }
    }

    // If it's a proper ISO date string
    const isoDateRegex = /^\d{4}-\d{2}-\d{2}(T|$)/;
    if (typeof value === 'string' && isoDateRegex.test(value)) {
        const date = new Date(value);
        if (!isNaN(date)) {
            const yyyy = date.getFullYear();
            const mm = String(date.getMonth() + 1).padStart(2, '0');
            const dd = String(date.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }
    }

    // Otherwise, it's something like "10.2.7" or "11.5" — return as is
    return String(value);
}


// Function to transform the data format
function transformData(input, dataType = 'server') {
    if (!Array.isArray(input) || input.length === 0) return [];

    if (dataType === 'keyAsStringOutBuckets') {
        // Handle severity data format with nested count.buckets
        const dateSet = new Set();
        const severitySet = new Set();

        // Collect all unique dates and severities
        input.forEach(item => {
            dateSet.add(item.key_as_string ? item.key_as_string : item.key);
            item.count?.buckets?.forEach(bucket => {
                severitySet.add(bucket.key);
            });
        });

        const dates = Array.from(dateSet).sort();
        const severities = Array.from(severitySet);

        // Build recharts data array
        const rechartsData = dates.map(mappedKey => {
            const entry = { mappedKey };
            const item = input.find(i => i.key_as_string === mappedKey) || input.find(i => i.key === mappedKey);

            severities.forEach(severity => {
                const bucket = item?.count?.buckets?.find(b => b.key === severity) || item?.count?.buckets.find(b => b.key === mappedKey);
                entry[severity] = bucket ? bucket.doc_count : 0;
            });

            return entry;
        });

        return rechartsData;
    } else {
        // Handle server data format (original logic)
        const dateSet = new Set();
        input.forEach(server => {
            server?.count?.buckets.forEach(bucket => {
                dateSet.add(bucket?.key_as_string ? bucket.key_as_string : bucket?.key);
            });
        });
        const dates = Array.from(dateSet).sort();
        // Build recharts data array
        const rechartsData = dates.map(mappedKey => {
            const entry = { mappedKey };
            input.forEach(server => {
                const bucket = server?.count?.buckets.find(b => b.key_as_string === mappedKey) || server?.count?.buckets.find(b => b.key === mappedKey);
                entry[server.key] = bucket ? bucket.doc_count : 0;
            });
            return entry;
        });
        return rechartsData;
    }
}

// Function to get all data keys except 'date'
function getDataKeys(data) {
    if (!Array.isArray(data) || data.length === 0) return [];
    const keys = new Set();
    data.forEach(item => {
        Object.keys(item).forEach(key => {
            if (key !== 'mappedKey') {
                keys.add(key);
            }
        });
    });
    return Array.from(keys);
}

// Custom tooltip component
const CustomTooltip = ({ active, payload, label, dataType }) => {
    if (!active || !payload || !payload.length) return null;

    return (
        <div style={{
            backgroundColor: 'white',
            color: 'black',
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
                color: 'black',
                fontSize: '16px'
            }}>
                {dataType === 'keyValueArray' ? label : formatDateLabel(label)}
            </div>
            {payload.map((entry, index) => (
                <div key={index} style={{
                    margin: '4px 0',
                    color: entry.color || 'black',
                    fontSize: '13px'
                }}>
                    <strong>{entry.dataKey}:</strong> {entry.value}
                </div>
            ))}
        </div>
    );
};

// Custom legend component
const renderLegend = ({ keys }) => {
    return (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {keys.map((key, idx) => (
                <li key={key} style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{
                        display: 'inline-block',
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        backgroundColor: COLORS[idx % COLORS.length],
                        marginRight: 8
                    }} />
                    <span style={{ fontSize: 12, marginLeft: 8 }}>{key}</span>
                </li>
            ))}
        </ul>
    );
};
const StackedBarChart = ({ title, data, colors = COLORS, dataType = '', height = 250 , transformDataNeeded = true, onBarClick = () => {} , showPopover = false, popoverContent = '' }) => {
    const transformedData = transformDataNeeded ? transformData(data, dataType) : data;
    // console.log("Transformed Data:", transformedData);

    const dataKeys = getDataKeys(transformedData);
    console.log("Data Keys: ", dataKeys);
    const barSize = transformedData.length <= 10 ? 40 : transformedData.length <= 20 ? 30 : 20;
    console.log("StackedBarChart data: ", data);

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
            <div className="flex flex-row w-full" style={{ minHeight: `${height}px`, height: `${height}px` }}>
                {/* Chart Container */}
                <div className="flex-1 min-w-0">
                    {
                        data && data.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={transformedData}
                                    margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                                >
                                    <XAxis
                                        dataKey="mappedKey"
                                        tickFormatter={formatDateLabel}
                                        stroke="var(--text-secondary)"
                                        fontSize={12}
                                        tickLine={false}
                                        axisLine={false}
                                        textAnchor="end"
                                        height={80}
                                    />
                                    <YAxis
                                        stroke="var(--text-secondary)"
                                        fontSize={12}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <Tooltip content={<CustomTooltip dataType={dataType} />} cursor={{ fill: 'var(--bg-tertiary)' }} />
                                    {dataKeys.map((key, index) => (
                                        <Bar
                                            key={key}
                                            dataKey={key}
                                            stackId="a"
                                            fill={colors[index % colors.length]}
                                            barSize={barSize}
                                            cursor="pointer"
                                            onClick={(barProps, index) => {
                                                // Forward raw Recharts props to parent handler
                                                onBarClick(barProps);
                                            }}
                                        />
                                    ))}
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex justify-center items-center h-full">
                                <p className="text-gray-500">No data available for this range</p>
                            </div>
                        )
                    }
                </div>

                {/* Legend */}
                <div className="w-40 flex items-center justify-center max-h-[220px] overflow-y-auto hide-scrollbar">
                    {renderLegend({ keys: dataKeys })}
                </div>
            </div>
        </Card>
    );
};

export default StackedBarChart;