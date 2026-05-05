// import React, { useEffect, useState } from "react";
// import { Modal, FormMultiSelect, FormSelect, Loader } from "@tb/cybersio-platform-shared";
// import toast from "react-hot-toast";

// import { getApiData, patchApiData } from "../../utils/api_new";
// import ActionsSelector from "./ActionsSelector";
// import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

// const LIMIT = 20;

// const CreateAssetPermission = ({
//   isOpen,
//   setIsOpen,
//   setReload,
//   isLoading,
//   editMode = false,
//   initialData = null, // { user_groups: [], assets: [] }
// }) => {
//   const [processing, setProcessing] = useState(false);

//   /* ================= FORM ================= */
//   const [formValues, setFormValues] = useState({
//     user: "",
//     user_groups: [],
//     assets: [],
//     systemActions: [],
//   });

//   // Store original data for comparison
//   const [originalData, setOriginalData] = useState({
//     user_groups: [],
//     assets: [],
//   });

//   /* ================= USERS ================= */
//   const [users, setUsers] = useState([]);

//   /* ================= USER GROUPS ================= */
//   const [allGroups, setAllGroups] = useState([]);
//   const [groups, setGroups] = useState([]);
//   const [groupPage, setGroupPage] = useState(0);
//   const [groupSearch, setGroupSearch] = useState("");

//   /* ================= ASSETS ================= */
//   const [allAssets, setAllAssets] = useState([]);
//   const [assets, setAssets] = useState([]);
//   const [assetPage, setAssetPage] = useState(0);

//   /* ================= FETCH USERS ================= */
//   const fetchUsers = async () => {
//     const res = await getApiData(PAM_BACKEND_API.SEARCH_USERS());
//     setUsers(
//       Object.values(res?.data || {}).map((u) => ({
//         label: u.username,
//         value: u.username,
//       }))
//     );
//   };

//   /* ================= FETCH USER GROUPS ================= */
//   const fetchGroups = async () => {
//     const res = await getApiData(PAM_BACKEND_API.SEARCH_GROUPS());
//     const mapped = Object.values(res?.data || {}).map((g) => ({
//       label: g.identifier,
//       value: g.identifier,
//     }));
//     setAllGroups(mapped);
//     setGroups(mapped.slice(0, LIMIT));
//   };

//   /* ================= FETCH ASSETS ================= */
//   const extractAssets = (node, result = []) => {
//     node?.childConnections?.forEach((c) =>
//       result.push({
//         label: c.name,
//         value: c.identifier,
//         type: "connection",
//       })
//     );
//     node?.childConnectionGroups?.forEach((g) => {
//       result.push({
//         label: g.name,
//         value: g.identifier,
//         type: "connectionGroup",
//       });
//       extractAssets(g, result);
//     });
//     return result;
//   };

//   const fetchAssets = async () => {
//     const res = await getApiData(PAM_BACKEND_API.WORKBENCH);
//     const mapped = extractAssets(res?.data || {});
//     setAllAssets(mapped);
//     setAssets(mapped.slice(0, LIMIT));
//   };

//   /* ================= INIT ================= */
//   useEffect(() => {
//     fetchUsers();
//     fetchGroups();
//     fetchAssets();
//   }, []);

//   /* ================= LOAD INITIAL DATA IN EDIT MODE ================= */
//   useEffect(() => {
//     if (editMode && initialData) {
//       setFormValues({
//         user: initialData.user || "",
//         user_groups: initialData.user_groups || [],
//         assets: initialData.assets || [],
//         systemActions: initialData.systemActions || [],
//       });
//       setOriginalData({
//         user_groups: initialData.user_groups || [],
//         assets: initialData.assets || [],
//       });
//     }
//   }, [editMode, initialData]);

//   /* ================= GROUP SEARCH ================= */
//   useEffect(() => {
//     setGroups(
//       allGroups
//         .filter((g) => g.label.toLowerCase().includes(groupSearch.toLowerCase()))
//         .slice(0, LIMIT)
//     );
//     setGroupPage(0);
//   }, [groupSearch, allGroups]);

//   const loadMoreGroups = () => {
//     const start = (groupPage + 1) * LIMIT;
//     setGroups((p) => [...p, ...allGroups.slice(start, start + LIMIT)]);
//     setGroupPage((p) => p + 1);
//   };

//   /* ================= PAYLOAD BUILDERS ================= */
//   // 1️⃣ USER PERMISSIONS API
//   const buildUserPermissionPayload = () => {
//     const payload = [];
//     // connections
//     formValues.assets
//       .filter((a) => a.type === "connection")
//       .forEach((c) => {
//         payload.push({
//           op: "add",
//           path: `/connectionPermissions/${c.value}`,
//           value: "READ",
//         });
//       });
//     // system permissions
//     formValues.systemActions.forEach((perm) => {
//       payload.push({
//         op: "add",
//         path: "/systemPermissions",
//         value: perm,
//       });
//     });
//     return payload;
//   };

//   // 2️⃣ CONNECTION GROUP PERMISSIONS API
//   const buildConnectionGroupPayload = () => {
//     if (!editMode) {
//       // Create mode - all additions
//       return formValues.assets
//         .filter((a) => a.type === "connectionGroup")
//         .map((g) => ({
//           op: "add",
//           path: `/connectionGroupPermissions/${g.value}`,
//           value: "READ",
//         }));
//     }

