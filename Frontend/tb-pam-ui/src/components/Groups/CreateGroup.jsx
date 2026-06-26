import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Modal,
  FormInput,
  FormMultiSelect,
  Loader,
} from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { getApiData, postApiData, patchApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { validateCreateGroupForm } from "../../validations/createGroupValidation";
import SystemActionsSelector from "./SystemActionsSelector";

const LIMIT = 20;

const sanitizeLeadingLetterOnly = (value) => {
  if (!value) return value;
  return value.replace(/^[^a-zA-Z]+/, "");
};

const getFirstLastLetterError = (value, fieldLabel) => {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return null;
  if (!/^[a-zA-Z]/.test(trimmed)) {
    return `${fieldLabel} must start with a letter`;
  }
  if (!/[a-zA-Z]$/.test(trimmed)) {
    return `${fieldLabel} cannot end with a number or special character`;
  }
  return null;
};

const CreateGroup = ({
  isOpen,
  setIsOpen,
  setEditGroup,
  onSuccess,
  onClose,
  editGroup,
  groupDetails,
  isLoading = false,
}) => {
  const [processing, setProcessing] = useState(false);
  const [errors, setErrors] = useState({});

  const [connectionOptions, setConnectionOptions] = useState([]);
  const [connectionSearch, setConnectionSearch] = useState("");
  const [connectionPage, setConnectionPage] = useState(0);
  const [connectionTotalPages, setConnectionTotalPages] = useState(1);
  const [loadingConnections, setLoadingConnections] = useState(false);

  const [groupOptions, setGroupOptions] = useState([]);
  const [groupSearch, setGroupSearch] = useState("");
  const [groupPage, setGroupPage] = useState(0);
  const [groupTotalPages, setGroupTotalPages] = useState(1);
  const [loadingGroups, setLoadingGroups] = useState(false);

  const [userOptions, setUserOptions] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [formValues, setFormValues] = useState({
    name: "",
    systemPermissions: [],
    connectionPermissions: [],
    memberGroups: [],
    memberUsers: [],
  });

  const connectionLoadMoreRef = useRef(() => {});
  const groupLoadMoreRef = useRef(() => {});
  const userLoadMoreRef = useRef(() => {});

  /* ---------------- FETCH CONNECTIONS (paginated + search) ---------------- */
  const fetchConnections = async (pageNo = 0, searchText = "") => {
    if (loadingConnections) return;
    setLoadingConnections(true);
    try {
      const url = PAM_BACKEND_API.SEARCH_CONNECTIONS(pageNo, LIMIT, searchText);
      const res = await getApiData(url);
      const data = res?.data ?? [];
      const list = Array.isArray(data) ? data : Object.values(data || {});
      const mapped = (list || []).map((c) => ({
        label: c.name ?? String(c.identifier ?? ""),
        value: String(c.identifier ?? ""),
      }));
      setConnectionOptions((prev) => (pageNo === 0 ? mapped : [...prev, ...mapped]));
      setConnectionPage(pageNo);
      const pagination = res?.pagination ?? {};
      setConnectionTotalPages(Math.max(pagination.totalPages ?? 1, 1));
    } catch {
      setConnectionOptions((prev) => (pageNo === 0 ? [] : prev));
      setConnectionTotalPages(1);
    } finally {
      setLoadingConnections(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchConnections(0, "");
    setConnectionSearch("");
    setConnectionPage(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => fetchConnections(0, connectionSearch), 400);
    return () => clearTimeout(t);
  }, [connectionSearch, isOpen]);

  const connectionOptionsWithSelected = useMemo(() => {
    const selected = formValues.connectionPermissions || [];
    const missing = selected.filter(
      (s) => !connectionOptions.some((o) => String(o.value) === String(s.value))
    );
    return [...missing, ...connectionOptions];
  }, [formValues.connectionPermissions, connectionOptions]);

  const hasMoreConnections = connectionPage + 1 < connectionTotalPages;
  connectionLoadMoreRef.current = () => {
    if (!loadingConnections && hasMoreConnections) {
      fetchConnections(connectionPage + 1, connectionSearch);
    }
  };

  /* ---------------- FETCH GROUPS (paginated + search) ---------------- */
  const fetchGroups = async (pageNo = 0, searchText = "") => {
    if (loadingGroups) return;
    setLoadingGroups(true);
    try {
      const url = PAM_BACKEND_API.SEARCH_GROUPS(pageNo, LIMIT, searchText);
      const res = await getApiData(url);
      const data = res?.data ?? [];
      const list = Array.isArray(data) ? data : Object.values(data || {});
      const mapped = (list || []).map((g) => ({
        label: g.identifier ?? g.name ?? String(g.id ?? ""),
        value: g.identifier ?? String(g.id ?? ""),
      }));
      setGroupOptions((prev) => (pageNo === 0 ? mapped : [...prev, ...mapped]));
      setGroupPage(pageNo);
      const pagination = res?.pagination ?? {};
      setGroupTotalPages(pagination.totalPages ?? 1);
    } catch {
      setGroupOptions((prev) => (pageNo === 0 ? [] : prev));
      setGroupTotalPages(1);
    } finally {
      setLoadingGroups(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchGroups(0, "");
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => fetchGroups(0, groupSearch), 400);
    return () => clearTimeout(t);
  }, [groupSearch, isOpen]);

  groupLoadMoreRef.current = () => {
    if (!loadingGroups && groupPage + 1 < groupTotalPages) {
      fetchGroups(groupPage + 1, groupSearch);
    }
  };

  /* ---------------- FETCH USERS (paginated + search) ---------------- */
  const fetchUsers = async (pageNo = 0, searchText = "") => {
    if (loadingUsers) return;
    setLoadingUsers(true);
    try {
      const url = PAM_BACKEND_API.SEARCH_USERS(pageNo, LIMIT, searchText);
      const res = await getApiData(url);
      const data = res?.data ?? [];
      const list = Array.isArray(data) ? data : (data?.data ?? []);
      const mapped = (list || []).map((u) => ({
        label: u.full_name ?? u.username ?? u.name ?? String(u.id ?? ""),
        value: u.username ?? String(u.id ?? ""),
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

  useEffect(() => {
    if (!isOpen) return;
    fetchUsers(0, "");
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => fetchUsers(0, userSearch), 400);
    return () => clearTimeout(t);
  }, [userSearch, isOpen]);

  userLoadMoreRef.current = () => {
    if (!loadingUsers && userPage + 1 < userTotalPages) {
      fetchUsers(userPage + 1, userSearch);
    }
  };

  const currentGroupIdentifier = useMemo(() => {
    if (!editGroup) return "";
    return (groupDetails?.group_detail?.identifier || formValues.name || "").trim();
  }, [editGroup, groupDetails, formValues.name]);

  const groupOptionsWithSelected = useMemo(() => {
    const selected = formValues.memberGroups || [];
    const missing = selected.filter(
      (s) => !groupOptions.some((o) => String(o.value) === String(s.value))
    );
    const all = [...missing, ...groupOptions];

    if (!currentGroupIdentifier) return all;

    return all.filter(
      (option) =>
        String(option.value).toLowerCase() !== currentGroupIdentifier.toLowerCase()
    );
  }, [formValues.memberGroups, groupOptions, currentGroupIdentifier]);

  const userOptionsWithSelected = useMemo(() => {
    const selected = formValues.memberUsers || [];
    const missing = selected.filter(
      (s) => !userOptions.some((o) => String(o.value) === String(s.value))
    );
    return [...missing, ...userOptions];
  }, [formValues.memberUsers, userOptions]);

  /* ---------------- LOAD EDIT DATA ---------------- */
  useEffect(() => {
    if (!editGroup || !groupDetails) return;

    setFormValues({
      name: groupDetails.group_detail?.identifier || "",
      systemPermissions:
        groupDetails.group_permission?.systemPermissions || [],
      connectionPermissions: Object.keys(
        groupDetails.group_permission?.connectionPermissions || {}
      ).map((id) => ({
        label: connectionOptions.find((c) => String(c.value) === String(id))?.label ?? id,
        value: id,
      })),
      memberUsers: (groupDetails.group_members || []).map((u) => ({
        label: u,
        value: u,
      })),
      memberGroups: (groupDetails.group_user_groups || []).map((g) => ({
        label: g,
        value: g,
      })),
    });
  }, [editGroup, groupDetails]);

  /* Enrich connection permission labels when options load (e.g. from next page) */
  useEffect(() => {
    if (!editGroup || !formValues.connectionPermissions?.length) return;
    const updated = formValues.connectionPermissions.map((cp) => {
      if (cp.label !== cp.value) return cp;
      const o = connectionOptions.find((opt) => String(opt.value) === String(cp.value));
      return o ? { value: cp.value, label: o.label } : cp;
    });
    if (updated.some((cp, i) => cp.label !== formValues.connectionPermissions[i].label)) {
      setFormValues((prev) => ({ ...prev, connectionPermissions: updated }));
    }
  }, [editGroup, connectionOptions, formValues.connectionPermissions]);

  /* ---------------- DIFF LOGIC (EDIT ONLY) ---------------- */
  const originalUsers = groupDetails?.group_members || [];
  const currentUsers = formValues.memberUsers.map((u) => u.value);

  const usersToAdd = currentUsers.filter((u) => !originalUsers.includes(u));
  const usersToRemove = originalUsers.filter(
    (u) => !currentUsers.includes(u)
  );

  const originalSystemPermissions =
    groupDetails?.group_permission?.systemPermissions || [];
  const systemPermissionsToAdd = formValues.systemPermissions.filter(
    (p) => !originalSystemPermissions.includes(p)
  );
  const systemPermissionsToRemove = originalSystemPermissions.filter(
    (p) => !formValues.systemPermissions.includes(p)
  );

  // Member Groups Diff Logic
  const originalMemberGroups = groupDetails?.group_member_groups || [];
  const currentMemberGroups = formValues.memberGroups.map((g) => g.value);

  const memberGroupsToAdd = currentMemberGroups.filter(
    (g) => !originalMemberGroups.includes(g)
  );
  const memberGroupsToRemove = originalMemberGroups.filter(
    (g) => !currentMemberGroups.includes(g)
  );

  // Connection Permissions Diff Logic
  const originalConnectionPermissions = Object.keys(
    groupDetails?.group_permission?.connectionPermissions || {}
  );
  const currentConnectionPermissions = formValues.connectionPermissions.map(
    (c) => c.value
  );

  const connectionPermissionsToAdd = currentConnectionPermissions.filter(
    (c) => !originalConnectionPermissions.includes(c)
  );
  const connectionPermissionsToRemove = originalConnectionPermissions.filter(
    (c) => !currentConnectionPermissions.includes(c)
  );

  // Combined permissions for GROUPS_SYSTEM_PERMISSIONS API
  const combinedPermissionsToAdd = [
    ...systemPermissionsToAdd,
    ...connectionPermissionsToAdd,
  ];
  const combinedPermissionsToRemove = [
    ...systemPermissionsToRemove,
    
    ...connectionPermissionsToRemove,
  ];

  /* ---------------- SUBMIT ---------------- */
  const handleSubmit = async () => {
    const { isValid, errors } = await validateCreateGroupForm({
      name: formValues.name,
    });
    setErrors(errors);
    if (!isValid) return;

    try {
      setProcessing(true);
      const groupIdentifier = editGroup
        ? groupDetails.group_detail?.identifier
        : formValues.name.trim();

      /* 1️⃣ CREATE / UPDATE GROUP */
      if (!editGroup) {
        await postApiData(PAM_BACKEND_API.CREATE_GROUP, {
          identifier: formValues.name.trim(),
          attributes: { disabled: "" },
        });
      }

      /* 2️⃣ SYSTEM PERMISSIONS & CONNECTION PERMISSIONS (Combined) */
      if (!editGroup) {
        // Add all system permissions
        if (formValues.systemPermissions.length) {
          await patchApiData(
            PAM_BACKEND_API.GROUPS_SYSTEM_PERMISSIONS(groupIdentifier),
            formValues.systemPermissions.map((p) => ({
              op: "add",
              path: "/systemPermissions",
              value: p,
            }))
          );
        }

        // Add all connection permissions
        if (formValues.connectionPermissions.length) {
          await patchApiData(
            PAM_BACKEND_API.GROUPS_SYSTEM_PERMISSIONS(groupIdentifier),
            formValues.connectionPermissions.map((c) => ({
              op: "add",
              path: `/connectionPermissions/${c.value}`,
              value: "READ",
            }))
          );
        }
      }

      if (editGroup) {
        // Remove permissions
        const removeOps = [];
        
        if (systemPermissionsToRemove.length) {
          removeOps.push(
            ...systemPermissionsToRemove.map((p) => ({
              op: "remove",
              path: "/systemPermissions",
              value: p,
            }))
          );
        }
        
        if (connectionPermissionsToRemove.length) {
          removeOps.push(
            ...connectionPermissionsToRemove.map((c) => ({
              op: "remove",
              path: `/connectionPermissions/${c}`,
              value: "READ",
            }))
          );
        }
        
        if (removeOps.length) {
          await patchApiData(
            PAM_BACKEND_API.GROUPS_SYSTEM_PERMISSIONS(groupIdentifier),
            removeOps
          );
        }

        // Add permissions
        const addOps = [];
        
        if (systemPermissionsToAdd.length) {
          addOps.push(
            ...systemPermissionsToAdd.map((p) => ({
              op: "add",
              path: "/systemPermissions",
              value: p,
            }))
          );
        }
        
        if (connectionPermissionsToAdd.length) {
          addOps.push(
            ...connectionPermissionsToAdd.map((c) => ({
              op: "add",
              path: `/connectionPermissions/${c}`,
              value: "READ",
            }))
          );
        }
        
        if (addOps.length) {
          await patchApiData(
            PAM_BACKEND_API.GROUPS_SYSTEM_PERMISSIONS(groupIdentifier),
            addOps
          );
        }
      }

      /* 3️⃣ MEMBER GROUPS */
      if (!editGroup && formValues.memberGroups.length) {
        await patchApiData(
          PAM_BACKEND_API.ADD_MEMBER_GROUPS(groupIdentifier),
          formValues.memberGroups.map((g) => ({
            op: "add",
            path: "/",
            value: g.value,
          }))
        );
      }

      if (editGroup) {
        if (memberGroupsToRemove.length) {
          await patchApiData(
            PAM_BACKEND_API.ADD_MEMBER_GROUPS(groupIdentifier),
            memberGroupsToRemove.map((g) => ({
              op: "remove",
              path: "/",
              value: g,
            }))
          );
        }

        if (memberGroupsToAdd.length) {
          await patchApiData(
            PAM_BACKEND_API.ADD_MEMBER_GROUPS(groupIdentifier),
            memberGroupsToAdd.map((g) => ({
              op: "add",
              path: "/",
              value: g,
            }))
          );
        }
      }

      /* 4️⃣ MEMBER USERS */
      if (!editGroup && formValues.memberUsers.length) {
        await patchApiData(
          PAM_BACKEND_API.ADD_MEMBER_USERS(groupIdentifier),
          formValues.memberUsers.map((u) => ({
            op: "add",
            path: "/",
            value: u.value,
          }))
        );
      }

      if (editGroup) {
        if (usersToRemove.length) {
          await patchApiData(
            PAM_BACKEND_API.ADD_MEMBER_USERS(groupIdentifier),
            usersToRemove.map((u) => ({
              op: "remove",
              path: "/",
              value: u,
            }))
          );
        }

        if (usersToAdd.length) {
          await patchApiData(
            PAM_BACKEND_API.ADD_MEMBER_USERS(groupIdentifier),
            usersToAdd.map((u) => ({
              op: "add",
              path: "/",
              value: u,
            }))
          );
        }
      }

      toast.success(
        editGroup ? "Group updated successfully" : "Group created successfully"
      );
      onSuccess?.();
      handleClose();
    }   catch (error) {
      const backendMsg =
        error?.response?.data?.message?.message ??
        error?.response?.data?.message ??
        error?.message;

      toast.error(
        backendMsg || (editGroup ? "Failed to update group" : "Failed to create group")
      );

    } finally {
      setProcessing(false);
    }
  };

  const resetForm = () => {
    setFormValues({
      name: "",
      systemPermissions: [],
      connectionPermissions: [],
      memberGroups: [],
      memberUsers: [],
    });
    setErrors({});
    setEditGroup?.(false);
  };

  const handleClose = () => {
    resetForm();
    if (onClose) {
      onClose();
      return;
    }
    setIsOpen(false);
  };

  /* ---------------- UI ---------------- */
  return (
    <Modal
      title={editGroup ? "Edit Group" : "Create Group"}
      isOpen={isOpen}
      onClose={handleClose}
    >
      {processing || isLoading ? (
        <Loader />
      ) : (
        <div className="space-y-4">
          <FormInput
            label="Group Name"
            value={formValues.name}
            disabled={editGroup}
            onChange={(e) => {
              const name = sanitizeLeadingLetterOnly(e.target.value);
              setFormValues({ ...formValues, name });
              setErrors((prev) => {
                if (!prev?.name) return prev;
                const next = { ...prev };
                delete next.name;
                return next;
              });
            }}
            onBlur={(e) => {
              const msg = getFirstLastLetterError(e.target.value, "Group Name");
              if (msg) {
                setErrors((prev) => ({ ...prev, name: msg }));
              }
            }}
            required
          />

          {errors.name && (
            <span className="text-red-500 text-sm">{errors.name}</span>
          )}

          <SystemActionsSelector
            selected={formValues.systemPermissions}
            onChange={(values) =>
              setFormValues((prev) => ({
                ...prev,
                systemPermissions: values,
              }))
            }
          />

          <FormMultiSelect
            label="Connection Permissions"
            options={connectionOptionsWithSelected}
            value={formValues.connectionPermissions}
            onChange={(val) =>
              setFormValues({ ...formValues, connectionPermissions: val || [] })
            }
            searchable
            infiniteScrollx
            loading={loadingConnections}
            hasMore={hasMoreConnections}
            onSearch={setConnectionSearch}
            onLoadMore={() => connectionLoadMoreRef.current()}
          />

          <FormMultiSelect
            label="Member Groups"
            options={groupOptionsWithSelected}
            value={formValues.memberGroups}
            onChange={(val) =>
              setFormValues({ ...formValues, memberGroups: val || [] })
            }
            searchable
            infiniteScroll
            loading={loadingGroups}
            hasMore={groupPage + 1 < groupTotalPages}
            onSearch={setGroupSearch}
            onLoadMore={() => groupLoadMoreRef.current()}
          />

          <FormMultiSelect
            label="Member Users"
            options={userOptionsWithSelected}
            value={formValues.memberUsers}
            onChange={(val) =>
              setFormValues({ ...formValues, memberUsers: val || [] })
            }
            searchable
            infiniteScroll
            loading={loadingUsers}
            hasMore={userPage + 1 < userTotalPages}
            onSearch={setUserSearch}
            onLoadMore={() => userLoadMoreRef.current()}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              className="btn btn-secondary"
              onClick={handleClose}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={processing}
            >
              {editGroup ? "Update" : "Create Group"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default CreateGroup;