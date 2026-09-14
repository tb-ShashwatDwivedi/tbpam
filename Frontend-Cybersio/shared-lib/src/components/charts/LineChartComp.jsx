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

function renderLegend(keys, compact = false) {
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
          <span style={{ fontSize: compact ? 10 : 12, marginLeft: 8 }}>{key}</span>
        </li>
      ))}
    </ul>
  );
}

const LineChartComp = ({
  title,
  data = [],
  xAxisDataKey = 'date',
  dataType = '',
  height = 300,
  onLineClick = () => { },
  showPopover = false,
  popoverContent = '', compact = false,
  xAxisTickFormatter,
  tooltipLabelFormatter,
}) => {
  const chartData = transformData(data, dataType);
  const keys = getLineKeys(data, dataType);
  const axisFontSize = compact ? 10 : 12;
  const tooltipFontSize = compact ? '12px' : '14px';
  const titleClassName = compact ? "text-base font-semibold theme-text-primary" : "text-lg font-semibold theme-text-primary";
  const minHeightClassName = compact ? "flex flex-col min-h-[220px]" : "flex flex-col min-h-[300px]";
  const useInlineLegend = compact && keys.length <= 1;
  const chartMargin = compact
    ? { top: 4, right: 8, left: 0, bottom: 0 }
    : { top: 5, right: 30, left: 20, bottom: 5 };
  const resolvedXAxisTickFormatter = xAxisTickFormatter || formatDateLabel;
  const resolvedTooltipLabelFormatter = tooltipLabelFormatter || formatDateLabel;

  return (
    <Card fullHeight fullWidth className={minHeightClassName}>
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
      {useInlineLegend && keys.length > 0 ? (
        <div className="mb-2 flex items-center gap-2 text-[11px] theme-text-secondary">
          <span
            style={{
              display: 'inline-block',
              width: 10,
              height: 10,
              borderRadius: '50%',
              backgroundColor: COLORS[0],
            }}
          />
          <span className="truncate">{keys[0]}</span>
        </div>
      ) : null}
      <div className="flex flex-row w-full" style={{ minHeight: `${height}px`, height: `${height}px` }}>
        <div className="flex-1 min-w-0">
          {
            data && data.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={chartMargin}>
                  <XAxis
                    dataKey={xAxisDataKey}
                    tickFormatter={resolvedXAxisTickFormatter}
                    interval="preserveStartEnd"
                    minTickGap={20}
                    stroke="var(--text-secondary)"
                    fontSize={axisFontSize}
                  />
                  <YAxis stroke="var(--text-secondary)" fontSize={axisFontSize} />
                  <Tooltip
                    labelFormatter={resolvedTooltipLabelFormatter}
                    formatter={(value, name) => [value, String(name).replace(/\s*\(\d+\)$/, '')]}
                    wrapperStyle={{ zIndex: 9999 }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      color: 'rgba(0, 0, 0, 0.9)',
                      border: '1px solid #333',
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                      fontSize: tooltipFontSize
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
        {!useInlineLegend ? (
          <div className={`${compact ? "w-28" : "w-40"} flex items-center justify-center max-h-[220px] overflow-y-auto hide-scrollbar`}>
            {keys.length > 0 && renderLegend(keys, compact)}
          </div>
        ) : null}
      </div>
    </Card>
  );
};

export default LineChartComp;


