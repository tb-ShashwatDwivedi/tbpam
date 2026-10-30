import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { CommandFilterHeaderCells } from "./CommandACL/CommandFilterHeaderCells.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api.js";
import ConfirmDialog, { handleDeleteRow } from "../../utils/delete_table_item.js";
import CreateEditAclPolicyModal from "./CreateAclPolicies.jsx";
import { postApiData, getApiData, putApiData } from "../../utils/api_new.js";
import toast from "react-hot-toast";
import {
  COMMAND_ELIGIBLE_DEVICE_PARAMS,
  mapWorkbenchConnectionToDeviceOption,
} from "../../utils/requestAccessUtils.js";

const LIMIT = 20;

const defaultFormValues = {
  policy_name: "",
  description: "",
  protocol: "SSH",
  priority: 1,
  default_action: "allow",
  status: "enabled",
  stop_evaluation_on_match: true,
  custom_deny_message: "",
  users: [],
  devices: [],
  command_groups: [],
};

function extractAssetsFromTree(node, result = []) {
  node?.childConnections?.forEach((c) => {
    result.push({
      label:
        c.name ||
        c.connection_name ||
        c.hostname ||
        `Device-${c.identifier}`,
      value: String(c.identifier),
    });
  });
  node?.childConnectionGroups?.forEach((g) => {
    result.push({
      label: g.name || `Group-${g.identifier}`,
      value: String(g.identifier),
    });
    extractAssetsFromTree(g, result);
  });
  return result;
}

function normalizeProtocol(protocol) {
  if (protocol == null) return "SSH";
  const s = typeof protocol === "string" ? protocol.replace(/^"|"$/g, "") : String(protocol);
  return s || "SSH";
}

function toDeviceIdentifiers(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((d) => {
    if (typeof d === "object" && d != null) {
      if (d.connection_id !== undefined) return d.connection_id;
      if (d.identifier !== undefined) return d.identifier;
    }
    return d;
  });
}

