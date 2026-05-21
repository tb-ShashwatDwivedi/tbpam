import {
  FormMultiSelect,
} from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { getApiData, patchApiData } from "../../utils/api_new";
import { parseErrorMessage } from "../../utils/errorHandler";
import ActionsSelector from "./ActionsSelector";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { useState, useEffect, useRef } from "react";

const LIMIT = 20;

const CreateAssetPermission = ({ setReload }) => {
  const [processing, setProcessing] = useState(false);
  const hasLoadedUserData = useRef(false);

  /* ================= FORM ================= */
  const [formValues, setFormValues] = useState({
    user: "",
    assets: [],
    systemActions: [],
  });

  const [originalData, setOriginalData] = useState({
    assets: [],
    systemActions: [],
  });

  /* ================= USERS ================= */
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(1);

  /* ================= ASSETS ================= */
  const [allAssets, setAllAssets] = useState([]);
  const [assets, setAssets] = useState([]);
  const [assetPage, setAssetPage] = useState(0);
  const [assetSearch, setAssetSearch] = useState("");

  /* ================= FETCH USERS ================= */
  const fetchUsers = async (search = "", page = 0, append = false) => {
    try {
      const res = await getApiData(
        PAM_BACKEND_API.SEARCH_USERS(page, LIMIT, search)
      );
      const raw = res?.data;
      const list = Array.isArray(raw) ? raw : Object.values(raw || {});
      const mapped = list.map((u) => {
        const fullName = u?.attributes?.["guac-full-name"];
        return {
          label: fullName ?? u.username ?? String(u.id ?? ""),
          value: u.username ?? String(u.id ?? ""),
        };
      });
      const totalPages = res?.pagination?.totalPages ?? 1;
      if (append) {
        setUsers((prev) => [...prev, ...mapped]);
      } else {
        setUsers(mapped);
      }
      setUserPage(page);
      setUserTotalPages(totalPages);
    } catch (err) {
      console.error("Error fetching users:", err);
      if (!append) {
        setUsers([]);
        setUserPage(0);
        setUserTotalPages(1);
      }
    }
  };

  const loadMoreUsers = () => {
    if (userPage + 1 < userTotalPages) {
      fetchUsers(userSearch, userPage + 1, true);
    }
  };

  /* ================= FETCH ASSETS ================= */
  const extractAssets = (node, result = []) => {
    node?.childConnections?.forEach((c) =>
      result.push({
        label: c.name,
        value: String(c.identifier),
        type: "connection",
      })
    );
    node?.childConnectionGroups?.forEach((g) => {
      result.push({
        label: g.name,
        value: String(g.identifier),
        type: "connectionGroup",
      });
      extractAssets(g, result);
    });
    return result;
  };

  const fetchAssets = async () => {
    const res = await getApiData(PAM_BACKEND_API.WORKBENCHASSET);
    const tree = res?.data ?? res ?? {};
    const mapped = extractAssets(tree);
    setAllAssets(mapped);
    setAssets(mapped.slice(0, LIMIT));
    setAssetPage(0);
  };

  const loadMoreAssets = () => {
    const start = (assetPage + 1) * LIMIT;
    const filtered = assetSearch
      ? allAssets.filter((a) =>
          a.label.toLowerCase().includes(assetSearch.toLowerCase())
        )
      : allAssets;
    setAssets((p) => [...p, ...filtered.slice(start, start + LIMIT)]);
    setAssetPage((p) => p + 1);
  };

  /* ================= ASSET SEARCH ================= */
  useEffect(() => {
    const filtered = assetSearch
      ? allAssets.filter((a) =>
          a.label.toLowerCase().includes(assetSearch.toLowerCase())
        )
      : allAssets;
    setAssets(filtered.slice(0, LIMIT));
    setAssetPage(0);
  }, [assetSearch, allAssets]);

  /* ================= INIT ================= */
  useEffect(() => {
    fetchUsers("", 0);
    fetchAssets();
  }, []);

  /* ================= USER SEARCH ================= */
  const isInitialUserSearch = useRef(true);
  useEffect(() => {
    if (isInitialUserSearch.current) {
      isInitialUserSearch.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchUsers(userSearch, 0);
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearch]);

  /* ================= EDIT USER PREFILL ================= */
  const fetchEditUserDetails = async (username) => {
    try {
      const res = await getApiData(PAM_BACKEND_API.EDIT_USER(username));
      const data = res?.data;

      if (!data) {
        setOriginalData({ assets: [], systemActions: [] });
        return;
      }

      const { user_permissions } = data;
      const { user_effective_connections }=data;
      const connections = user_effective_connections || [];

      const connectionIds = connections.map(item => item.connection_id);
      console.log(connectionIds)
      const connectionGroupIds = Object.keys(
        user_permissions?.connectionGroupPermissions || {}
      );
      const prefilledAssets = allAssets.filter(
        (a) =>
          (a.type === "connection" &&
            connectionIds.includes(Number(a.value))) ||
          (a.type === "connectionGroup" &&
            connectionGroupIds.includes(String(a.value)))
      );

      const systemPerms = user_permissions?.systemPermissions || [];

      setOriginalData({
        assets: prefilledAssets,
        systemActions: systemPerms,
      });

      setFormValues((p) => ({
        ...p,
        assets: prefilledAssets,
        systemActions: systemPerms,
      }));
    } catch (err) {
      console.error(err);
      toast.error("Failed to fetch user permissions");
    }
  };

  useEffect(() => {
    if (
      formValues.user &&
      allAssets.length &&
      !hasLoadedUserData.current
    ) {
      hasLoadedUserData.current = true;
      fetchEditUserDetails(formValues.user);
    }
  }, [formValues.user, allAssets]);

  /* ================= PAYLOAD BUILDERS ================= */

  const buildUserPermissionPayload = () => {
    const payload = [];

    const currentConnections = formValues.assets.filter((a) => a.type === "connection");
    const originalConnections = originalData.assets.filter((a) => a.type === "connection");
    const currentConnValues = currentConnections.map((c) => c.value);
    const originalConnValues = originalConnections.map((c) => c.value);

    originalConnValues.forEach((value) => {
      if (!currentConnValues.includes(value)) {
        payload.push({ op: "remove", path: `/connectionPermissions/${value}`, value: "READ" });
      }
    });
    currentConnValues.forEach((value) => {
      if (!originalConnValues.includes(value)) {
        payload.push({ op: "add", path: `/connectionPermissions/${value}`, value: "READ" });
      }
    });

    const currentSysPerms = formValues.systemActions;
    const originalSysPerms = originalData.systemActions;

    originalSysPerms.forEach((perm) => {
      if (!currentSysPerms.includes(perm)) {
        payload.push({ op: "remove", path: "/systemPermissions", value: perm });
      }
    });
    currentSysPerms.forEach((perm) => {
      if (!originalSysPerms.includes(perm)) {
        payload.push({ op: "add", path: "/systemPermissions", value: perm });
      }
    });

    return payload;
  };

  const buildConnectionGroupPayload = () => {
    const payload = [];
    const currentAssets = formValues.assets.filter((a) => a.type === "connectionGroup");
    const originalAssets = originalData.assets.filter((a) => a.type === "connectionGroup");
    const currentValues = currentAssets.map((a) => a.value);
    const originalValues = originalAssets.map((a) => a.value);

    originalValues.forEach((value) => {
      if (!currentValues.includes(value)) {
        payload.push({ op: "remove", path: `/connectionGroupPermissions/${value}`, value: "READ" });
      }
    });
    currentValues.forEach((value) => {
      if (!originalValues.includes(value)) {
        payload.push({ op: "add", path: `/connectionGroupPermissions/${value}`, value: "READ" });
      }
    });

    return payload;
  };

  /* ================= SUBMIT ================= */
  const handleSubmit = async () => {
    if (!formValues.user) {
      toast.error("Please select a user");
      return;
    }

    try {
      setProcessing(true);

      const userPermPayload = buildUserPermissionPayload();
      const groupPermPayload = buildConnectionGroupPayload();

      if (userPermPayload.length) {
        await patchApiData(
          PAM_BACKEND_API.USER_PERMISSIONS(formValues.user),
          userPermPayload
        );
      }
      if (groupPermPayload.length) {
        await patchApiData(
          PAM_BACKEND_API.USER_CONNECTION_GROUP_PERMISSIONS(formValues.user),
          groupPermPayload
        );
      }

      toast.success("Permissions saved successfully");
      setReload?.((p) => !p);
    } catch (err) {
      console.error(err);
      toast.error(parseErrorMessage(err, "Failed to save permissions"));
    } finally {
      setProcessing(false);
    }
  };

  /* ================= UI ================= */
  return (
    <>
      <p className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
        Permissions
      </p>
      <p className="text-lg text-gray-500 dark:text-gray-400 mb-4">
        Create and Manage permissions
      </p>
      <div className="space-y-4">
        <FormMultiSelect
          label="User *"
          options={users}
          value={
            formValues.user
              ? [
                  users.find((u) => u.value === formValues.user) || {
                    value: formValues.user,
                    label: formValues.user,
                  },
                ]
              : []
          }
          onChange={(v) => {
            hasLoadedUserData.current = false;
            setOriginalData({ assets: [], systemActions: [] });
            const newUser = v?.length ? v[v.length - 1].value : "";
            setFormValues({ user: newUser, assets: [], systemActions: [] });
          }}
          searchable
          infiniteScroll
          hasMore={userPage + 1 < userTotalPages}
          onSearch={setUserSearch}
          onLoadMore={loadMoreUsers}
          placeholder="Select user"
          maxDisplay={1}
        />

        <FormMultiSelect
          label="Assets (Connections / Groups)"
          options={assets}
          value={formValues.assets}
          searchable
          infiniteScroll
          hasMore={
            (assetPage + 1) * LIMIT <
            (assetSearch
              ? allAssets.filter((a) =>
                  a.label.toLowerCase().includes(assetSearch.toLowerCase())
                ).length
              : allAssets.length)
          }
          onSearch={setAssetSearch}
          onLoadMore={loadMoreAssets}
          onChange={(v) => setFormValues((p) => ({ ...p, assets: v }))}
        />

        <ActionsSelector
          selected={formValues.systemActions}
          onChange={(v) => setFormValues((p) => ({ ...p, systemActions: v }))}
        />

        <div className="flex justify-end gap-2 pt-4">
          <button
            className="bg-blue-600 text-white px-4 py-2 rounded disabled:opacity-50"
            onClick={handleSubmit}
            disabled={processing}
          >
            {processing ? "Processing..." : "Save"}
          </button>
        </div>
      </div>
    </>
  );
};

export default CreateAssetPermission;