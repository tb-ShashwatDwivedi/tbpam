import { api as sharedApi } from "@tb/cybersio-platform-shared";

// Get base URL from localStorage BACKEND_URL, then window.config, else fallback
// const getBaseURL = () => {
//   try {
//     const fromLocalStorage = localStorage.getItem('BACKEND_URL');
//     if (fromLocalStorage && typeof fromLocalStorage === 'string') {
//       return fromLocalStorage.replace(/\/$/, '');
//     }
//   } catch (_) {
//     // ignore storage access errors
//   }
//   if (window.config && window.config.rbacServiceUrl) {
//     return window.config.rbacServiceUrl;
//   }
//   return 'http://192.168.0.19:8081';
// };

// Use shared axios instance
const api = sharedApi;

// Resolve API base from localStorage BACKEND_URL, falling back to existing URL
export const API_BASE = (() => {
  try {
    const fromLocalStorage = localStorage.getItem("BACKEND_URL");
    return fromLocalStorage;
  } catch (_) { }
  return "https://192.168.0.19:8080";
})();

function normalizeProductName(productName) {
  return (productName || "").trim().toLowerCase();
}

export function mapLicensesToProductOptions(licenses, { activeOnly = true } = {}) {
  if (!Array.isArray(licenses)) return [];

  const seen = new Set();
  const options = [];

  for (const license of licenses) {
    if (activeOnly && license?.status !== "active") continue;

    const value = normalizeProductName(license?.product_name);
    if (!value || seen.has(value)) continue;

    seen.add(value);
    options.push({ value, label: value });
  }

  return options.sort((a, b) => a.label.localeCompare(b.label));
}

// Remove local interceptors; shared api handles tokens and refresh

