import React, { useState, useEffect, useMemo } from "react";
import {
  DataTable,
  StatusBadge,
  useSharedUser,
  Loader,
  api as sharedApi,
  mfaAdminEnable,
  mfaAdminDisable,
  mfaAdminReset,
} from "@tb/cybersio-platform-shared";
import { Plus, Edit, Trash2, UserCheck, UserX, Shield, ShieldOff, RotateCcw } from "lucide-react";
import Swal from "sweetalert2";
import UserModal from "../components/UserModal";
import { API_BASE, rbacAPI } from "../services/api";

function getAuthHeaders() {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function getBackendErrorMessage(error) {
  if (!error) return "Unknown error";

  // Axios error format
  const response = error.response;
  if (response) {
    const data = response.data;
    if (data) {
      if (typeof data === "string") {
        try {
          const parsed = JSON.parse(data);
          if (parsed?.error?.message) return parsed.error.message;
          if (parsed?.message) return parsed.message;
        } catch (e) {
          // ignore parse error
        }
      }
      if (data?.error?.message) return data.error.message;
      if (data?.message) return data.message;
    }
    if (response.statusText) return `${response.statusText} (${response.status})`;
  }

  if (error.message) return error.message;
  return "Unknown error";
}

/** Numeric catalog role_ids from auth user.roles (used for external mapping delete). */
function getUserCatalogRoleIds(user) {
  const raw =
    Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles
      : user?.role != null && user.role !== ""
        ? [user.role]
        : [];
  return [...new Set(raw.map((r) => Number(r)).filter((n) => !Number.isNaN(n) && n > 0))];
}

function normalizeRoleIds(raw) {
  const list = Array.isArray(raw)
    ? raw
    : raw != null && raw !== ""
      ? [raw]
      : [];
  return [...new Set(list.map((r) => Number(r)).filter((n) => !Number.isNaN(n) && n > 0))];
}

/** Sync external-user-role-mappings: delete removed, create added, patch kept if username changed. */
async function syncExternalRoleMappings({
  externalUserId,
  previousExternalUserId,
  previousRoleIds,
  nextRoleIds,
}) {
  const prev = normalizeRoleIds(previousRoleIds);
  const next = normalizeRoleIds(nextRoleIds);
  const prevSet = new Set(prev);
  const nextSet = new Set(next);

  const toRemove = prev.filter((id) => !nextSet.has(id));
  const toAdd = next.filter((id) => !prevSet.has(id));
  const toKeep = next.filter((id) => prevSet.has(id));
  const deleteUserId = previousExternalUserId || externalUserId;

  await Promise.all(
    toRemove.map((roleId) =>
      rbacAPI.deleteExternalRoleMapping(deleteUserId, roleId),
    ),
  );

  await Promise.all(
    toAdd.map((roleId) =>
      rbacAPI.externalRoleMapping({ user_id: externalUserId, role_id: roleId }),
    ),
  );

  if (previousExternalUserId && previousExternalUserId !== externalUserId) {
    await Promise.all(
      toKeep.map((roleId) =>
        rbacAPI.updateExternalRoleMapping(roleId, {
          user_id: externalUserId,
          role_id: roleId,
        }),
      ),
    );
  }
}

async function createExternalRoleMappings(externalUserId, roleIds) {
  const ids = normalizeRoleIds(roleIds);
  await Promise.all(
    ids.map((roleId) =>
      rbacAPI.externalRoleMapping({ user_id: externalUserId, role_id: roleId }),
    ),
  );
}

async function deleteExternalRoleMappingsForUser(user) {
  const externalUserId = user?.name;
  if (!externalUserId) return;

  const roleIds = getUserCatalogRoleIds(user);
  if (roleIds.length === 0) return;

  await Promise.all(
    roleIds.map((roleId) =>
      rbacAPI.deleteExternalRoleMapping(externalUserId, roleId),
    ),
  );
}

// Use shared axios client with centralized refresh handling
async function fetchWithAuthRetry(url, options = {}) {
  const axiosConfig = {
    method: options.method || "GET",
    url,
    headers: options.headers,
    data: options.body,
  };
  const res = await sharedApi(axiosConfig);
  // Emulate fetch-like response usage in this file
  return {
    ok: true,
    status: res?.status,
    json: async () => res?.data,
    text: async () =>
      typeof res?.data === "string" ? res.data : JSON.stringify(res?.data),
  };
}

function fetchUsers() {
  return fetchWithAuthRetry(`${API_BASE}/api/auth/users`, {
    headers: { ...getAuthHeaders() },
  })
    .then((res) => {
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      return res.json();
    })
    .then((data) => {
      // Validate that data is an array
      if (!Array.isArray(data.users)) {
        console.error("API returned non-array data:", data);
        return [];
      }

      // Map the API response to match the expected format
      return data.users
        .map((user) => {
          // Ensure user object has required properties
          if (!user || typeof user !== "object") {
            console.warn("Invalid user object:", user);
            return null;
          }

          return {
            id: user.user_id || `unknown-${Math.random()}`,
            name:
              user.user_name ||
              user.first_name ||
              user.last_name ||
              "Unknown User",
            email: user.user_email || "No email",
            role: user.roles && user.roles.length > 0 ? user.roles[0] : "user",
            loginstatus: user.user_active_status ? "True" : "False",
            createdat: user.created_at,
            groups: Array.isArray(user.groups) ? user.groups : [],
            roles: Array.isArray(user.roles) ? user.roles : [],
            first_name: user.first_name,
            last_name: user.last_name,
            user_contact: user.user_contact,
            is_deleted: Boolean(user.is_deleted),
            mfa_status: user.mfa_status || "off",
          };
        })
        .filter(Boolean); // Remove any null entries
    })
    .catch((error) => {
      Swal.fire({
        title: "Error!",
        text: "Failed to fetch users. Please try again.",
        icon: "error",
      });
      console.error("Error fetching users:", error);
      throw error;
    });
}

function fetchDropdownRoles() {
  return fetchWithAuthRetry(`${API_BASE}/api/v1/rbac/roles`, {
    headers: { ...getAuthHeaders() },
  })
    .then(async (res) => {
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(
          errorText || `Failed to fetch dropdown roles (status: ${res.status})`
        );
      }
      return res.json();
    })
    .then((data) => {
      const roles = data?.data?.roles || [];

      return Array.isArray(roles)
        ? roles.map((r) => ({
          value: r.name || "",
          label: r.name
            ? r.name.charAt(0).toUpperCase() + r.name.slice(1)
            : "",
          id: r.id

        }))
        : [];
    })
    .catch((error) => {
      console.error("Error fetching dropdown roles:", error);
      return [];
    });
}

