import { OverviewHeaderCells } from "./OverviewHeaderCells";
import { Table } from "@tb/cybersio-platform-shared"
const Overview = () => {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
          Overview
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400">
          Overview of assets you are permitted to access
        </p>
      </div>

      <Table
        apiEndpoint={"/v1/tbpam/recent-sessions"}
        showColumnSelector={false}
        max={5}
        pagination={true}
        columns={OverviewHeaderCells()}
      />
    </>
  );
};

export default Overview;