// RBAC API functions
export const rbacAPI = {
  /** Active licensed products for role assignment dropdowns. */
  getLicensedProducts: async (isAdmin = true) => {
    try {
      const endpoint = isAdmin ? "/api/v1/license/" : "/api/v1/license/my/licenses";
      const response = await api.get(`${API_BASE}${endpoint}`);
      const licenses = response?.data?.licenses ?? [];
      return mapLicensesToProductOptions(licenses);
    } catch (error) {
      const message =
        error?.response?.data?.message || "Failed to fetch licensed products";
      throw new Error(message);
    }
  },

  // Dropdown roles for selects
  getDropdownRoles: async () => {
    try {
      const response = await api.get(`${API_BASE}/api/v1/rbac/dropdown-roles`);
      const roles = response?.data?.data?.roles || [];
      const options = Array.isArray(roles)
        ? roles.map((r) => ({
          value: r.role_name || "",
          label: r.role_name || "",
        }))
        : [];
      return options;
    } catch (error) {
      const message =
        error?.response?.data?.message || "Failed to fetch dropdown roles";
      throw new Error(message);
    }
  },
  /** Catalog permissions for role create/update (returns raw permission rows). */
  getCatalogPermissions: async () => {
    try {
      const response = await api.get(
        `${API_BASE}/api/v1/rbac/catalog/permissions`
      );
      const perms =
        response?.data?.data?.permissions ??
        response?.data?.permissions ??
        [];
      return Array.isArray(perms) ? perms : [];
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        "Failed to fetch catalog permissions";
      throw new Error(message);
    }
  },

  // Role management
  getRoles: async () => {
    try {
      const response = await api.get(`${API_BASE}/api/v1/rbac/roles`);
      const roles = response?.data?.data?.roles || [];

      // Normalize roles to UI shape
      const normalized = Array.isArray(roles)
        ? roles.map((r) => ({
          id: r.name, // backend does not provide id; use unique name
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
          // roles: optional; UI handles undefined/empty
        }))
        : [];

      return normalized;
    } catch (error) {
      const message = error?.response?.data?.message || "Failed to fetch roles";
      throw new Error(message);
    }
  },

  createRole: async (roleData) => {
    try {
      const response = await api.post(
        `${API_BASE}/api/v1/rbac/roles`,
        roleData
      );
      return response.data;
    } catch (error) {
      const message = error?.response?.data?.message || "Failed to create role";
      throw new Error(message);
    }
  },

  updateRole: async (roleName, updates) => {
    try {
      const response = await api.put(
        `${API_BASE}/api/v1/rbac/roles/${encodeURIComponent(roleName)}`,
        updates
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to update role");
    }
  },

  activateRole: async (roleName) => {
    try {
      const response = await api.patch(
        `${API_BASE}/api/v1/rbac/roles/${encodeURIComponent(roleName)}/activate`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to activate role");
    }
  },

  deactivateRole: async (roleName) => {
    try {
      const response = await api.patch(
        `${API_BASE}/api/v1/rbac/roles/${encodeURIComponent(
          roleName
        )}/deactivate`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to deactivate role");
    }
  },

  deleteRole: async (roleName) => {
    try {
      const response = await api.delete(
        `${API_BASE}/api/v1/rbac/roles/${roleName}`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to delete role");
    }
  },

  // User role management
  getUserRoles: async (userId) => {
    try {
      const response = await api.get(
        `${API_BASE}/api/v1/rbac/users/${userId}/roles`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch user roles");
    }
  },

  assignUserRole: async (userId, role) => {
    try {
      const response = await api.post(
        `${API_BASE}/api/v1/rbac/users/${userId}/roles`,
        { role }
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to assign role to user");
    }
  },

  removeUserRole: async (userId, role) => {
    try {
      const response = await api.delete(
        `${API_BASE}/api/v1/rbac/users/${userId}/roles/${role}`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to remove role from user");
    }
  },

  // Permission management
  getRolePermissions: async (role) => {
    try {
      const response = await api.get(
        `${API_BASE}/api/v1/rbac/roles/${role}/permissions`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch role permissions");
    }
  },

  addPermission: async (permissionData) => {
    try {
      const response = await api.post(
        `${API_BASE}/api/v1/rbac/permissions`,
        permissionData
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to add permission");
    }
  },

  removePermission: async (permissionData) => {
    try {
      const response = await api.delete(`${API_BASE}/api/v1/rbac/permissions`, {
        data: permissionData,
      });
      return response.data;
    } catch (error) {
      throw new Error("Failed to remove permission");
    }
  },

  // Policy management
  getPolicies: async () => {
    try {
      const response = await api.get(`${API_BASE}/api/v1/rbac/policies`);
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch policies");
    }
  },

  // Health check
  healthCheck: async () => {
    try {
      const response = await api.get(`${API_BASE}/health`);
      return response.data;
    } catch (error) {
      throw new Error("Service health check failed");
    }
  },
  externalRoleMapping :async (mappingData)=>{
    try {
      const response = await api.post(
        `${API_BASE}/api/v1/rbac/catalog/external-user-role-mappings`,
        mappingData
      );
      return response.data;
    } catch (error) {
      const message = error?.response?.data?.message || "Failed to create role";
      throw new Error(message);
    }

  },
  updateExternalRoleMapping : async(roleID , updates)=>{
    try {
      const response = await api.patch(
        `${API_BASE}/api/v1/rbac/catalog/external-user-role-mappings/role/${roleID}`,
        updates
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to update role");
    }

  },

  /** DELETE ?external_user_id=&role_id= */
  deleteExternalRoleMapping: async (externalUserId, roleId) => {
    try {
      const response = await api.delete(
        `${API_BASE}/api/v1/rbac/catalog/external-user-role-mappings`,
        {
          params: {
            external_user_id: externalUserId,
            role_id: roleId,
          },
        }
      );
      return response.data;
    } catch (error) {
      if (error?.response?.status === 404) {
        return null;
      }
      const message =
        error?.response?.data?.message ||
        "Failed to delete external user role mapping";
      throw new Error(message);
    }
  },
};

export default api;