function createUser(data) {
  const username = String(data.name ?? "").trim();
  return fetchWithAuthRetry(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({
      username,
      email: data.email,
      password: data.password,
      user_active_status: data.status === "active",
      roles: Array.isArray(data.roles)
        ? data.roles
        : [data.role].filter(Boolean),
      groups: Array.isArray(data.groups) ? data.groups : [],
    }),
  })
    .then(async (res) => {
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || "Failed to create user");
      }
      const text = await res.text();
      try {
        return text
          ? JSON.parse(text)
          : { message: "User created successfully" };
      } catch (err) {
        console.error("Error parsing JSON:", err);
        return { message: "User created successfully" };
      }
    })
    .catch((error) => {
      console.error("Error creating user:", error);
      throw new Error(getBackendErrorMessage(error));
    });
}

function updateUser(id, data) {
  const username = String(data.name ?? "").trim();
  return fetchWithAuthRetry(`${API_BASE}/api/auth/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({
      username,
      email: data.email,
      password: data.password || undefined,
      roles: Array.isArray(data.roles) ? data.roles : [data.role],
      groups: Array.isArray(data.groups) ? data.groups : [],
      user_active_status: data.status === "active",
    }),
  })
    .then(async (res) => {
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(
          errorText || `Failed to update user (status: ${res.status})`
        );
      }
      const text = await res.text();
      try {
        return text
          ? JSON.parse(text)
          : { message: "User updated successfully" };
      } catch (err) {
        console.error("Error parsing JSON:", err);
        return { message: "User updated successfully" };
      }
    })
    .catch((error) => {
      console.error("Error updating user:", error);
      throw new Error(getBackendErrorMessage(error));
    });
}

function deleteUser(id, roles , userName) {
  return fetchWithAuthRetry(`${API_BASE}/api/auth/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ roles, userName })
  })
    .then(async (res) => {
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || "Failed to delete user");
      }
      return { message: "User deleted successfully" };
    })
    .catch((error) => {
      console.error("Error deleting user:", error);
      throw error;
    });
}

