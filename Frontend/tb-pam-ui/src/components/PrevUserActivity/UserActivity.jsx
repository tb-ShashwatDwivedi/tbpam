import { useState } from "react";
import { UserActivityHeaderCells } from "./UserActivityHeaderCells";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';

const UserActivity = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [searchQuery, setSearchQuery] = useState("")

  return (
    <>
      <div className="text-black dark:text-white text-xl font-medium mb-4">User Activity</div>
      <div className="flex  gap-2 flex-start w-full mb-2">
        <div className="w-80">
          <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search User Activity..." />
        </div>

      </div>
      <Table
        apiEndpoint={PAM_BACKEND_API.NOTIFICATION_ADMIN_EVENTS}
        showColumnSelector={false}
        max={8}
        pagination={true}
        columns={UserActivityHeaderCells(setIsOpen, setSelectedRow)}
        emptyMessage="No active connections"
        searchQuery={searchQuery}
      />
      {/* ✅ Modal */}
      {isOpen && selectedRow && (
        <div className="fixed inset-0 text-black dark:text-white flex items-center justify-center z-50 ">
          <div className="text-black dark:text-white dark:bg-slate-900 border-1 border-slate-200 bg-slate-200 rounded-xl p-6 w-[500px] shadow-xl border-1 border-black dark:border-white shadow-md  ">
            <h2 className="text-lg font-semibold mb-4">Activity Details</h2>
            <div className="space-y-2 text-sm">
              <p><b>Event Type:</b> {selectedRow.event_type}</p>
              <p><b>Message:</b> {selectedRow.message}</p>
              <p><b>Target:</b> {selectedRow.context?.target || "-"}</p>
              <p><b>Action:</b> {selectedRow.context?.action || "-"}</p>
              <p><b>Protocol:</b> {selectedRow.context?.protocol || "-"}</p>
              <p><b>IP:</b> {selectedRow.context?.ip || "-"}</p>
              <p>
                <b>Created At:</b>{" "}
                {new Date(selectedRow.created_at).toLocaleString()}
              </p>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="mt-4 px-4 py-2 bg-gray-800 text-white rounded"
            >
              Close
            </button>
          </div>
        </div>
      )}

    </>
  );
};

export default UserActivity;