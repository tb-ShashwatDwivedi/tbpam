import React, { useState, useMemo, useEffect } from "react";
import {
  DataTable,
  StatusBadge,
  Loader,
  api as sharedApi,
} from "@tb/cybersio-platform-shared";
import { Plus, Edit, Trash2, UserCheck, UserX } from "lucide-react";
import Swal from "sweetalert2";
import RoleModal from "../components/RoleModal";
import { rbacAPI } from "../services/api";
import { API_BASE } from "../services/api";
import { getBackendErrorMessage } from "./UserManagement";

/** Map catalog `permission_name` (e.g. cyb.admin) to short UI label — same as RoleModal. */
function catalogPermissionLabel(permissionName) {
  const key = (permissionName || "").toLowerCase();
  if (key === "cyb.admin" || key.endsWith(".admin")) return "admin";
  if (key === "cyb.user" || key.endsWith(".user")) return "user";
  const last = (permissionName || "").split(".").pop();
  return (last || permissionName || "permission").toLowerCase();
}

/** Short label for a catalog row (for table chips). */
function permissionTableLabel(p) {
  if (!p) return "";
  const raw = p.permission_name || p.name || p.label || "";
  if (raw) return catalogPermissionLabel(raw);
  return p.id != null ? `#${p.id}` : "";
}

