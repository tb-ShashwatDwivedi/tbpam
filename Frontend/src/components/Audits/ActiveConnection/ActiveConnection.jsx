import { Table } from "@tb/cybersio-platform-shared";
import { ActiveConnectionHeaderCells } from "./ActiveConnectionHeaderCells";
import { useState } from "react";

import { patchApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import ConfirmDialog from "../../../utils/delete_table_item";
import toast from "react-hot-toast";

const ActiveConnection = () => {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState("");
  const [username,setUsername] = useState("");
  const [reload, setReload] = useState(0);

  const onDeleteClick = (identifier,username) => {
    setUsername(username);  
    setPendingDelete(identifier);
    setDeleteDialogOpen(true);
  };

  const handleRefresh = () => setReload((prev) => prev + 1);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const payload = [
      { op: "remove", path: `/${pendingDelete}` },
    ];
    try {
      const res = await patchApiData(PAM_BACKEND_API.DELETE_CONNECTION, payload);
      if (res.status === 200) {
        toast.success("Connection deleted successfully");
        setReload((prev) => prev + 1);
      } else {
        toast.error("Could not delete connection");
      }
    } catch (error) {
      console.error("Error deleting connection:", error);
      toast.error("Could not delete connection");
    } finally {
      setDeleteDialogOpen(false);
      setPendingDelete("");
    }
  };

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
            Active Connections
          </h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            View all active connections.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="btn btn-primary inline-flex items-center gap-2 shrink-0"
          aria-label="Refresh"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Connection"
        message={`Do you want to delete connection of ${username}? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setPendingDelete("");
        }}
      />
      <Table
        apiEndpoint={PAM_BACKEND_API.ACTIVE_CONNECTIONS}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={ActiveConnectionHeaderCells(onDeleteClick)}
        refreshTrigger={reload}
        emptyMessage="No active connections"
      />
    </>
  );
};

export default ActiveConnection;
