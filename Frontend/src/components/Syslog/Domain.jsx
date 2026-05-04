import React, { useState } from "react";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import ConfirmDialog from "../../utils/delete_table_item";
import { DomainHeaderCells } from "./DomainHeaderCells";

const dummyData = [
  {
    id: 1,
    identifier: "admin",
    workgroup: "Server-1",
    adfqdn: "SSH",
    adipv4:"true",
    domainjoined: "2026-03-19 10:30",
  },
  {
    id: 2,
    identifier: "admin",
    workgroup: "Server-1",
    adfqdn: "SSH",
    adipv4:"true",
    domainjoined: "2026-03-19 10:30",
  },
  {
    id: 3,
    identifier: "admin",
    workgroup: "Server-1",
    adfqdn: "SSH",
    adipv4:"true",
    domainjoined: "2026-03-19 10:30",
  },
  {
    id: 4,
    identifier: "admin",
    workgroup: "Server-1",
    adfqdn: "SSH",
    adipv4:"true",
    domainjoined: "2026-03-19 10:30",
  },
  {
    id: 5,
    identifier: "admin",
    workgroup: "Server-1",
    adfqdn: "SSH",
    adipv4:"true",
    domainjoined: "2026-03-19 10:30",
  },
];

const Domain = () => {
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

  const filteredData = data.filter((item) =>
    Object.values(item)
      .join(" ")
      .toLowerCase()
      .includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white">
            Domain
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Manage Domain Details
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
        columns={DomainHeaderCells(onDeleteClick)}
        pagination
        max={5}
        showColumnSelector={false}
      />
    </>
  );
};

export default Domain;