import { Shield } from "lucide-react";
import { Bar, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,BarChart } from "recharts";
import { Card } from "@tb/cybersio-platform-shared";

const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload || !payload.length) return null;

    return (
      <div className="rounded-lg border px-3 py-2 text-xs shadow-md 
                      bg-white border-gray-200 text-gray-800
                      dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200">
        
        <p className="font-medium mb-1">{label}</p>
  
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center justify-between gap-2">
            <span>{entry.name}</span>
            <span className="font-semibold">{entry.value}</span>
          </div>
        ))}
      </div>
    );
  };

const CommandRiskDistribution = ({ commandCountsByType }) => {
    if (!commandCountsByType) return null;
  
    const normal = commandCountsByType.normal || 0;
    const restricted = commandCountsByType.restricted || 0;
  
    const data = [
      { name: "Normal Commands", value: normal },
      { name: "Restricted Commands", value: restricted },
    ];
  
    const COLORS = ["#10b981", "#f59e0b"]; // emerald / amber

    return (
      <Card className="bg-slate-900/60 border border-slate-700/60 px-4 py-3 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Command Risk Distribution
          </span>
          <Shield className="w-4 h-4 text-slate-500" />
        </div>
  
        <div className="w-full h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} >
              <XAxis
                dataKey="name"
                stroke="#94a3b8"
                tick={{ fontSize: 12 }}
              />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} activeBar={false}>
                {data.map((entry, index) => (
                  <Cell key={index} fill={COLORS[index]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    );
  };
  export default CommandRiskDistribution;