function toggleUserStatus(id, currentStatus) {
  const newStatus = currentStatus === "True" ? 0 : 1;
  return fetchWithAuthRetry(`${API_BASE}/api/auth/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ status: newStatus }),
  })
    .then(async (res) => {
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || "Failed to update user status");
      }
      return {
        message: "User status updated successfully",
        user_active_status: newStatus,
      };
    })
    .catch((error) => {
      console.error("Error updating user status:", error);
      throw error;
    });
}

function formatMfaStatus(status) {
  if (status === "enrolled") return "Enrolled";
  if (status === "pending_enrollment") return "Pending Enrollment";
  return "Off";
}

function mfaAdminAction(userId, action) {
  const token = localStorage.getItem("access_token");
  if (!token) {
    return Promise.reject(new Error("Authentication required"));
  }
  if (action === "enable") return mfaAdminEnable(userId, token);
  if (action === "disable") return mfaAdminDisable(userId, token);
  return mfaAdminReset(userId, token);
}

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [deletingUsers, setDeletingUsers] = useState(new Set());
  const [togglingUsers, setTogglingUsers] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [dropdownRoles, setDropdownRoles] = useState([]);
  const { user_info, userProfile } = useSharedUser();

  const isSuperAdmin =
    user_info?.roles?.includes("super_admin") ||
    userProfile?.catalog_permissions?.some(
      (p) => p.permission_name === "super_admin",
    );

  const visibleDropdownRoles = useMemo(() => {
    const filtered = dropdownRoles.filter((r) => {
      const name = (r.value || "").toLowerCase();
      if (name === "super_admin") return false;
      if (isSuperAdmin) return name === "admin";
      return true;
    });

    if (!editUser?.roles?.length) return filtered;

    const visibleIds = new Set(filtered.map((r) => Number(r.id)));
    const extra = dropdownRoles.filter(
      (r) =>
        editUser.roles.some((id) => Number(id) === Number(r.id)) &&
        !visibleIds.has(Number(r.id)),
    );
    return extra.length ? [...filtered, ...extra] : filtered;
  }, [dropdownRoles, isSuperAdmin, editUser]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, users, searchTerm]);

  useEffect(() => {
    loadUsers();

    fetchDropdownRoles().then(setDropdownRoles);

  }, []);

  function loadUsers() {
    setLoading(true);
    fetchUsers()
      .then((d) => {
        setUsers(d || []);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }

  function handleOpenAdd() {
    setEditUser(null);
    setModalOpen(true);
  }

  function handleOpenEdit(user) {
    // Map the API fields to the expected format for the modal
    const mappedUser = {
      ...user,
      status: user.loginstatus === "True" ? "active" : "inactive",
      // Ensure we have the original roles array for editing
      roles: user.roles || [],
      // Ensure we have the original groups array for editing
      groups: user.groups || [],
    };
    setEditUser(mappedUser);
    setModalOpen(true);
  }

  function handleDelete(user) {
    Swal.fire({
      title: "Are you sure?",
      text: `Do you want to delete user ${user.name}? This action cannot be undone.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, delete!",
      cancelButtonText: "Cancel",
    }).then(async (result) => {
      if (!result.isConfirmed) return;

      setDeletingUsers((prev) => new Set(prev).add(user.id));

      try {
        await deleteExternalRoleMappingsForUser(user);
        await deleteUser(user.id, user.roles , user.name);
        Swal.fire({
          title: "Success!",
          text: "User deleted successfully",
          icon: "success",
          timer: 3000,
          timerProgressBar: true,
        });
        loadUsers();
      } catch (error) {
        Swal.fire({
          title: "Error!",
          text: getBackendErrorMessage(error) || "Failed to delete user",
          icon: "error",
        });
      } finally {
        setDeletingUsers((prev) => {
          const newSet = new Set(prev);
          newSet.delete(user.id);
          return newSet;
        });
      }
    });
  }

  function handleToggleStatus(user) {
    const actionText = user.loginstatus === "True" ? "deactivate" : "activate";
    Swal.fire({
      title: "Are you sure?",
      text: `Do you want to ${actionText} user ${user.name}?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: `Yes, ${actionText}!`,
      cancelButtonText: "Cancel",
    }).then((result) => {
      if (result.isConfirmed) {
        setTogglingUsers((prev) => new Set(prev).add(user.id));

        toggleUserStatus(user.id, user.loginstatus || "False")
          .then(() => {
            Swal.fire({
              title: "Success!",
              text: `User ${actionText}d successfully`,
              icon: "success",
              timer: 3000,
              timerProgressBar: true,
            });
            loadUsers(); // Refresh the user list
          })
          .catch((error) => {
            Swal.fire({
              title: "Error!",
              text: `Failed to ${actionText} user`,
              icon: "error",
            });
          })
          .finally(() => {
            setTogglingUsers((prev) => {
              const newSet = new Set(prev);
              newSet.delete(user.id);
              return newSet;
            });
          });
      }
    });
  }

  // async function handleSubmit(formData) {
  //   setSaving(true);
  //   Swal.fire({
  //     title: editUser ? 'Updating user...' : 'Creating user...',
  //     allowOutsideClick: false,
  //     didOpen: () => {
  //       Swal.showLoading();
  //     }
  //   });

  //   // Map the form data to API format
  //   const apiData = {
  //     ...formData,
  //     password: formData.password,
  //     status: formData.status === 'active' ? 'active' : 'inactive',
  //     // Ensure roles is an array
  //     roles: Array.isArray(formData.roles) ? formData.roles : [formData.role],
  //     // Ensure groups is an array
  //     groups: Array.isArray(formData.groups) ? formData.groups : []
  //   };

  //   createUser(apiData)
  //     .then(() => {
  //       Swal.fire({
  //         title: 'Success!',
  //         text: editUser ? 'User updated successfully' : 'User created successfully',
  //         icon: 'success',
  //         timer: 3000,
  //         timerProgressBar: true
  //       });
  //       setModalOpen(false);
  //       loadUsers();
  //     })
  //     .catch(error => {
  //       console.error('Error saving user:', error);
  //       Swal.fire({
  //         title: 'Error!',
  //         text: error.message || (editUser ? 'Failed to update user' : 'Failed to create user'),
  //         icon: 'error'
  //       });
  //     })
  //     .finally(() => {
  //       setSaving(false);
  //     });
  // }

  async function handleSubmit(formData) {


    setSaving(true);
    const userInfo = JSON.parse(localStorage.getItem("user_info") || "{}");

    const adminId = userInfo.admin_id || userInfo.user_id || null;
    console.log("editUser", editUser);
    


    try {
      const roleIds = normalizeRoleIds(
        Array.isArray(formData.roles) ? formData.roles : formData.role,
      );
      const trimmedName = String(formData.name ?? "").trim();
      const payload = { ...formData, name: trimmedName, roles: roleIds };

      if (editUser) {
        await updateUser(editUser.id, payload);
        await syncExternalRoleMappings({
          externalUserId: trimmedName,
          previousExternalUserId: editUser.name,
          previousRoleIds: editUser.roles,
          nextRoleIds: roleIds,
        });
        Swal.fire("Success!", "User updated successfully.", "success");
      } else {
        const apiData = {
          ...payload,
          password: formData.password,
          status: formData.status === "active" ? "active" : "inactive",
          groups: Array.isArray(formData.groups) ? formData.groups : [],
        };

        await createUser(apiData);
        await createExternalRoleMappings(trimmedName, roleIds);
        Swal.fire("Success!", "User created successfully.", "success");
      }
      setModalOpen(false);
      loadUsers();
    } catch (e) {
      Swal.fire(
        "Error!",
        getBackendErrorMessage(e),
        "error"
      );
      throw e;
    } finally {
      setSaving(false);
    }
  }

  function handleMfaAction(user, action) {
    const labels = {
      enable: "enable MFA for",
      disable: "disable MFA for",
      reset: "reset MFA enrollment for",
    };
    Swal.fire({
      title: "Are you sure?",
      text: `Do you want to ${labels[action]} ${user.name}?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes",
      cancelButtonText: "Cancel",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        await mfaAdminAction(user.id, action);
        Swal.fire("Success!", "MFA settings updated.", "success");
        loadUsers();
      } catch (error) {
        Swal.fire(
          "Error!",
          getBackendErrorMessage(error) || "Failed to update MFA settings",
          "error"
        );
      }
    });
  }

  const columns = [
    { key: "name", label: "Name", sortable: true },
    { key: "email", label: "Email", sortable: true },
    {
      key: "role",
      label: "Role",
      sortable: true,
      render: (value, user) => {
        if (!user.roles || user.roles.length === 0) {
          return <span className="text-gray-400">No role assigned</span>;
        }
        // Display first role with option to show more

        const primaryRole = user.roles[0];
        const roleLabel =
          dropdownRoles.find((r) => r.id === Number(primaryRole))?.label ||
          primaryRole;


        if (user.roles.length === 1) {
          return <StatusBadge status={roleLabel} variant="info" />;
        }

        return (
          <div className="flex items-center space-x-1">
            <StatusBadge status={roleLabel} variant="info" />
            <span className="text-xs text-gray-500">
              +{user.roles.length - 1} more
            </span>
          </div>
        );
      },
    },
    {
      key: "mfa_status",
      label: "MFA",
      sortable: true,
      render: (value) => {
        const label = formatMfaStatus(value);
        const variant =
          value === "enrolled"
            ? "success"
            : value === "pending_enrollment"
              ? "warning"
              : "default";
        return <StatusBadge status={label} variant={variant} />;
      },
    },
    {
      key: "loginstatus",
      label: "Status",
      sortable: true,
      render: (value) => {
        const status = value === "True" ? "active" : "inactive";
        return (
          <div className="flex items-center space-x-2">
            <StatusBadge
              status={status}
              variant={status === "active" ? "success" : "error"}
            />
            <div
              className={`w-2 h-2 rounded-full ${status === "active" ? "bg-green-500" : "bg-red-500"
                }`}
            ></div>
          </div>
        );
      },
    },
    // {
    //   key: "createdat",
    //   label: "Created On",
    //   render: (v) => (v ? new Date(v).toLocaleString() : "N/A"),
    // },
  ];

  // Filter users based on status and exclude deleted users
  const activeUsers = users.filter(
    (user) => user.loginstatus === "True" && !user.is_deleted
  );
  const inactiveUsers = users.filter(
    (user) => user.loginstatus === "False" && !user.is_deleted
  );
  const filteredUsers =
    statusFilter === "all"
      ? users.filter((user) => !user.is_deleted)
      : users.filter(
        (user) => user.loginstatus === statusFilter && !user.is_deleted
      );

  const searchedUsers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return filteredUsers;
    return filteredUsers.filter((user) => {
      const haystack = [user.name, user.email]
        .map((value) => String(value || "").toLowerCase())
        .join(" ");
      return haystack.includes(term);
    });
  }, [filteredUsers, searchTerm]);

  const totalRows = searchedUsers.length;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  // Calculate user statistics
  const userStats = {
    total: users.filter((user) => !user.is_deleted).length,
    active: activeUsers.length,
    inactive: inactiveUsers.length,
  };

  // Pagination derived data
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedUsers = searchedUsers.slice(startIndex, startIndex + pageSize);

  return (
    <div className="space-y-7 w-full min-w-0">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center space-x-3">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
              User Management
            </h2>
            {loading && (
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 dark:border-blue-400"></div>
            )}
          </div>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            {loading
              ? "Loading user data..."
              : "Manage users and their permissions"}
          </p>

          {/* User Statistics */}
          <div className="flex items-center space-x-4 mt-3 flex-wrap gap-y-2">
            {loading ? (
              <div className="flex items-center space-x-2 text-sm text-gray-500 dark:text-gray-400">
                <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-blue-500"></div>
                <span>Loading statistics...</span>
              </div>
            ) : (
              <>
                <div className="flex items-center space-x-2 text-sm">
                  <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                  <span className="text-gray-600 dark:text-gray-400">
                    Total: {userStats.total}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-sm">
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-gray-600 dark:text-gray-400">
                    Active: {userStats.active}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-sm">
                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                  <span className="text-gray-600 dark:text-gray-400">
                    Inactive: {userStats.inactive}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center justify-end space-x-3">
          {/* Status Filter */}
          <div className="relative">
            <select
              value={statusFilter}
              id="status-filter"
              onChange={(e) => setStatusFilter(e.target.value)}
              disabled={loading}
              className={`pl-3 pr-7 py-2 border rounded-lg focus:outline-none focus:ring-2 text-sm appearance-none transition-colors ${loading
                ? "border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 cursor-not-allowed"
                : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white cursor-pointer focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 hover:border-gray-400 dark:hover:border-gray-500"
                }`}
            >
              <option id="all" value="all">
                {loading ? "Loading..." : `All Users (${userStats.total})`}
              </option>
              <option id="True" value="True">
                {loading ? "Loading..." : `Active (${userStats.active})`}
              </option>
              <option id="False" value="False">
                {loading ? "Loading..." : `Inactive (${userStats.inactive})`}
              </option>
            </select>
            <div className="absolute inset-y-0 right-1 flex items-center pointer-events-none">
              {loading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 dark:border-blue-400"></div>
              ) : (
                <svg
                  className="h-4 w-4 text-gray-400 dark:text-gray-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              )}
            </div>
          </div>

          <button
            onClick={handleOpenAdd}
            disabled={loading}
            className={`flex items-center px-4 py-2 rounded-lg transition-colors ${loading
              ? "bg-gray-400 dark:bg-gray-600 text-gray-200 dark:text-gray-300 cursor-not-allowed"
              : "bg-blue-600 text-white hover:bg-blue-700"
              }`}
          >
            <Plus className="h-4 w-4 mr-2" />
            {loading ? "Loading..." : "Add User"}
          </button>
        </div>
      </div>

      {loading ? (
        <Loader />
      ) : !filteredUsers || filteredUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12">
          <div className="text-gray-400 dark:text-gray-500 mb-4">
            <svg
              className="h-16 w-16"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            No users found
          </h3>
          <p className="text-gray-500 dark:text-gray-400 text-center">
            {statusFilter === "all"
              ? "No users found. All users may be deleted or there was an issue loading the data."
              : `No ${statusFilter === "True" ? "active" : "inactive"
              } users found. Try adjusting your filter.`}
          </p>
        </div>
      ) : (
        <DataTable
          data={paginatedUsers}
          columns={columns}
          searchable
          searchKey={["name", "email"]}
          onSearch={setSearchTerm}
          tableId="user-management-table"
          paginated={true}
          pageSize={pageSize}
          totalPages={totalPages}
          currentPage={currentPage}
          pageSizeOptions={[10, 20, 50, 100]}
          totalRows={totalRows}
          onPageChange={(page) => setCurrentPage(page)}
          onPageSizeChange={(newSize, newCurrentPage) => {
            setPageSize(newSize);
            setCurrentPage(newCurrentPage);
          }}
          actions={(user) => (
            <div className="inline-flex shrink-0 items-center justify-center gap-2">
              {user.mfa_status === "off" && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMfaAction(user, "enable");
                  }}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-emerald-600 hover:text-emerald-800 transition-colors"
                  title="Enable MFA"
                >
                  <Shield className="h-4 w-4 shrink-0" />
                </button>
              )}
              {user.mfa_status !== "off" && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMfaAction(user, "reset");
                    }}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-amber-600 hover:text-amber-800 transition-colors"
                    title="Reset MFA enrollment"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMfaAction(user, "disable");
                    }}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-gray-600 hover:text-gray-800 transition-colors"
                    title="Disable MFA"
                  >
                    <ShieldOff className="h-4 w-4 shrink-0" />
                  </button>
                </>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleStatus(user);
                }}
                disabled={togglingUsers.has(user.id)}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center transition-colors ${togglingUsers.has(user.id)
                  ? "text-gray-400 cursor-not-allowed"
                  : user.loginstatus === "True"
                    ? "text-orange-600 hover:text-orange-800"
                    : "text-green-600 hover:text-green-800"
                  }`}
                title={
                  user.loginstatus === "True"
                    ? "Deactivate user"
                    : "Activate user"
                }
              >
                {togglingUsers.has(user.id) ? (
                  <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"></div>
                ) : user.loginstatus === "True" ? (
                  <UserX className="h-4 w-4 shrink-0" />
                ) : (
                  <UserCheck className="h-4 w-4 shrink-0" />
                )}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenEdit(user);
                }}
                disabled={
                  togglingUsers.has(user.id) || deletingUsers.has(user.id)
                }
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center transition-colors ${togglingUsers.has(user.id) || deletingUsers.has(user.id)
                  ? "text-gray-400 cursor-not-allowed"
                  : "text-blue-600 hover:text-blue-800"
                  }`}
                title="Edit user"
              >
                <Edit className="h-4 w-4 shrink-0" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(user);
                }}
                disabled={
                  togglingUsers.has(user.id) || deletingUsers.has(user.id)
                }
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center transition-colors ${togglingUsers.has(user.id) || deletingUsers.has(user.id)
                  ? "text-gray-400 cursor-not-allowed"
                  : "text-red-600 hover:text-red-800"
                  }`}
                title="Delete user"
              >
                {deletingUsers.has(user.id) ? (
                  <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"></div>
                ) : (
                  <Trash2 className="h-4 w-4 shrink-0" />
                )}
              </button>
            </div>
          )}
        />
      )}

      <UserModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        editUser={editUser}
        onSubmit={handleSubmit}
        saving={saving}
        roles={visibleDropdownRoles}
      />
    </div>
  );
}
