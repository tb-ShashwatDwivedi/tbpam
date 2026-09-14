// Anything exported from this file is importable by other in-browser modules.
// export function publicApiFunction() {}

// Import CSS to ensure styles are loaded
import "./index.css";
import "./styles/responsive.css";

// Single-spa lifecycle functions
import React from "react";
import ReactDOMClient from "react-dom/client";
import singleSpaReact from "single-spa-react";
import App from "./index";

const lifecycles = singleSpaReact({
  React,
  ReactDOMClient,
  rootComponent: App,
  errorBoundary(err, info, props) {
    return <div className="mt-16">Error: {err.message}</div>;
  },
});

// Export single-spa lifecycle functions
export const bootstrap = lifecycles.bootstrap;
export const mount = lifecycles.mount;
export const unmount = lifecycles.unmount;

export { userLogin, getLdapProviders, userSignup, mfaFetchEnrollment, mfaFetchQr, mfaVerifyEnrollment, mfaVerifyLogin, mfaAdminEnable, mfaAdminDisable, mfaAdminReset } from "./api/users/usersApi";
export {
  getTbiamRealms,
  getTbiamAuthUrl,
  completeTbiamSso,
  getTbiamLogoutUrl,
  persistTbiamLoginResponse,
  collectTbiamRoles,
  collectTbiamRolesFromKeycloakToken,
  decodeJwtPayload,
  readStoredUserInfo,
  syncTbiamSessionRoles,
  listTbiamRealmRoleNames,
  normalizeTbiamRoleKey,
  getPrimaryTbiamManagerRole,
  getPrimaryTbiamUserRole,
  toLegacyApiRealmRoleName,
  hasLegacyApiRealmRole,
  enrichUserWithTbiamRoles,
  getTbiamRoleTeamIndex,
  isTbiamManagerRoleName,
  isTbiamUserRoleName,
  hasTbiamManagerRole,
  hasTbiamUserRole,
  hasAnyDefinedTbiamAppRole,
  canAccessTbiamAdmin,
  canAccessIamUserRequestAccess,
  canAccessIamUserGrantAccess,
  isTbiamEndUserOnly,
  redirectByTbiamRoles,
} from "./api/users/tbiamSsoApi";
export {
  resolveSsoBackendUrl,
  getDefaultTbiamOAuthRedirectUri,
  resolveTbiamOAuthRedirectUri,
  getKeycloakSsoLoginRedirect,
  getKeycloakAuthUrl,
} from "./api/users/authIntegration";

// assets exports
export { default as Logo } from "./assets/cyber_new_logo.png";
export { default as tb_logo } from "./assets/logo/tb_logo.png";
export { default as client_logo } from "./assets/logo/client_logo.png";
export { default as logoDark } from "./assets/cyberlogo.png";
export { default as indiaMap } from "./assets/indiamap.png";
export { default as LogotbUpper } from "./assets/logo.jpg";
export { default as imgToBeUse } from "./assets/tbVA Logo new.JPG";
export { default as tb_white_logo } from "./assets/tb-logo-white.png";

// components exports
export {
  CustomButton,
  CustomButtonSecond,
  CustomIcon,
} from "./components/Buttons/Buttons";
export { default as SSOLoginButton } from "./components/Buttons/SSOLoginButton";
export { default as LabelToolTip } from "./components/LabelToolTip/LabelToolTip";
export { default as Toast } from "./components/Toast/Toast";
export { Badge, Typography, Button } from "./components/Wrappers/Wrappers";
export {
  Layout as CommonLayout,
  Header as CommonHeader,
  Sidebar as CommonSidebar,
} from "./components/Common/layout";
export { default as RealmSelector } from "./components/Common/RealmSelector";
export { default as DebouncedSearchBox } from "./components/Common/DebouncedSearchBox";
export {
  CustomThemeProvider as SharedThemeProvider,
  useTheme as useSharedTheme,
} from "./components/Common/contexts/ThemeContext";
export {
  UserProvider as SharedUserProvider,
  useUser as useSharedUser,
} from "./components/Common/contexts/UserContext";
export {
  ConfigProvider as SharedConfigProvider,
  useConfig as useSharedConfig,
} from "./components/Common/contexts/ConfigContext";

