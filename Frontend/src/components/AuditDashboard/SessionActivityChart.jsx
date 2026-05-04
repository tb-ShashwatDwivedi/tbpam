import { Activity } from "lucide-react";
import { CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,LineChart } from "recharts";
import { Card } from "@tb/cybersio-platform-shared";

const SessionActivityChart = ({ buckets }) => {
    if (!Array.isArray(buckets) || buckets.length === 0) {
      return (
        <Card className="bg-slate-900/60 border border-slate-700/60 px-4 py-3">
          <p className="text-sm text-slate-400">No session activity in the last 24 hours.</p>
        </Card>
      );
    }
  
    const formatHour = (iso) => {
      if (!iso) return "";
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };
  
    const chartData = buckets.map((b) => ({
      hourLabel: formatHour(b.hour),
      count: b.count || 0,
    }));
  
    return (
      <Card className="bg-slate-900/60 border border-slate-700/60 px-4 py-3 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Session Activity (Last 24 Hours)
          </span>
          <Activity className="w-4 h-4 text-slate-500" />
        </div>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
              <XAxis
                dataKey="hourLabel"
                tick={{ fontSize: 10, fill: "#9ca3af" }}
                tickMargin={6}
                interval={chartData.length > 8 ? 3 : 1}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#9ca3af" }}
                tickMargin={4}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ stroke: "#1f2937", strokeWidth: 1 }}
                contentStyle={{
                  backgroundColor: "#020617",
                  borderRadius: "0.5rem",
                  border: "1px solid #1f2937",
                  padding: "0.5rem 0.75rem",
                  fontSize: "0.75rem",
                }}
                labelStyle={{ color: "#e5e7eb", marginBottom: 4 }}
              />
              <Line
                type="monotone"
                dataKey="count"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={{ r: 2, strokeWidth: 1, stroke: "#0f172a", fill: "#38bdf8" }}
                activeDot={{ r: 3.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    );
  };
  export default SessionActivityChart;