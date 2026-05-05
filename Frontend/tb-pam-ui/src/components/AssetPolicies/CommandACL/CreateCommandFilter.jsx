import React, { useState, useEffect } from "react";
import {
  Modal,
  FormInput,
  FormTextarea,
  FormRadio,
  FormMultiSelect,
  Loader,
} from "@tb/cybersio-platform-shared";
import { getApiData, postApiData, putApiData } from "../../../utils/api_new.js";
import toast from "react-hot-toast";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api.js";
import { validateCommandFilter } from "../../../validations/index.js";

const LIMIT = 20;

const CreateCommandFilter = ({
  isOpen,
  setIsOpen,
  commandACLData = null,
  processing = false,
  isEdit = false,
  setIsEdit,
  setReload,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const [formValues, setFormValues] = useState({
    name: "",
    priority: null,
    user: "all",
    asset: "all",
    account: "@ALL",
    action: "reject",
    command_groups: [],
    accounts: [],
    users: [],
    assets: [],
    comment: "",
    is_active: "on",
  });

  const [users, setUsers] = useState([]);
  const [userPage, setUserPage] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");

  const [allOptions, setAllOptions] = useState({
    assets: [],
    accounts: [],
    commandGroups: [],
  });

  useEffect(() => {
    if (isEdit && commandACLData) {
      // Map accounts to objects with value and label for FormMultiSelect
      const mappedAccounts = (commandACLData?.accounts || []).map((acc) => ({
        value: acc,
        label: acc,
      }));
      
      // Map users and assets from API data
      const mappedUsers = (commandACLData?.users?.ids || []).map((id) => ({
        value: id,
        label: id,
      }));
      
      const mappedAssets = (commandACLData?.assets?.ids || []).map((id) => ({
        value: id,
        label: id,
      }));
      
      setFormValues({
        name: commandACLData?.name,
        priority: commandACLData?.priority,
        comment: commandACLData?.comment,
        action: commandACLData?.action?.value,
        command_groups: commandACLData?.command_groups?.map((i) => ({
          value: i.id,
          label: i.name,
        })),
        is_active: commandACLData?.is_active ? "on" : "off",
        user: commandACLData?.users?.type,
        asset: commandACLData?.assets?.type,
        account: commandACLData?.accounts?.[0] === "@All" ? "@ALL" : "ids",
        users: mappedUsers,
        assets: mappedAssets,
        accounts: mappedAccounts,
      });
    } else if (!isEdit) {
      // Reset form when not in edit mode
      setFormValues({
        name: "",
        priority: null,
        user: "all",
        asset: "all",
        account: "@ALL",
        action: "reject",
        command_groups: [],
        accounts: [],
        users: [],
        assets: [],
        comment: "",
        is_active: "on",
      });
    }
  }, [isEdit, commandACLData]);

  const fetchUsers = async (pageNo = 0, searchText = "") => {
    if (loadingUsers) return;

    setLoadingUsers(true);
    try {
      const res = await getApiData(
        `${PAM_BACKEND_API.USERS}?search=${encodeURIComponent(
          searchText
        )}&page=${pageNo}&limit=${LIMIT}`
      );

      const mapped =
        res?.data?.map((u) => ({
          label: u.name,
          value: u.id,
        })) || [];

      setUsers((prev) => (pageNo === 0 ? mapped : [...prev, ...mapped]));
      setUserPage(pageNo);
      setUserTotalPages(res?.pagination?.totalPages || 1);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchStaticOptions = async () => {
    try {
      const [assetsRes, accountsRes, commandGroupsRes] =
        await Promise.allSettled([
          getApiData(PAM_BACKEND_API.ASSETS_LIST),
          postApiData(PAM_BACKEND_API.ASSET_PERMISSIONS_SPECIFIED_ACCOUNTS, {}),
          getApiData(PAM_BACKEND_API.COMMAND_GROUPS),
        ]);

      if (assetsRes.status === "fulfilled") {
        setAllOptions((p) => ({
          ...p,
          assets:
            assetsRes.value?.data?.map((a) => ({
              label: a.name,
              value: a.id,
            })) || [],
        }));
      }

      if (accountsRes.status === "fulfilled") {
        setAllOptions((p) => ({
          ...p,
          accounts:
            accountsRes.value?.data?.map((a) => ({
              label: a,
              value: a,
            })) || [],
        }));
      }

      if (commandGroupsRes.status === "fulfilled") {
        setAllOptions((p) => ({
          ...p,
          commandGroups:
            commandGroupsRes.value?.data?.map((c) => ({
              label: c.name,
              value: c.id,
            })) || [],
        }));
      }
    } catch {}
  };

  useEffect(() => {
    fetchUsers(0, "");
    fetchStaticOptions();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchUsers(0, userSearch);
    }, 400);
    return () => clearTimeout(t);
  }, [userSearch]);

  const validateForm = async () => {
    const { isValid, errors: validationErrors } = await validateCommandFilter(formValues);
    setErrors(validationErrors);

    if (!isValid) {
      const requiredErrors = Object.values(validationErrors);
      toast.error(requiredErrors.join(", "));
      return false;
    }

    return true;
  };

  const handleChange = (key, value) => {
    setFormValues((p) => ({ ...p, [key]: value }));
    // Clear error for this field when user starts typing/selecting
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validate required fields using Yup
    if (!await validateForm()) {
      return;
    }

    try {
      setIsLoading(true);

      // Extract value from command_groups if they're objects
      const commandGroupsPayload = formValues.command_groups.map((i) => ({
        pk: i.value || i.id || i,
      }));

      // Extract value from accounts if they're objects
      const accountsPayload =
        formValues.account === "@ALL"
          ? ["@All"]
          : formValues.accounts.map((a) => a.value || a);

      const payload = {
        name: formValues.name,
        priority: formValues.priority,
        comment: formValues.comment,
        command_groups: commandGroupsPayload,
        accounts: accountsPayload,
        users: {
          type: formValues.user,
          ids: formValues.users.map((u) => u.value || u),
        },
        assets: {
          type: formValues.asset,
          ids: formValues.assets.map((a) => a.value || a),
        },
        action: {
          value: formValues.action,
          label:
            formValues.action.charAt(0).toUpperCase() +
            formValues.action.slice(1),
        },
        is_active: formValues.is_active === "on",
      };

      isEdit
        ? await putApiData(
            PAM_BACKEND_API.EDIT_COMMAND_FILTER(commandACLData?.id),
            payload
          )
        : await postApiData(PAM_BACKEND_API.CREATE_COMMAND_FILTER, payload);

      toast.success(
        `Command filter ${isEdit ? "updated" : "created"} successfully`
      );
      setIsOpen(false);
      isEdit && setIsEdit(false);
      setReload?.((p) => !p);
    } catch {
      toast.error(`Failed to ${isEdit ? "update" : "create"} command filter`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Modal
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false);
          isEdit && setIsEdit(false);
        }}
        title={`${isEdit ? "Edit" : "Create"} Command Filter`}
      >
        {processing || isLoading ? (
          <Loader />
        ) : (
          <>
            <FormInput
              className="mb-4"
              label="Name"
              value={formValues.name}
              onChange={(e) => handleChange("name", e.target.value)}
              required
            />
            {errors.name && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.name}
              </span>
            )}

            <FormInput
              label="Priority"
              type="number"
              value={formValues.priority}
              onChange={(e) => handleChange("priority", e.target.value)}
              onWheel={(e) => {
                e.preventDefault();
                e.target.blur();
              }}
              required
            />
            {errors.priority && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.priority}
              </span>
            )}

            <FormRadio
              label="User"
              options={[
                { label: "All User", value: "all" },
                { label: "Specific User", value: "ids" },
              ]}
              value={formValues.user}
              onChange={(e) => handleChange("user", e.target.value)}
              required
            />
            {errors.user && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.user}
              </span>
            )}

            {formValues.user === "ids" && (
              <>
                <FormMultiSelect
                  label="User"
                  options={users}
                  value={formValues.users}
                  onChange={(v) => handleChange("users", v || [])}
                  searchable
                  infiniteScroll
                  loading={loadingUsers}
                  hasMore={userPage + 1 < userTotalPages}
                  onSearch={setUserSearch}
                  onLoadMore={() => fetchUsers(userPage + 1, userSearch)}
                />
                {errors.users && (
                  <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                    {errors.users}
                  </span>
                )}
              </>
            )}

            <FormRadio
              label="Asset"
              options={[
                { label: "All Asset", value: "all" },
                { label: "Specific Asset", value: "ids" },
              ]}
              value={formValues.asset}
              onChange={(e) => handleChange("asset", e.target.value)}
              required
            />
            {errors.asset && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.asset}
              </span>
            )}

            {formValues.asset === "ids" && (
              <>
                <FormMultiSelect
                  label="Asset"
                  options={allOptions.assets}
                  value={formValues.assets}
                  onChange={(v) => handleChange("assets", v || [])}
                />
                {errors.assets && (
                  <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                    {errors.assets}
                  </span>
                )}
              </>
            )}

            <FormRadio
              label="Account"
              options={[
                { label: "All Account", value: "@ALL" },
                { label: "Specific Account", value: "ids" },
              ]}
              value={formValues.account}
              onChange={(e) => handleChange("account", e.target.value)}
              required
            />
            {errors.account && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.account}
              </span>
            )}

            {formValues.account === "ids" && (
              <>
                <FormMultiSelect
                  label="Account"
                  options={allOptions.accounts}
                  value={formValues.accounts}
                  onChange={(v) => handleChange("accounts", v || [])}
                />
                {errors.accounts && (
                  <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                    {errors.accounts}
                  </span>
                )}
              </>
            )}

            <FormRadio
              label="Action"
              options={[
                { label: "Reject", value: "reject" },
                { label: "Accept", value: "accept" },
                { label: "Warning", value: "warning" },
              ]}
              value={formValues.action}
              onChange={(e) => handleChange("action", e.target.value)}
              required
            />
            {errors.action && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.action}
              </span>
            )}

            <FormMultiSelect
              label="Command Group"
              options={allOptions.commandGroups}
              value={formValues.command_groups}
              onChange={(v) => handleChange("command_groups", v || [])}
            />
            {errors.command_groups && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.command_groups}
              </span>
            )}

            <FormRadio
              label="Is Active"
              options={[
                { label: "Active", value: "on" },
                { label: "Inactive", value: "off" },
              ]}
              value={formValues.is_active}
              onChange={(e) => handleChange("is_active", e.target.value)}
            />
            {errors.is_active && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.is_active}
              </span>
            )}

            <FormTextarea
              label="Comment"
              value={formValues.comment}
              onChange={(e) => handleChange("comment", e.target.value)}
            />
            {errors.comment && (
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.comment}
              </span>
            )}

            <div className="flex justify-end gap-2 m-2">
              <button className="btn btn-primary" type="submit">
                {isEdit ? "Update" : "Create"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setIsOpen(false);
                  isEdit && setIsEdit(false);
                }}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </Modal>
    </form>
  );
};

export default CreateCommandFilter;