// Config exports
export * from "./config/Config";
export {
  CLIENT_LOGO2_BASE64,
  CLIENT_LOGO_BASE64,
  TB_LOGO_REPORT_BASE64,
} from "./config/constant";
export { getBackendAPI, getBackendAPIDemo } from "./config/getBackendAPI";

// Context exports
export { RealmProvider, useRealm } from "./context/RealmContext";

// errorHandler exports
export { errorMessages } from "./errorHandler/messages/errorMessages";
export { successMessages } from "./errorHandler/messages/successMessages";
export { warningMessages } from "./errorHandler/messages/warningMessages";
export { handler } from "./errorHandler/handler";
export { ERROR_TYPES } from "./errorHandler/types/errorTypes";
export { SUCCESS_TYPES } from "./errorHandler/types/successTypes";
export { WARNING_TYPES } from "./errorHandler/types/warningTypes";
export { validateEmail } from "./errorHandler/validators/emailValidator";
export { validateMobileNumber } from "./errorHandler/validators/mobileValidator";
export { validateNumber } from "./errorHandler/validators/numberValidator";
export { passwordValidator } from "./errorHandler/validators/passwordValidator";
export { validateText } from "./errorHandler/validators/textValidator";
export { default as ErrorDisplay } from "./components/fallbacks/ErrorDisplay";

// helper functions exports
export {
  get,
  post,
  put,
  del,
  patch,
  downloadFile,
  uploadFile,
  silentRequest,
  requestWithTimeout,
  cancelAllRequests,
  getQueueStatus,
  checkBackendHealth,
  getNetworkStatus,
  showSuccessToast,
  showErrorToast,
  showInfoToast,
  showWarningToast,
} from "./helper/apiInterceptor";
export { default as api } from "./helper/apiInterceptor";
export { handleOfflineCSVDownload } from "./helper/downloadCsv";
export { default as handleCSVDownload } from "./helper/downloadCsv";
export { default as fetchSwitchGroups } from "./helper/fetchSwitchGroups";
export { fetchUserRoles } from "./helper/fetchUserRoles";
export { getCombinedResult } from "./helper/getResultCode";
export { getRowsData } from "./helper/getRowsData";
export { getToken } from "./helper/getToken";
export { formatDate } from "./helper/modifyDate";
export { findOptionsToAssignRole } from "./helper/roleHelper";
export {
  swalModal,
  successModal,
  errorModal,
  confirmModal,
  infoModal,
  loadingModal,
  inputModal,
  selectModal,
  closeModal,
} from "./helper/swalModal";
export { getLocalTheme, setLocalTheme } from "./helper/themeHelper";

// services exports
export {
  fetchRequisitions,
  disabledHours,
  disabledMinutes,
  getInterfaceDataChatLabel,
  getInterfaceDataChatYAxisLabel,
  generateReport,
  CapitalizeFirstLetter,
  removeHTMLTags,
  convertCsvContent,
  generateRandomAlphanumericPart,
  generateUniqueRandomString,
  convertImageToDataURL,
  convertToUppercase,
  checkPrivilege,
  logoutApp,
  validatePassword,
  generateCaptcha,
  logout,
  getImageExtension,
  encrypt_Password,
} from "./services/commonServices";

// Pages exports
export { NAC_API } from "./pages/NAC/common/api";
export { default as LinearIndeterminate } from "./pages/progressBar/ProgressBar";

// config.js exports
export { fetchConfig, parseConfiguration } from "./config";
export {
  isAiSocProductName,
  readStoredUserProfile,
  collectProfileProductKeys,
  collectModuleProductKeys,
  userProfileHasAiSoc,
  userProfileHasOnlyAiSoc,
  getCyberSioLandingPath,
  getCyberSioLandingPathFromProfile,
} from "./utils/aiSocAccess";

