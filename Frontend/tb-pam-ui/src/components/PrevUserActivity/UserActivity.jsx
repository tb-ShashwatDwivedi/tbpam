import { useState } from "react";
import { UserActivityHeaderCells } from "./UserActivityHeaderCells";
import UserActivityDetailModal from "./UserActivityDetailModal";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";

const UserActivity = () => {
  const [selectedRow, setSelectedRow] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handleView = (row) => setSelectedRow(row);
  const handleClose = () => setSelectedRow(null);

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
            User Activity
          </h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Review admin actions and field-level changes
          </p>
        </div>
      </div>

      <div className="mb-4 max-w-md">
        <DebouncedSearchBox
          setSearchQuery={setSearchQuery}
          placeholder="Search by user, action, or target..."
        />
      </div>

      <Table
        apiEndpoint={PAM_BACKEND_API.NOTIFICATION_ADMIN_EVENTS}
        showColumnSelector={false}
        max={8}
        pagination={true}
        columns={UserActivityHeaderCells(handleView)}
        emptyMessage="No user activity found"
        searchQuery={searchQuery}
      />

      <UserActivityDetailModal
        isOpen={Boolean(selectedRow)}
        onClose={handleClose}
        activity={selectedRow}
      />
    </>
  );
};

export default UserActivity;
