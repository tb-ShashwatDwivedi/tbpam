import React, { useState } from "react";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import ConfirmDialog from "../../utils/delete_table_item";
import { ExecutionHistoryHeaderCells } from "./ExecutionHistoryHeaderCells";

const dummyData = [
  {
    id: 1,
    task: "admin",
    triggerMode: "Server-1",
    dateStart: "2026-03-19",
    dateFinnished: "2026-03-19",
    status: "Success",
  },
  {
    id: 2,
    task: "admin",
    triggerMode: "Server-1",
    dateStart: "2026-03-19",
    dateFinnished: "2026-03-19",
    status: "Success",
  },
  {
    id: 3,
    task: "admin",
    triggerMode: "Server-1",
    dateStart: "2026-03-19",
    dateFinnished: "2026-03-19",
    status: "Success",
  },
  {
    id: 4,
    task: "admin",
    triggerMode: "Server-1",
    dateStart: "2026-03-19",
    dateFinnished: "2026-03-19",
    status: "Success",
  },
  {
    id: 5,
    task: "admin",
    triggerMode: "Server-1",
    dateStart: "2026-03-19",
    dateFinnished: "2026-03-19",
    status: "Success",
  },
];

const ExecutionHistory = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [data, setData] = useState(dummyData);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const onDeleteClick = (id) => {
    setPendingDelete(id);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    setData((prev) => prev.filter((item) => item.id !== pendingDelete));
    setDeleteDialogOpen(false);
    setPendingDelete(null);
  };

  // 🔍 search filter
  const filteredData = data.filter((item) =>
    Object.values(item)
      .join(" ")
      .toLowerCase()
      .includes(searchQuery
        .toLowerCase())
  );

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

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Record"
        message="Are you sure you want to delete?"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteDialogOpen(false)}
      />

      <Table
        data={filteredData}   // ✅ using local data instead of API
        columns={ExecutionHistoryHeaderCells(onDeleteClick)}
        pagination
        max={5}
        showColumnSelector={false}
      />
    </>
  );
};

export default ExecutionHistory;