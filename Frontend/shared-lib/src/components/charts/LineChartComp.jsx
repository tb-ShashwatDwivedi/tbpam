import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card from "../Common/Card";
import InfoPopover from "../reusables/InfoPopover";

const COLORS = [
  '#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#8dd1e1', '#a4de6c', '#d0ed57', '#d8854f', '#888888', '#b8860b'
];

function formatDateLabel(dateString) {
  const date = new Date(dateString);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function transformData(data, dataType) {
  if (!Array.isArray(data) || data.length === 0) return [];

  if (dataType === 'keyAsStringOutBuckets') {
    const dateSet = new Set();
    const bucketKeysSet = new Set();

    data.forEach(item => {
      dateSet.add(item.key_as_string ? item.key_as_string : item.key);
      if (item.count?.buckets) {
        item.count.buckets.forEach(bucket => {
          bucketKeysSet.add(bucket.key);
        });
      }
    });

    const dates = Array.from(dateSet).sort();
    const bucketKeys = Array.from(bucketKeysSet);

    const rechartsData = dates.map(date => {
      const entry = { date };
      const item = data.find(i => i.key_as_string === date) || data.find(i => i.key === date);

      if (bucketKeys.length > 0) {
        bucketKeys.forEach(bucketKey => {
          const bucket = item?.count?.buckets?.find(b => b.key === bucketKey);
          entry[bucketKey] = bucket ? bucket.doc_count : 0;
        });
      } else {
        entry.doc_count = item?.doc_count || 0;
      }
      return entry;
    });

    return rechartsData;
  } else if (dataType === 'simpleOneLiner') {
    return data.map(item => ({
      date: item.key_as_string,
      doc_count: item.doc_count
    }));
  } else {
    const dateSet = new Set();
    data.forEach(category => {
      category.count?.buckets?.forEach(bucket => {
        dateSet.add(bucket.key_as_string);
      });
    });
    const dates = Array.from(dateSet).sort();

    return dates.map(date => {
      const row = { date };
      data.forEach(category => {
        const bucket = category.count?.buckets?.find(b => b.key_as_string === date);
        row[category.key] = bucket ? bucket.doc_count : 0;
      });
      return row;
    });
  }
}

function getLineKeys(originalData, dataType) {
  if (dataType === 'keyAsStringOutBuckets') {
    const bucketKeysSet = new Set();
    originalData?.forEach(item => {
      item.count?.buckets?.forEach(bucket => bucketKeysSet.add(bucket.key));
    });
    const keys = Array.from(bucketKeysSet);
    return keys.length > 0 ? keys : ['doc_count'];
  }
  if (Array.isArray(originalData) && originalData.length > 0 && originalData[0].count && originalData[0].count.buckets) {
    return originalData.map(d => d.key);
  }
  return ['doc_count'];
}

function renderLegend(keys) {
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
}

const LineChartComp = ({ title, data = [], xAxisDataKey = 'date', dataType = '', height = 300 , onLineClick = () => {} , showPopover = false, popoverContent = '' }) => {
  const chartData = transformData(data, dataType);
  const keys = getLineKeys(data, dataType);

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
        <div className="flex-1 min-w-0">
          {
            data && data.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <XAxis
                    dataKey={xAxisDataKey}
                    tickFormatter={formatDateLabel}
                    interval="preserveStartEnd"
                    minTickGap={20}
                    stroke="var(--text-secondary)"
                    fontSize={12}
                  />
                  <YAxis stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip
                    labelFormatter={formatDateLabel}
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
                  {keys.map((key, idx) => (
                    <Line key={key} type="monotone" dataKey={key} stroke={COLORS[idx % COLORS.length]} activeDot={{
                      r: 6,
                      cursor: 'pointer',
                      onClick: (event, payload) => onLineClick(payload) 
                    }} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex justify-center items-center h-full">
                <p className="text-gray-500">No data available for this range</p>
              </div>
            )
          }

        </div>
        <div className="w-40 flex items-center justify-center max-h-[220px] overflow-y-auto hide-scrollbar">
          {keys.length > 0 && renderLegend(keys)}
        </div>
      </div>
    </Card>
  );
};

export default LineChartComp;


