import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { WorkBenchAssetsHeaderCells } from "./WorkBenchAssetsHeaderCells";
import { useState } from "react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const WorkBenchAssets = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const accessToken = localStorage.getItem("access_token");

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-right mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
            Workbench Assets
          </h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Assets you are permitted to access
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end">
          <div className="w-80">
            <DebouncedSearchBox
              setSearchQuery={setSearchQuery}
              placeholder="Asset Name..."
            />
          </div>
        </div>
      </div>
      <Table
        apiEndpoint={PAM_BACKEND_API.WORKBENCHASSET}
        responseDataKey="childConnections"
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={WorkBenchAssetsHeaderCells(accessToken)}
        searchQuery={searchQuery}
      />
    </>
  );
};

export default WorkBenchAssets;
