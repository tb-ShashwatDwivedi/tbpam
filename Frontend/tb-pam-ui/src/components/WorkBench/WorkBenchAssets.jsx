import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { WorkBenchAssetsHeaderCells } from "./WorkBenchAssetsHeaderCells";
import { useState } from "react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

/**
 * Asset Connections must list every asset the signed-in user is permitted to
 * access — not just the ones sitting at the top level of the connection tree.
 *
 * The legacy /tree proxy only returned the root children of the Guacamole
 * tree, so any asset an administrator had placed inside a connection group
 * (or granted through a group) never reached this page. The DB-backed listing
 * is flat and permission-aware: it matches assets with a Guacamole READ grant
 * for the user directly or through one of their groups.
 */
const USER_SCOPED_ASSET_PARAMS = { user_scoped: true };

const WorkBenchAssets = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const accessToken = localStorage.getItem("pam_token");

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
        apiEndpoint={PAM_BACKEND_API.WORKBENCH}
        responseDataKey="childConnections"
        extraParams={USER_SCOPED_ASSET_PARAMS}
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
