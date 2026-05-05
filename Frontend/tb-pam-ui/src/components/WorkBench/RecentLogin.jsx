import { Table } from '@tb/cybersio-platform-shared';
import { RecentLoginHeaderCells } from './RecentLoginHeaderCells';

const RecentLogin = () => {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
          Recent Logins
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400">
          Recent login activity
        </p>
      </div>

      <Table
        apiEndpoint={"/v1/tbpam/recent-login"}
        showColumnSelector={false}
        max={5}
        pagination={true}
        columns={RecentLoginHeaderCells()}
      />
    </>
  );
};

export default RecentLogin;


