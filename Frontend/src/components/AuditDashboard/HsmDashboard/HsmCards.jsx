import React from "react";
import * as Icons from "lucide-react";
import { object } from "yup";

// 🔹 Icon mapping
const iconMap = {
  credentials: Icons.Key,
  rotation: Icons.RotateCw,
  shield: Icons.Shield,
  danger: Icons.AlertTriangle,
  database: Icons.Database,
  api: Icons.Code,
  service: Icons.Users,
  expiring: Icons.Clock,
  unrotated: Icons.AlertTriangle,
};

// 🔹 Tailwind color mapping
const iconColor = {
  credentials: "text-blue-500",
  rotation: "text-green-500",
  shield: "text-orange-500",
  danger: "text-red-500",
};

const HsmCard = ({
  title,
  value,
  className = "",
  icon = "credentials",
  items = {},
}) => {
  const IconComponent = iconMap[icon] || Icons.HelpCircle;
  const IconColor = iconColor[icon] || "text-gray-500";

  const hasItems = Object.keys(items).length > 0;

  return (
    <div className={`p-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-black dark:text-white shadow-sm w-full ${className}`}>
      
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-slate-200 dark:bg-slate-700">
          <IconComponent size={20} className={IconColor} />
        </div>
        <h3 className="text-sm font-medium">{title}</h3>
      </div>

      {/* Value */}
      {value !== undefined && (
        <div className="text-2xl font-semibold mt-3">{value}</div>
      )}

      {/* Items */}
      {hasItems && (
        <>
          <div className="my-3 border-t border-slate-300 dark:border-slate-600" />

          <div className="space-y-2 text-sm">
            {Object.entries(items).map(([key, value], idx) => (
              <div key={idx} className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  {key}
                </span>
                <span className="font-medium">{value}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default React.memo(HsmCard);