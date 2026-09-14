// import React, { useState } from 'react';
// import { Table, ConfirmDialog, useSharedUser } from '@tb/cybersio-platform-shared';
// import toast from 'react-hot-toast';
// import Header from '../../components/header/Header';
// import { reportHistoryHeaderCells } from '../../components/headerCells/ReportsHeaderCells';
// import { ADMIN_ROLES } from './helper/reportsConfig';
// import { handleHistoryDownload } from './helper/reportDownload';
// import { deleteData } from '../../components/api/fetchApi';
// import { API } from '../../components/api/main';

// const PRODUCT_SOURCES = [
//   { value: 'siem', label: 'tbSIEM' },
//   { value: 'soar', label: 'tbSOAR' },
// ];

// export default function ReportHistory() {
//   const [productSource, setProductSource] = useState('siem');
//   const [refreshTrigger, setRefreshTrigger] = useState(false);
//   const [loadingById, setLoadingById] = useState({});
//   const [confirmOpen, setConfirmOpen] = useState(false);
//   const [pendingReportId, setPendingReportId] = useState(null);
//   const [deleteLoading, setDeleteLoading] = useState(false);

//   const isSiem = productSource === 'siem';

//   // Same RBAC gate as SIEM: only admin roles see delete.
//   const { user_info, userProfile } = useSharedUser();
//   const roles = userProfile?.catalog_permissions?.map(
//     (itm) => itm?.permission_name?.replace('cyb.', ''),
//   );
//   const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
//   const hasPermissions = userRoles?.some((role) => ADMIN_ROLES.includes(role));

//   const historyApiEndpoint = isSiem
//     ? API.SIEM_REPORT_HISTORY
//     : API.SOAR_REPORT_HISTORY;

//   const handleProductSourceChange = (value) => {
//     setProductSource(value);
//     setConfirmOpen(false);
//     setPendingReportId(null);
//     // Table fetch effect keys off refreshTrigger (apiEndpoint alone is not a dep).
//     setRefreshTrigger((prev) => !prev);
//   };

//   const setRowLoading = (reportId, isLoading) => {
//     setLoadingById((prev) => ({ ...prev, [reportId]: isLoading }));
//   };

//   const handleDownload = async (rowOrId) => {
//     const reportId = typeof rowOrId === 'object'
//       ? (rowOrId?.uuid || rowOrId?.id || rowOrId?._id)
//       : rowOrId;
//     if (!reportId) return;

//     const reportType = typeof rowOrId === 'object' ? rowOrId?.report_type : undefined;
//     const downloadPath = isSiem
//       ? API.SIEM_REPORT_HISTORY_ITEM(reportId)
//       : API.SOAR_REPORT_HISTORY_DOWNLOAD(reportId);

//     setRowLoading(reportId, true);
//     try {
//       await handleHistoryDownload(downloadPath, { reportType });
//     } catch (e) {
//       toast.error(e?.response?.data?.message || e?.message || 'Download failed');
//     } finally {
//       setRowLoading(reportId, false);
//     }
//   };

//   const onDeleteClick = (reportId) => {
//     setPendingReportId(reportId);
//     setConfirmOpen(true);
//   };

//   const handleDelete = async () => {
//     const reportId = pendingReportId;
//     if (!reportId) return;

//     setDeleteLoading(true);
//     setRowLoading(reportId, true);
//     try {
//       const url = isSiem
//         ? API.SIEM_REPORT_HISTORY_ITEM(reportId)
//         : API.SOAR_REPORT_HISTORY_ITEM(reportId);
//       const response = await deleteData(url);
//       toast.success(response?.message || 'Report deleted successfully');
//       setRefreshTrigger((prev) => !prev);
//     } catch (e) {
//       toast.error(e?.response?.data?.message || e?.message || 'Delete failed');
//     } finally {
//       setRowLoading(reportId, false);
//       setDeleteLoading(false);
//       setPendingReportId(null);
//       setConfirmOpen(false);
//     }
//   };

//   return (
//     <div className="space-y-5">
//       <Header
//         heading="Report History"
//         description={
//           isSiem
//             ? 'Past tbSIEM downloads and generated report packages.'
//             : 'Past tbSOAR downloads and generated report packages.'
//         }
//         actions={(
//           <select
//             value={productSource}
//             onChange={(e) => handleProductSourceChange(e.target.value)}
//             aria-label="Report product source"
//             className="min-w-[140px] px-3 py-2 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
//           >
//             {PRODUCT_SOURCES.map((opt) => (
//               <option key={opt.value} value={opt.value}>
//                 {opt.label}
//               </option>
//             ))}
//           </select>
//         )}
//       />

//       <Table
//         key={productSource}
//         columns={reportHistoryHeaderCells(
//           handleDownload,
//           onDeleteClick,
//           hasPermissions,
//           loadingById,
//           productSource,
//         )}
//         apiEndpoint={historyApiEndpoint}
//         pagination
//         max={10}
//         showTotal
//         totalLabel="Total Reports"
//         refreshTrigger={refreshTrigger}
//         showColumnSelector={false}
//         emptyMessage={
//           isSiem
//             ? 'No SIEM reports generated yet'
//             : 'No SOAR reports generated yet'
//         }
//         rowIdKey={isSiem ? 'id' : 'uuid'}
//       />