// export resusable components
export { default as LinearAccordion } from "./components/Common/LinearAccordion";
export { default as Body } from "./components/reusables/accordian/Body";
export { default as AccordionHeader } from "./components/reusables/accordian/Header";
export { default as BreadCrumb } from "./components/reusables/breadcrumbs/BreadCrumb";
export { default as CustomDialog } from "./components/reusables/dialog/CustomDialog";
export { default as DetailsDrawer } from "./components/reusables/drawer/DetailsDrawer";
export { default as FileUploadComponent } from "./components/reusables/form/FileUpload";
export { default as FormGroupContainer } from "./components/reusables/form/FormGroup";
export { default as OverlayModal } from "./components/reusables/modal/OverlayModal";
export { default as PasswordComponent } from "./components/reusables/password/PasswordComponent";
export { default as PreHeader } from "./components/reusables/Table/PreHeader";
// export { default as Table } from "./components/reusables/Table/Table"
export { default as FormInput } from "./components/Common/FormInput";
export { default as Modal } from "./components/Common/Modal";
export { default as FormTextarea } from "./components/Common/FormTextarea";
export { default as FormSelect } from "./components/Common/FormSelect";
export { default as FormRadio } from "./components/Common/FormRadio";
export { default as FormMultiSelect } from "./components/Common/FormMultiSelect";
export { MultiSelectWithApiSearch } from './components/Common/FormMultiSelect'
export { default as FormDateTime } from "./components/Common/FormDateTime";
export {
  CustomTextField,
  CustomMultipleSelectionField,
} from "./components/reusables/CustomInputs";
export { default as Loader } from "./components/fallbacks/Loader";
export {
  default as LoadingSpinner,
  SkeletonLoader,
  CardSkeleton,
  PageSkeleton,
} from "./components/Common/LoadingSpinner";
export { default as Table } from "./components/table/Table";
export { default as DataTable } from "./components/Common/DataTable";
export { default as RemarksCell } from "./components/Common/RemarksCell";
export { pickAccessRemarks } from "./utils/pickAccessRemarks";
export { default as BarChartComp } from "./components/charts/BarChartComp";
export { default as StackedBarChart } from "./components/charts/StackedBarChart";
export { default as AreaChartComp } from "./components/charts/AreaChartComp";
export { default as PiChartComp } from "./components/charts/PiChartComp";
export { default as DoughnutChart } from "./components/charts/DoughnutChart";
export { default as RotatedBarChart } from "./components/charts/RotatedBarChart";
export { default as LineChartComp } from "./components/charts/LineChartComp";
export { default as BubbleChartComp } from "./components/charts/BubbleChartComp";
export { default as Card } from "./components/Common/Card";
export { default as StatusBadge } from "./components/Common/StatusBadge";
export { default as DateRangeFilter } from "./components/Common/DateRangeFilter";
export { default as ConfirmDialog } from "./components/Common/ConfirmDialog";
export { default as SearchInput } from "./components/search/SearchInput";
export { default as SearchByTime } from "./components/search/SearchByTime";
export { default as SearchBar } from "./components/search/SearchBar";
export { default as SearchableFieldSelect } from "./components/Common/SearchableFieldSelect";
export { default as NotFound } from "./components/reusables/NotFound";
export { default as DetailsContent } from "./components/reusables/drawer/DetailsContent";
export { default as InfoPopover } from "./components/reusables/InfoPopover";
export { useFetchData } from "./hooks/useFetchData";
export { default as Footer } from "./components/Common/Footer";
export { default as KeyValuePairsInput } from './components/Common/KeyValuePairsInput'
export { HorizontalBarRow } from "./components/charts/HorizontalBarRow";
export { RingComp } from "./components/charts/RingComp";
export { StatTile } from "./components/charts/StatTile";