const AclPolicies = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editPolicyData, setEditPolicyData] = useState(null);
  const [reload, setReload] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [formValues, setFormValues] = useState(defaultFormValues);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userOptions, setUserOptions] = useState([]);
  const [userPage, setUserPage] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(1);

  const [commandGroupOptions, setCommandGroupOptions] = useState([]);
  const [commandGroupPage, setCommandGroupPage] = useState(0);
  const [commandGroupTotalPages, setCommandGroupTotalPages] = useState(1);
  const [loadingCommandGroups, setLoadingCommandGroups] = useState(false);
  const [commandGroupSearch, setCommandGroupSearch] = useState("");

  const [allDeviceOptions, setAllDeviceOptions] = useState([]);
  const [deviceOptions, setDeviceOptions] = useState([]);
  const [devicePage, setDevicePage] = useState(0);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [deviceSearch, setDeviceSearch] = useState("");

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState({ id: null, name: "" });

  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name });
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (!pendingDelete.id) return;
    handleDeleteRow(pendingDelete.id, PAM_BACKEND_API.DELETE_ACL_POLICY(pendingDelete.id), {
      successMessage: "Command ACL deleted successfully",
      errorMessage: "Could not delete command ACL",
      onSuccess: () => setReload((p) => !p),
    });
    setDeleteDialogOpen(false);
    setPendingDelete({ id: null, name: "" });
  };

  const handleCreateClick = () => {
    setFormValues(defaultFormValues);
    setIsEdit(false);
    setIsOpen(true);
  };

  // ─── Fetch helpers ────────────────────────────────────────────────────────

  const fetchCommandGroups = async (pageNo = 0, searchText = "") => {
    if (loadingCommandGroups) return;
    setLoadingCommandGroups(true);
    try {
      const url = `${PAM_BACKEND_API.COMMAND_GROUPS}?page=${pageNo}&limit=${LIMIT}&search=${encodeURIComponent(searchText)}`;
      const res = await getApiData(url);
      const data = res?.data ?? [];
      const list = Array.isArray(data) ? data : [];
      const mapped = list.map((g) => ({
        label: g.group_name ?? g.name ?? String(g.id),
        value: g.group_name ?? String(g.id),
      }));
      setCommandGroupOptions((prev) => (pageNo === 0 ? mapped : [...prev, ...mapped]));
      setCommandGroupPage(pageNo);
      const pagination = res?.pagination ?? {};
      setCommandGroupTotalPages(pagination.totalPages ?? 1);
    } catch {
      setCommandGroupOptions((prev) => (pageNo === 0 ? [] : prev));
      setCommandGroupTotalPages(1);
    } finally {
      setLoadingCommandGroups(false);
    }
  };

  const fetchDevices = async () => {
    setLoadingDevices(true);
    try {
      const res = await getApiData(
        PAM_BACKEND_API.WORKBENCH_ASSETS(0, 5000, "", COMMAND_ELIGIBLE_DEVICE_PARAMS),
      );
      const connections = res?.data?.childConnections ?? [];
      const mapped = connections.map(mapWorkbenchConnectionToDeviceOption);
      setAllDeviceOptions(mapped);
    } finally {
      setLoadingDevices(false);
    }
  };

  const fetchUsers = async (pageNo = 0, searchText = "") => {
    if (loadingUsers) return;
    setLoadingUsers(true);
    try {
      const url = PAM_BACKEND_API.SEARCH_USERS(pageNo, LIMIT, searchText);
      const res = await getApiData(url);
      const data = res?.data ?? [];
      const list = Array.isArray(data) ? data : (data?.data ?? []);
      const mapped = list.map((u) => ({
        label: u.full_name ?? u.username ?? u.name ?? String(u.id),
        value: u.username ?? String(u.id),
      }));
      setUserOptions((prev) => (pageNo === 0 ? mapped : [...prev, ...mapped]));
      setUserPage(pageNo);
      const pagination = res?.pagination ?? {};
      setUserTotalPages(pagination.totalPages ?? 1);
    } catch {
      setUserOptions((prev) => (pageNo === 0 ? [] : prev));
      setUserTotalPages(1);
    } finally {
      setLoadingUsers(false);
    }
  };

  // ─── Initial load ─────────────────────────────────────────────────────────

  useEffect(() => {
    fetchUsers(0, "");
    fetchCommandGroups(0, "");
    fetchDevices();
  }, []);

  useEffect(() => {
    if (isOpen) fetchDevices();
  }, [isOpen]);

  // ─── Debounced searches ───────────────────────────────────────────────────

  useEffect(() => {
    const t = setTimeout(() => fetchCommandGroups(0, commandGroupSearch), 400);
    return () => clearTimeout(t);
  }, [commandGroupSearch]);

  useEffect(() => {
    const t = setTimeout(() => fetchUsers(0, userSearch), 400);
    return () => clearTimeout(t);
  }, [userSearch]);

  // ─── Device filtering & pagination ───────────────────────────────────────

  // Single source of truth: the filtered list derived from allDeviceOptions + search
  const filteredDevices = useMemo(() => {
    if (!deviceSearch) return allDeviceOptions;
    const lower = deviceSearch.toLowerCase();
    return allDeviceOptions.filter((a) => a.label.toLowerCase().includes(lower));
  }, [deviceSearch, allDeviceOptions]);

  // Reset visible slice whenever the filtered list changes (new search or data load)
  useEffect(() => {
    setDeviceOptions(filteredDevices.slice(0, LIMIT));
    setDevicePage(0);
  }, [filteredDevices]);

  // ✅ FIX: wrap in useCallback so it always closes over the latest
  //    devicePage and filteredDevices values.
  const loadMoreDevices = useCallback(() => {
    const nextPage = devicePage + 1;
    const start = nextPage * LIMIT;
    const nextChunk = filteredDevices.slice(start, start + LIMIT);
    if (nextChunk.length === 0) return;           // nothing to add
    setDeviceOptions((prev) => [...prev, ...nextChunk]);
    setDevicePage(nextPage);
  }, [devicePage, filteredDevices]);

  const hasMoreDevices = (devicePage + 1) * LIMIT < filteredDevices.length;

  // ─── Edit form population ─────────────────────────────────────────────────

