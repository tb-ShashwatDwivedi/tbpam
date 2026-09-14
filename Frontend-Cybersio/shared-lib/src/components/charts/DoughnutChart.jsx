import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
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

const renderLegend = ({ payload }) => {
    if (!payload) return null;
    return (
        <ul style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            maxHeight: 250,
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
                const fullText = entry.payload?.key || entry.payload?.name || entry.payload?.label || '';
                const displayText = fullText.length > 35 ? fullText.substring(0, 35) + '...' : fullText;
                const doc_count = entry.payload?.doc_count || 0;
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
                        <span className="text-xs text-theme-text-secondary">: {doc_count}</span>
                    </li>
                );
            })}
        </ul>
    );
};
const DoughnutChart = ({ styles={}, title, data = [], colors = COLORS, nested = false, outerData = [], innerData = [], dataKey = "doc_count", height = 250, onPieClick = () => { } , showPopover=false , popoverContent=''}) => {
    // console.log("DoughnutChart data: ", data);

    // Check if data is empty - handle both regular and nested cases
    const isDataEmpty = nested
        ? (!innerData || innerData.length === 0) && (!outerData || outerData.length === 0)
        : (!data || data.length === 0);

    if (isDataEmpty) {
        return (
            <Card fullHeight fullWidth className="flex flex-col min-h-[300px]">
                <h3 className="text-lg font-semibold theme-text-primary mb-4">{title}</h3>
                <div className="flex justify-center items-center h-full">
                    <p className="text-gray-500">No data available for this range</p>
                </div>
            </Card>
        );
    }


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

                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        {nested ? (
                            <>
                                <Pie
                                    cornerRadius={styles?.cornerRadius || "0%"}
                                    data={innerData}
                                    dataKey={dataKey}

                                    cx="50%"
                                    cy="50%"
                                    outerRadius={'60%'}
                                    innerRadius={'40%'}
                                    paddingAngle={styles?.paddingAngle || 2}
                                    stroke="none"
                                >
                                    {innerData.map((entry, index) => (
                                        <Cell key={`cell-inner-${index}`} fill={colors[index % colors.length]} opacity={0.6} />
                                    ))}
                                </Pie>
                                <Pie
                                    cornerRadius={styles?.cornerRadius || "0%"}
                                    data={outerData}
                                    dataKey={dataKey}

                                    cx="50%"
                                    cy="50%"
                                    innerRadius={'70%'}
                                    outerRadius={'90%'}
                                    paddingAngle={styles?.paddingAngle || 2}
                                    stroke="none"
                                >
                                    {outerData.map((entry, index) => (
                                        <Cell key={`cell-outer-${index}`} fill={colors[index % colors.length]} />
                                    ))}
                                </Pie>
                            </>
                        ) : (
                            <Pie
                                cornerRadius={styles?.cornerRadius || "0%"}
                                data={data}
                                dataKey={dataKey}

                                cx="50%"
                                cy="50%"
                                innerRadius={styles?.innerRadius || '60%'}
                                outerRadius={'80%'}
                                paddingAngle={styles?.paddingAngle || 2}
                                stroke="none"
                                onClick={onPieClick}
                            >
                                {data.map((entry, index) => (
                                    <Cell cursor="pointer" key={`cell-${index}`} fill={colors[index % colors.length]} />
                                ))}
                            </Pie>
                        )}
                        <Tooltip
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
                                            <strong> {key}: {doc_count}</strong>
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
                            content={renderLegend}
                        />
                    </PieChart>
                </ResponsiveContainer>
            </div>
        </Card>
    );
};
export default DoughnutChart;