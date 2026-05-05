import { PieChart, Pie, Cell, Legend, Tooltip, ResponsiveContainer } from "recharts";

const COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff8042", "#00C49F", "#FFBB28", "#FF4444"];

const renderLegend = ({ payload }) => {
  if (!payload) return null;
  return (
    <ul
      style={{
        listStyle: "none",
        margin: 0,
        padding: 0,
        maxHeight: 250,
        overflowY: "auto",
      }}
      className="hide-scrollbar"
    >
      {payload.map((entry, index) => {
        const fullText = entry.payload?.key || entry.payload?.name || "";
        const displayText =
          fullText.length > 20 ? fullText.substring(0, 20) + "..." : fullText;

        return (
          <li
            key={`item-${index}`}
            className="flex items-center mb-2"
          >
            <span
              className="inline-block w-3 h-3 rounded-full mr-2"
              style={{ backgroundColor: entry.color }}
            />
            <span
              className="text-xs ml-2"
              style={{ cursor: fullText.length > 20 ? "help" : "default" }}
              title={fullText.length > 20 ? fullText : ""}
            >
              {displayText}
            </span>
          </li>
        );
      })}
    </ul>
  );
};

// Hide scrollbar globally
if (typeof window !== "undefined") {
  const style = document.createElement("style");
  style.innerHTML = `
    .hide-scrollbar::-webkit-scrollbar { display: none; }
    .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
  `;
  document.head.appendChild(style);
}

export default function DoughnutChart({
  title,
  data = [],
  nested = false,
  outerData = [],
  innerData = [],
}) {
  return (
    <div className="h-[300px] w-full">
      <h2 className="text-sm font-semibold mb-2">{title}</h2>
      <ResponsiveContainer width="100%" height="100%">
        {nested ? (
          <PieChart>
            <Pie
              data={innerData}
              cx="50%"
              cy="50%"
              innerRadius={40}
              outerRadius={60}
              paddingAngle={2}
              dataKey="doc_count"
              stroke="none"
            >
              {innerData.map((entry, index) => (
                <Cell
                  key={`cell-inner-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>
            <Pie
              data={outerData}
              cx="50%"
              cy="50%"
              innerRadius={65}
              outerRadius={80}
              paddingAngle={2}
              dataKey="doc_count"
              stroke="none"
            >
              {outerData.map((entry, index) => (
                <Cell
                  key={`cell-outer-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>
            <Legend
              verticalAlign="middle"
              align="right"
              layout="vertical"
              iconType="circle"
              content={renderLegend}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload?.length) {
                  const { key, doc_count } = payload[0].payload;
                  return (
                    <div className="bg-gray-900 text-white text-sm rounded-lg px-3 py-2">
                      <strong>{key}</strong>: {doc_count}
                    </div>
                  );
                }
                return null;
              }}
            />
          </PieChart>
        ) : (
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={80}
              paddingAngle={2}
              dataKey="doc_count"
              stroke="none"
            >
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>
            <Legend
              verticalAlign="middle"
              align="right"
              layout="vertical"
              iconType="circle"
              content={renderLegend}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload?.length) {
                  const { key, doc_count } = payload[0].payload;
                  return (
                    <div className="bg-gray-900 text-white text-sm rounded-lg px-3 py-2">
                      <strong>{key}</strong>: {doc_count}
                    </div>
                  );
                }
                return null;
              }}
            />
          </PieChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