//     // Edit mode - calculate additions and removals
//     const payload = [];
//     const currentAssets = formValues.assets.filter((a) => a.type === "connectionGroup");
//     const originalAssets = originalData.assets.filter((a) => a.type === "connectionGroup");

//     const currentValues = currentAssets.map((a) => a.value);
//     const originalValues = originalAssets.map((a) => a.value);

//     // Find removed items
//     originalValues.forEach((value) => {
//       if (!currentValues.includes(value)) {
//         payload.push({
//           op: "remove",
//           path: `/connectionGroupPermissions/${value}`,
//         });
//       }
//     });

//     // Find added items
//     currentValues.forEach((value) => {
//       if (!originalValues.includes(value)) {
//         payload.push({
//           op: "add",
//           path: `/connectionGroupPermissions/${value}`,
//           value: "READ",
//         });
//       }
//     });

//     return payload;
//   };

//   // 3️⃣ USER → GROUP API
//   const buildUserGroupPayload = () => {
//     if (!editMode) {
//       // Create mode - all additions
//       return formValues.user_groups.map((g) => ({
//         op: "add",
//         path: "/",
//         value: g.value,
//       }));
//     }

//     // Edit mode - calculate additions and removals
//     const payload = [];
//     const currentGroups = formValues.user_groups.map((g) => g.value);
//     const originalGroups = originalData.user_groups.map((g) => g.value);

//     // Find removed groups
//     originalGroups.forEach((value) => {
//       if (!currentGroups.includes(value)) {
//         payload.push({
//           op: "remove",
//           path: "/",
//           value: value,
//         });
//       }
//     });

//     // Find added groups
//     currentGroups.forEach((value) => {
//       if (!originalGroups.includes(value)) {
//         payload.push({
//           op: "add",
//           path: "/",
//           value: value,
//         });
//       }
//     });

//     return payload;
//   };

//   /* ================= SUBMIT ================= */
//   const handleSubmit = async () => {
//     if (!formValues.user) {
//       toast.error("Select a user");
//       return;
//     }

//     try {
//       setProcessing(true);

//       const userPermPayload = buildUserPermissionPayload();
//       const connGroupPayload = buildConnectionGroupPayload();
//       const userGroupPayload = buildUserGroupPayload();

//       // 1️⃣ USER PERMISSIONS
//       if (userPermPayload.length) {
//         await patchApiData(
//           PAM_BACKEND_API.USER_PERMISSIONS(formValues.user),
//           userPermPayload
//         );
//       }

//       // 2️⃣ USER → GROUPS
//       if (userGroupPayload.length) {
//         await patchApiData(
//           PAM_BACKEND_API.USER_GROUPS(formValues.user),
//           userGroupPayload
//         );
//       }

//       // 3️⃣ CONNECTION GROUP PERMISSIONS
//       if (connGroupPayload.length) {
//         await patchApiData(
//           PAM_BACKEND_API.USER_GROUPS(formValues.user),
//           connGroupPayload
//         );
//       }

//       toast.success(
//         editMode
//           ? "Permissions updated successfully"
//           : "Permissions applied successfully"
//       );
//       setReload?.((p) => !p);
//       setIsOpen(false);
//     } catch (err) {
//       console.error(err);
//       toast.error("Failed to apply permissions");
//     } finally {
//       setProcessing(false);
//     }
//   };

//   /* ================= UI ================= */
//   return (
//     <Modal
//       isOpen={isOpen}
//       onClose={() => setIsOpen(false)}
//       title={editMode ? "Edit Asset Permission" : "Create Asset Permission"}
//     >
//       {isLoading ? (
//         <Loader />
//       ) : (
//         <div>
//           <FormSelect
//             label="User"
//             options={users}
//             value={formValues.user}
//             disabled={editMode} // Can't change user in edit mode
//             onChange={(e) =>
//               setFormValues((p) => ({ ...p, user: e.target.value }))
//             }
//           />

//           <FormMultiSelect
//             label="User Groups"
//             options={groups}
//             value={formValues.user_groups}
//             onLoadMore={loadMoreGroups}
//             onSearch={setGroupSearch}
//             onChange={(v) => setFormValues((p) => ({ ...p, user_groups: v }))}
//           />

//           <FormMultiSelect
//             label="Assets"
//             options={assets}
//             value={formValues.assets}
//             onLoadMore={() =>
//               setAssets((p) => [
//                 ...p,
//                 ...allAssets.slice(p.length, p.length + LIMIT),
//               ])
//             }
//             onChange={(v) => setFormValues((p) => ({ ...p, assets: v }))}
//           />

//           <ActionsSelector
//             value={formValues.systemActions}
//             onChange={(v) => setFormValues((p) => ({ ...p, systemActions: v }))}
//           />

//           <div>
//             <button onClick={() => setIsOpen(false)}>Cancel</button>
//             <button onClick={handleSubmit} disabled={processing}>
//               {processing ? "Processing..." : editMode ? "Update" : "Save"}
//             </button>
//           </div>
//         </div>
//       )}
//     </Modal>
//   );
// };

// export default CreateAssetPermission;