const RolesManagement = () => {
  const [roles, setRoles] = useState([]);
  const [permissionCatalog, setPermissionCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editRole, setEditRole] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [deletingRoles, setDeletingRoles] = useState(new Set());
  const [togglingRoles, setTogglingRoles] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [error, setError] = useState(null);

  function getAuthHeaders() {
    const token = localStorage.getItem("access_token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  }



  async function fetchWithAuthRetry(url, options = {}) {
    const axiosConfig = {
      method: options.method || "GET",
      url,
      headers: options.headers,
      data: options.body,
    };
    const res = await sharedApi(axiosConfig);
    return {
      ok: true,
      status: res?.status,
      json: async () => res?.data,
      text: async () =>
        typeof res?.data === "string" ? res.data : JSON.stringify(res?.data),
    };
  }

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, roles, searchTerm]);

  // Fetch roles from API on component mount
  useEffect(() => {
    fetchRoles();
  }, []);

  useEffect(() => {
    let mounted = true;
    rbacAPI
      .getCatalogPermissions()
      .then((rows) => {
        if (!mounted) return;
        setPermissionCatalog(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!mounted) return;
        setPermissionCatalog([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const fetchRoles = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchWithAuthRetry(`${API_BASE}/api/v1/rbac/roles`, {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const data = await res.json();
      const roles = data?.data?.roles || [];
      const normalized = Array.isArray(roles)
        ? roles.map((r) => ({
          id: r.name,
          name: r.name || "",
          product: Array.isArray(r.product)
            ? r.product
            : r.product
              ? [r.product]
              : null,
          status: r.status || "inactive",
          description: r.description || null,
          createdat: r.created_at || null,
          updatedat: r.updated_at || null,
          permission_ids: Array.isArray(r.permission_ids)
            ? r.permission_ids.map((id) => Number(id)).filter((n) => !Number.isNaN(n))
            : [],
        }))
        : [];
      setRoles(normalized);
    } catch (error) {
      console.error("Failed to fetch roles:", error);
      const errorMessage = getBackendErrorMessage(error);
      setError(errorMessage);
      Swal.fire({
        title: "Error",
        text: errorMessage,
        icon: "error",
        confirmButtonText: "OK",
      });
    } finally {
      setLoading(false);
    }
  };

  const safeRoles = Array.isArray(roles) ? roles : [];

  const roleStats = useMemo(() => {
    return {
      total: safeRoles.length,
      active: safeRoles.filter((r) => r.status === "active").length,
      inactive: safeRoles.filter((r) => r.status === "inactive").length,
    };
  }, [safeRoles]);

  const filteredRoles = useMemo(() => {
    if (!Array.isArray(safeRoles)) return [];
    if (statusFilter === "all") return safeRoles;
    return safeRoles.filter((role) => role.status === statusFilter);
  }, [safeRoles, statusFilter]);

  const searchedRoles = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return filteredRoles;
    return filteredRoles.filter((role) =>
      String(role.name || "").toLowerCase().includes(term)
    );
  }, [filteredRoles, searchTerm]);

  const totalRows = searchedRoles.length;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const permissionNameById = useMemo(() => {
    const map = new Map();
    for (const p of permissionCatalog) {
      const id = Number(p?.id);
      if (!Number.isNaN(id)) {
        map.set(id, p.permission_name || `#${id}`);
      }
    }
    return map;
  }, [permissionCatalog]);

  const columns = [
    {
      key: "name",
      label: "Role Name",
      sortable: true,
    },
    {
      key: "product",
      label: "Product",
      sortable: true,
      render: (value) => {
        if (!value || !Array.isArray(value) || value.length === 0) {
          return <span className="text-gray-400 text-xs">N/A</span>;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {value.map((product, index) => (
              <span
                key={index}
                className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs rounded dark:bg-purple-900 dark:text-purple-300"
              >
                {product?.label}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (value) => (
        <StatusBadge
          status={value === "active" ? "Active" : "Inactive"}
          variant={value === "active" ? "success" : "error"}
        />
      ),
    },
    {
      key: "permission_ids",
      label: "Permissions",
      sortable: true,
      render: (value) => {
        if (!Array.isArray(value) || value.length === 0) {
          return (
            <span className="text-gray-400 text-xs">No Permissions</span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1">
            {value.map((permissionId) => {
              const id = Number(permissionId);
              const label = Number.isNaN(id)
                ? String(permissionId)
                : permissionNameById.get(id) ?? `#${id}`;
              return (
                <span
                  key={id !== 0 && !Number.isNaN(id) ? id : String(permissionId)}
                  className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded dark:bg-blue-900/40 dark:text-blue-200"
                  title={label}
                >
                  {label}
                </span>
              );
            })}
          </div>
        );
      },
    },
    // {
    //   key: "createdat",
    //   label: "Created On",
    //   sortable: true,
    //   render: (value) => (value ? new Date(value).toLocaleString() : "N/A"),
    // },
  ];

  const handleOpenAdd = () => {
    setEditRole(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (role) => {
    setEditRole(role);
    setModalOpen(true);
  };

  const handleDelete = async (role) => {
    const result = await Swal.fire({
      title: "Are you sure?",
      text: `Do you want to delete role "${role.name}"? This action cannot be undone.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, delete!",
      cancelButtonText: "Cancel",
    });

    if (result.isConfirmed) {
      setDeletingRoles((prev) => new Set(prev).add(role.id));

      try {
        // Call real API to delete role
        await rbacAPI.deleteRole(role.name);

        // Remove from local state
        setRoles((prev) => {
          if (!prev || !Array.isArray(prev)) {
            return [];
          }
          return prev.filter((r) => r.id !== role.id);
        });

        Swal.fire({
          title: "Success!",
          text: "Role deleted successfully",
          icon: "success",
          timer: 3000,
          timerProgressBar: true,
        });
      } catch (error) {
        console.error("Failed to delete role:", error);
        Swal.fire({
          title: "Error",
          text:
            getBackendErrorMessage(error) ||
            "Failed to delete role. Please try again.",
          icon: "error",
          confirmButtonText: "OK",
        });
      } finally {
        setDeletingRoles((prev) => {
          const newSet = new Set(prev);
          newSet.delete(role.id);
          return newSet;
        });
      }
    }
  };

  const handleToggleStatus = (role) => {
    const actionText = role.status === "active" ? "deactivate" : "activate";
    Swal.fire({
      title: "Are you sure?",
      text: `Do you want to ${actionText} role "${role.name}"?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: `Yes, ${actionText}!`,
      cancelButtonText: "Cancel",
    }).then((result) => {
      if (result.isConfirmed) {
        setTogglingRoles((prev) => new Set(prev).add(role.id));

        const apiCall =
          role.status === "active"
            ? rbacAPI.deactivateRole(role.name)
            : rbacAPI.activateRole(role.name);

        apiCall
          .then(() => fetchRoles())
          .then(() => {
            Swal.fire({
              title: "Success!",
              text: `Role ${actionText}d successfully`,
              icon: "success",
              timer: 3000,
              timerProgressBar: true,
            });
          })
          .catch((error) => {
            console.error("Failed to toggle role status:", error);
            Swal.fire({
              title: "Error",
              text:
                getBackendErrorMessage(error) ||
                "Failed to update role status. Please try again.",
              icon: "error",
              confirmButtonText: "OK",
            });
          })
          .finally(() => {
            setTogglingRoles((prev) => {
              const newSet = new Set(prev);
              newSet.delete(role.id);
              return newSet;
            });
          });
      }
    });
  };

  const handleSubmit = async (formData) => {
    setSaving(true);

    try {
      if (editRole) {
        const updates = {
          product: formData.product,
          status: formData.status,
          description: formData.description,
          inheritedRole: formData.inheritedRole,
          permission_ids: Array.isArray(formData.permission_ids)
            ? formData.permission_ids.map((id) => Number(id)).filter((n) => !Number.isNaN(n))
            : [],
        };
        await rbacAPI.updateRole(editRole.name, updates);
        await fetchRoles();
        Swal.fire({
          title: "Success!",
          text: "Role updated successfully",
          icon: "success",
          timer: 3000,
          timerProgressBar: true,
        });
      } else {
        // Create new role using API
        const trimmedRoleName = String(formData.name ?? "").trim();
        const roleData = {
          role: trimmedRoleName.toLowerCase().replace(/\s+/g, "_"),
          // inheritedRole: formData.inheritedRole,
          product: formData.product,
          status: formData.status,
          description: formData.description,
          permission_ids: Array.isArray(formData.permission_ids)
            ? formData.permission_ids.map((id) => Number(id)).filter((n) => !Number.isNaN(n))
            : [],
        };

        await rbacAPI.createRole(roleData);

        // Refresh roles from API
        await fetchRoles();

        Swal.fire({
          title: "Success!",
          text: "Role created successfully",
          icon: "success",
          timer: 3000,
          timerProgressBar: true,
        });
      }

      setModalOpen(false);
    } catch (error) {
      console.error("Failed to save role:", error);
      Swal.fire({
        title: "Error",
        text:
          getBackendErrorMessage(error) ||
          "Failed to save role. Please try again.",
        icon: "error",
        confirmButtonText: "OK",
      });
      throw error;
    } finally {
      setSaving(false);
    }
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditRole(null);
  };

  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRoles = searchedRoles.slice(startIndex, startIndex + pageSize);

  return (
    <div className="space-y-7 w-full min-w-0">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center space-x-3">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
              Role Management
            </h2>
            {loading && (
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 dark:border-blue-400"></div>
            )}
          </div>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            {loading
              ? "Loading role data..."
              : "Manage roles and their permissions"}
          </p>

          {/* Role Statistics */}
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
                    Total: {roleStats.total}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-sm">
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-gray-600 dark:text-gray-400">
                    Active: {roleStats.active}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-sm">
                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                  <span className="text-gray-600 dark:text-gray-400">
                    Inactive: {roleStats.inactive}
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
                {loading ? "Loading..." : `All Roles (${roleStats.total})`}
              </option>
              <option id="active" value="active">
                {loading ? "Loading..." : `Active (${roleStats.active})`}
              </option>
              <option id="inactive" value="inactive">
                {loading ? "Loading..." : `Inactive (${roleStats.inactive})`}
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
            {loading ? "Loading..." : "Add Role"}
          </button>
        </div>
      </div>

      {loading ? (
        <Loader />
      ) : !filteredRoles || filteredRoles.length === 0 ? (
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
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            No roles found
          </h3>
          <p className="text-gray-500 dark:text-gray-400 text-center">
            {statusFilter === "all"
              ? 'No roles have been created yet. Click "Add Role" to get started.'
              : `No ${statusFilter} roles found. Try adjusting your filter.`}
          </p>
        </div>
      ) : (
        <DataTable
          data={paginatedRoles}
          columns={columns}
          searchable
          searchKey="name"
          onSearch={setSearchTerm}
          tableId="role-management-table"
          paginated={true}
          pageSize={pageSize}
          totalPages={totalPages}
          currentPage={currentPage}
          onPageChange={(page) => setCurrentPage(page)}
          onPageSizeChange={(newSize, newCurrentPage) => {
            setPageSize(newSize);
            setCurrentPage(newCurrentPage);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          totalRows={totalRows}
          actions={(role) => (
            <div className="inline-flex shrink-0 items-center justify-center gap-2">
              {/* <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleStatus(role);
                }}
                disabled={togglingRoles.has(role.id)}
                className={`transition-colors ${togglingRoles.has(role.id)
                  ? "text-gray-400 cursor-not-allowed"
                  : role.status === "active"
                    ? "text-orange-600 hover:text-orange-800"
                    : "text-green-600 hover:text-green-800"
                  }`}
                title={
                  role.status === "active" ? "Deactivate role" : "Activate role"
                }
              >
                {togglingRoles.has(role.id) ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current"></div>
                ) : role.status === "active" ? (
                  <UserX className="h-4 w-4" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
              </button> */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenEdit(role);
                }}
                disabled={
                  togglingRoles.has(role.id) || deletingRoles.has(role.id)
                }
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center transition-colors ${togglingRoles.has(role.id) || deletingRoles.has(role.id)
                  ? "text-gray-400 cursor-not-allowed"
                  : "text-blue-600 hover:text-blue-800"
                  }`}
                title="Edit role"
              >
                <Edit className="h-4 w-4 shrink-0" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(role);
                }}
                disabled={
                  togglingRoles.has(role.id) || deletingRoles.has(role.id)
                }
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center transition-colors ${togglingRoles.has(role.id) || deletingRoles.has(role.id)
                  ? "text-gray-400 cursor-not-allowed"
                  : "text-red-600 hover:text-red-800"
                  }`}
                title="Delete role"
              >
                {deletingRoles.has(role.id) ? (
                  <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"></div>
                ) : (
                  <Trash2 className="h-4 w-4 shrink-0" />
                )}
              </button>
            </div>
          )}
        />
      )}

      <RoleModal
        isOpen={modalOpen}
        onClose={handleCloseModal}
        editRole={editRole}
        onSubmit={handleSubmit}
        saving={saving}
      />
    </div>
  );
};

export default RolesManagement;
