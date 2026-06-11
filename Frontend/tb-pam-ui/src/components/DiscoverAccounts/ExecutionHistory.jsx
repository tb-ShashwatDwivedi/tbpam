import React, { useState } from "react";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { ExecutionHistoryHeaderCells } from "./ExecutionHistoryHeaderCells";

const ExecutionHistory = () => {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white">
            Execution History
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Manage Execution History
          </p>
        </div>

        <div className="w-80">
          <DebouncedSearchBox
            setSearchQuery={setSearchQuery}
            placeholder="Search..."
          />
        </div>
      </div>

      <Table
        apiEndpoint={PAM_BACKEND_API.EXECUTION_HISTORY}
        columns={ExecutionHistoryHeaderCells()}
        pagination={true}
        max={10}
        searchQuery={searchQuery}
        showColumnSelector={false}
        emptyMessage="No execution history found"
      />
    </>
  );
};

export default ExecutionHistory;