//       <ConfirmDialog
//         open={confirmOpen}
//         title="Delete Report"
//         message="Are you sure you want to delete this report?"
//         onCancel={() => {
//           setPendingReportId(null);
//           setConfirmOpen(false);
//         }}
//         onConfirm={handleDelete}
//         buttonText="Delete"
//         loading={deleteLoading}
//         loadingText="Deleting..."
//       />
//     </div>
//   );
// }
import React, { useState } from 'react';
import { Table, ConfirmDialog, useSharedUser } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import Header from '../../components/header/Header';
import { reportHistoryHeaderCells } from '../../components/headerCells/ReportsHeaderCells';
import { ADMIN_ROLES } from './helper/reportsConfig';
import { handleHistoryDownload } from './helper/reportDownload';
import { deleteData } from '../../components/api/fetchApi';
import { API } from '../../components/api/main';

const PRODUCT_SOURCES = [
  { value: 'siem', label: 'tbSIEM' },
  { value: 'soar', label: 'tbSOAR' },
];

export default function ReportHistory() {
  const [productSource, setProductSource] = useState('siem');
  const [refreshTrigger, setRefreshTrigger] = useState(false);
  const [loadingById, setLoadingById] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingReportId, setPendingReportId] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const isSiem = productSource === 'siem';

  // Same RBAC gate as SIEM: only admin roles see delete.
  const { user_info, userProfile } = useSharedUser();
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace('cyb.', ''),
  );
  const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
  const hasPermissions = userRoles?.some((role) => ADMIN_ROLES.includes(role));

  const historyApiEndpoint = isSiem
    ? API.SIEM_REPORT_HISTORY
    : API.SOAR_REPORT_HISTORY;

  const handleProductSourceChange = (value) => {
    setProductSource(value);
    setConfirmOpen(false);
    setPendingReportId(null);
    // Table fetch effect keys off refreshTrigger (apiEndpoint alone is not a dep).
    setRefreshTrigger((prev) => !prev);
  };

  const setRowLoading = (reportId, isLoading) => {
    setLoadingById((prev) => ({ ...prev, [reportId]: isLoading }));
  };

  const handleDownload = async (rowOrId) => {
    const reportId = typeof rowOrId === 'object'
      ? (rowOrId?.uuid || rowOrId?.id || rowOrId?._id)
      : rowOrId;
    if (!reportId) return;

    const reportType = typeof rowOrId === 'object' ? rowOrId?.report_type : undefined;
    const downloadPath = isSiem
      ? API.SIEM_REPORT_HISTORY_ITEM(reportId)
      : API.SOAR_REPORT_HISTORY_DOWNLOAD(reportId);

    setRowLoading(reportId, true);
    try {
      await handleHistoryDownload(downloadPath, { reportType });
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Download failed');
    } finally {
      setRowLoading(reportId, false);
    }
  };

  const onDeleteClick = (reportId) => {
    setPendingReportId(reportId);
    setConfirmOpen(true);
  };

  const handleDelete = async () => {
    const reportId = pendingReportId;
    if (!reportId) return;

    setDeleteLoading(true);
    setRowLoading(reportId, true);
    try {
      const url = isSiem
        ? API.SIEM_REPORT_HISTORY_ITEM(reportId)
        : API.SOAR_REPORT_HISTORY_ITEM(reportId);
      const response = await deleteData(url);
      toast.success(response?.message || 'Report deleted successfully');
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Delete failed');
    } finally {
      setRowLoading(reportId, false);
      setDeleteLoading(false);
      setPendingReportId(null);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <Header
        heading="Report History"
        description={
          isSiem
            ? 'Past tbSIEM downloads and generated report packages.'
            : 'Past tbSOAR downloads and generated report packages.'
        }
        actions={(
          <select
            value={productSource}
            onChange={(e) => handleProductSourceChange(e.target.value)}
            aria-label="Report product source"
            className="min-w-[140px] px-3 py-2 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm outline-none focus:ring-1 focus:ring-cyan-500/60"
          >
            {PRODUCT_SOURCES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      />

      <Table
        key={productSource}
        columns={reportHistoryHeaderCells(
          handleDownload,
          onDeleteClick,
          hasPermissions,
          loadingById,
          productSource,
        )}
        apiEndpoint={historyApiEndpoint}
        pagination
        max={10}
        showTotal
        totalLabel="Total Reports"
        refreshTrigger={refreshTrigger}
        showColumnSelector={false}
        emptyMessage={
          isSiem
            ? 'No SIEM reports generated yet'
            : 'No SOAR reports generated yet'
        }
        rowIdKey={isSiem ? 'id' : 'uuid'}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Report"
        message="Are you sure you want to delete this report?"
        onCancel={() => {
          setPendingReportId(null);
          setConfirmOpen(false);
        }}
        onConfirm={handleDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />
    </div>
  );
}
