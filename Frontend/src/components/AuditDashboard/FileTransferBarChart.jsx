import React from "react";
import {RotatedBarChart} from "@tb/cybersio-platform-shared";
import { Loader } from "@tb/cybersio-platform-shared";''
import { useDashboard } from "../../context/DashboardContext";

export default function FileTransferBarChart() {
  const { fileTransferData, loading } = useDashboard();

  if (loading) {
    return <Loader />;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
      <div style={{ height: 200 }}>
        <RotatedBarChart
          title="File Uploads"
          data={fileTransferData.uploads}
          xAxisKey="key"
          yAxisKey="doc_count"
          color="#4F9CFF"
          key="uploads"
        />
      </div>
      <div style={{ height: 200 }}>
        <RotatedBarChart
          title="File Downloads"
          data={fileTransferData.downloads}
          xAxisKey="key"
          yAxisKey="doc_count"
          color="#22c55e"
          key="downloads"
        />
      </div>
    </div>
  );
}