// AFTER — also includes all fetched device options as a fallback
const deviceIdToName = useMemo(() => {
  const map = {};

  // 1. Seed from allDeviceOptions (always available, survives search/load-more)
  allDeviceOptions.forEach((d) => {
    map[d.value] = d.label;
  });

  // 2. Overwrite with richer names from editPolicyData if present
  (editPolicyData?.devices || []).forEach((d) => {
    if (d?.connection_id != null) {
      map[String(d.connection_id)] = d.connection_name || `Device-${d.connection_id}`;
    }
  });

  return map;
}, [allDeviceOptions, editPolicyData]);

  useEffect(() => {
    if (!isEdit || !isOpen || !editPolicyData) return;
    const d = editPolicyData;
    const statusVal = d.status;
    const status =
      typeof statusVal === "boolean"
        ? statusVal
          ? "enabled"
          : "disabled"
        : statusVal === "enabled" || statusVal === "disabled"
          ? statusVal
          : "enabled";
    setFormValues({
      policy_name: d.policy_name ?? "",
      description: d.description ?? "",
      protocol: normalizeProtocol(d.protocol),
      priority: d.priority ?? 1,
      default_action: d.default_action ?? "allow",
      status,
      stop_evaluation_on_match: d.stop_evaluation_on_match ?? true,
      custom_deny_message: d.custom_deny_message ?? "",
      users: Array.isArray(d.users) ? d.users : [],
      devices: (() => {
        const ids = toDeviceIdentifiers(d.devices);
        if (!allDeviceOptions.length) return ids;
        return ids.filter((id) =>
          allDeviceOptions.some((opt) => opt.value === String(id)),
        );
      })(),
      command_groups: Array.isArray(d.command_groups) ? d.command_groups : [],
    });
  }, [isEdit, isOpen, editPolicyData, allDeviceOptions]);

  // ─── Submit ───────────────────────────────────────────────────────────────

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});
    try {
      const payload = {
        policy_name: formValues.policy_name?.trim() ?? "",
        description: formValues.description?.trim() ?? "",
        protocol: formValues.protocol ?? "SSH",
        priority: Number(formValues.priority) ?? 1,
        default_action: formValues.default_action ?? "allow",
        status: formValues.status === "enabled",
        stop_evaluation_on_match: Boolean(formValues.stop_evaluation_on_match),
        custom_deny_message: formValues.custom_deny_message?.trim() ?? "",
        users: Array.isArray(formValues.users) ? formValues.users : [],
        devices: toDeviceIdentifiers(formValues.devices).filter((id) =>
          allDeviceOptions.some((opt) => opt.value === String(id)),
        ),
        command_groups: Array.isArray(formValues.command_groups) ? formValues.command_groups : [],
      };

      const api = isEdit
        ? PAM_BACKEND_API.UPDATE_ACL_POLICY(editId)
        : PAM_BACKEND_API.CREATE_ACL_POLICY;

      !isEdit ? await postApiData(api, payload) : await putApiData(api, payload);

      toast.success(isEdit ? "ACL Policy updated successfully" : "ACL Policy created successfully");
      setIsOpen(false);
      setIsEdit(false);
      setReload((p) => !p);
    } catch (err) {
      const data = err?.response?.data;
      const apiMessage =
        typeof data?.message === "string"
          ? data.message
          : Array.isArray(data?.message?.errors) && data.message.errors[0]
            ? data.message.errors[0]
            : null;
      toast.error(apiMessage || "Save failed");
    } finally {
      setLoading(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div className="w-full lg:w-1/3">
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
            ACL Policies
          </h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Manage access control policies
          </p>
        </div>
        <div className="flex flex-row gap-2 w-full lg:w-2/3 justify-end items-center">
          <div className="w-80">
            <DebouncedSearchBox
              setSearchQuery={setSearchQuery}
              placeholder="Search ACL Policies..."
            />
          </div>
          <button className="table-buttons" onClick={handleCreateClick}>
            Create
          </button>
        </div>
      </div>

      {isOpen && (
        <CreateEditAclPolicyModal
          isOpen={isOpen}
          setIsOpen={(open) => {
            setIsOpen(open);
            if (!open) setEditPolicyData(null);
          }}
          isEdit={isEdit}
          setIsEdit={setIsEdit}
          formValues={formValues}
          setFormValues={setFormValues}
          errors={errors}
          handleSubmit={handleSubmit}
          loading={loading}
          userOptions={userOptions}
          loadingUsers={loadingUsers}
          hasMoreUsers={userPage + 1 < userTotalPages}
          onUserSearch={setUserSearch}
          onLoadMoreUsers={() => fetchUsers(userPage + 1, userSearch)}
          deviceOptions={deviceOptions}
          loadingDevices={loadingDevices}
          hasMoreDevices={hasMoreDevices}
          onDeviceSearch={setDeviceSearch}
          onLoadMoreDevices={loadMoreDevices}
          deviceIdToName={deviceIdToName}
          commandGroupOptions={commandGroupOptions}
          loadingCommandGroups={loadingCommandGroups}
          hasMoreCommandGroups={commandGroupPage + 1 < commandGroupTotalPages}
          onCommandGroupSearch={setCommandGroupSearch}
          onLoadMoreCommandGroups={() =>
            fetchCommandGroups(commandGroupPage + 1, commandGroupSearch)
          }
        />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteDialogOpen(false)}
        title="Delete Command ACL"
        message={`Delete ${pendingDelete?.name}?`}
      />

      <Table
        apiEndpoint={PAM_BACKEND_API.COMMAND_ACL_POLICIES}
        showColumnSelector={false}
        max={10}
        pagination
        columns={CommandFilterHeaderCells(
          setIsEdit,
          setEditId,
          setEditPolicyData,
          setIsOpen,
          onDeleteClick
        )}
        refreshTrigger={reload}
        searchQuery={searchQuery}
      />
    </>
  );
};

export default AclPolicies;