import React, { useState } from "react";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import ConfirmDialog from "../../utils/delete_table_item";
import { AccountDiscoverHeaderCells } from "./AccountDiscoverHeaderCells";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const dummyData = [
  {
    id: 1,
    account: "admin",
    asset: "Server-1",
    address: "192.168.1.10",
    login: "SSH",
    date: "2026-03-19 10:30",
    login_state: "Success",
  },
  {
    id: 2,
    account: "root",
    asset: "DB-Server",
    address: "192.168.1.22",
    login: "SSH",
    date: "2026-03-19 11:00",
    login_state: "Failed",
  },
  {
    id: 3,
    account: "ubuntu",
    asset: "App-Node",
    address: "10.0.0.5",
    login: "Terminal",
    date: "2026-03-19 11:20",
    login_state: "Success",
  },
  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },
  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },  {
    id: 4,
    account: "ec2-user",
    asset: "AWS-Instance",
    address: "54.23.11.90",
    login: "SSH",
    date: "2026-03-19 12:10",
    login_state: "Failed",
  },
  {
    id: 5,
    account: "tester",
    asset: "QA-Server",
    address: "172.16.0.12",
    login: "RDP",
    date: "2026-03-19 12:45",
    login_state: "Success",
  },
];

const AccountDiscover = () => {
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
      .includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white">
            Discover Accounts
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Manage Accounts Details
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
        apiEndpoint={PAM_BACKEND_API.DISCOVER_ACCOUNTS}
        searchQuery={searchQuery}
        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={AccountDiscoverHeaderCells(onDeleteClick)}
      />
    </>
  );
};

export default AccountDiscover;