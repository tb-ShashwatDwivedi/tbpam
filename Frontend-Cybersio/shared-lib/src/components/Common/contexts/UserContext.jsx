// import React, { createContext, useContext, useState, useEffect } from "react";
// import axios from "axios";
// import {
//   pamUserLogin,
//   userLogin,
//   userSignup,
//   userROPC,
//   getCurrentUser,
// } from "../../../api/users/usersApi";
// import {
//   getTbiamLogoutUrl,
//   redirectByTbiamRoles,
// } from "../../../api/users/tbiamSsoApi";
// import { resolveSsoBackendUrl } from "../../../api/users/authIntegration";
// import Swal from "sweetalert2";
// import { TOAST_ERROR_CONFIG } from "../../../config/Config";
// import { fetchConfig } from "../../../config";
// import {
//   beginSessionHydration,
//   endSessionHydration,
// } from "../../../helper/sessionHydrationGate";
// import SessionHydrationOverlay from "./SessionHydrationOverlay";
// import { useIdleSessionTimeout } from "../../../hooks/useIdleSessionTimeout";

// const UserContext = createContext();

// export const useUser = () => {
//   const context = useContext(UserContext);
//   if (!context) {
//     throw new Error("useUser must be used within a UserProvider");
//   }
//   return context;
// };

// export const UserProvider = ({ children }) => {
//   const [enabled, setEnabled] = useState(false)
//   const [user, setUser] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [licenseAlerts, setLicenseAlerts] = useState([])
//   const [siemEps, setSiemEps] = useState(null)
//   const [isAuthenticated, setIsAuthenticated] = useState(
//     !!localStorage.getItem("access_token")
//   );
//   const [isAdmin, setIsAdmin] = useState(false);
//   const [user_info, setUserInfo] = useState(null);
//   const [userProfile, setUserProfile] = useState(null);

//   const applyAuthSession = (data) => {
//     const userData = data?.user;
//     if (!userData) return false;

//     const adminFlag = Array.isArray(userData.roles) && userData.roles.includes("admin");

//     if (data.token) localStorage.setItem("access_token", data.token);
//     if (data.refreshToken) localStorage.setItem("refresh_token", data.refreshToken);
//     if (data.tbpamresponse?.authToken) {
//       localStorage.setItem("pam_token", data.tbpamresponse.authToken);
//     } else if (data.tbpamToken) {
//       localStorage.setItem("pam_token", data.tbpamToken);
//     }
//     localStorage.setItem("isAdmin", String(!!adminFlag));

//     setUser(userData);
//     setUserInfo(userData);
//     setUserProfile(data.rbacCatalogExternalUserProfile ?? null);
//     setIsAuthenticated(true);
//     setIsAdmin(!!adminFlag);
//     return true;
//   };

//   const clearInMemoryAuthState = () => {
//     setIsAuthenticated(false);
//     setIsAdmin(false);
//     setUserInfo(null);
//     setUserProfile(null);
//     setUser(null);
//     setSiemEps(null);
//   };

//   const clearPersistedAuthState = () => {
//     const authKeys = [
//       "access_token",
//       "userJWT",
//       "refresh_token",
//       "pam_token",
//       "BACKEND_URL",
//       "PAM_LUNA_URL",
//       "isAdmin",
//       "user_info",
//       "user_profile",
//       "board",
//       "keycloakAccessToken",
//       "keycloakRefreshToken",
//       "keycloak_id_token",
//     ];
//     try {
//       authKeys.forEach((key) => localStorage.removeItem(key));
//     } catch (_) { }
//     try {
//       authKeys.forEach((key) => sessionStorage.removeItem(key));
//     } catch (_) { }
//   };

//   useEffect(() => {
//     const enablePam = async () => {
//       const res = await fetchConfig()
//       const arr = JSON.parse(res?.Configuration)
//       console.log('arr', arr);
//       const isPamEnabled = arr.some(item => item.pam === '1');
//       localStorage.setItem("isPam", isPamEnabled)
//       setEnabled(isPamEnabled)
//     }
//     enablePam()
//   }, [])

//   console.log("isPamEnabled____________________", enabled)

//   // useEffect(() => {
//   //   const checkAuth = async () => {
//   //     try {
//   //       const hasToken = !!localStorage.getItem("access_token");
//   //       const storedUserInfo = localStorage.getItem("user_info");
//   //       const hasUserInfo = !!storedUserInfo;

//   //       if (hasToken && hasUserInfo) {
//   //         const parsed = JSON.parse(storedUserInfo);
//   //         setUser(parsed);
//   //         setUserInfo(parsed);
//   //         setIsAuthenticated(true);
//   //       } else if (hasToken) {
//   //         // Token exists but no user info – inconsistent; clear session (calls API once)
//   //         // logout();
//   //       }
//   //       // If no token: already logged out, do not call logout() again (avoids multiple api/auth/logout)
//   //     } catch (error) {
//   //       console.error("Authentication check failed:", error);
//   //       if (localStorage.getItem("access_token")) // logout();
//   //     } finally {
//   //       setLoading(false);
//   //     }
//   //   };
//   //   checkAuth();
//   // }, []);


//   useEffect(() => {
//     const hydrateSessionFromToken = async () => {
//       const token = localStorage.getItem("access_token");
//       if (!token) {
//         setLoading(false);
//         return;
//       }

//       beginSessionHydration();
//       try {
//         const res = await getCurrentUser(token);
//         if (res.status === 200 && res.data?.user) {
//           applyAuthSession(res.data);
//         } else {
//           clearPersistedAuthState();
//           clearInMemoryAuthState();
//         }
//       } catch (error) {
//         console.error("Failed to hydrate session from current-user:", error);
//         clearPersistedAuthState();
//         clearInMemoryAuthState();
//       } finally {
//         endSessionHydration();
//         setLoading(false);
//       }
//     };

//     hydrateSessionFromToken();
//   }, []);

//   useEffect(() => {
//     const onForcedLogout = () => {
//       clearPersistedAuthState();
//       clearInMemoryAuthState();
//       if (window.location.pathname !== "/login") {
//         window.location.assign("/login");
//       }
//     };
//     window.addEventListener("tb:force-logout", onForcedLogout);
//     return () => {
//       window.removeEventListener("tb:force-logout", onForcedLogout);
//     };
//   }, []);

//   const fetchConfiguration = async () => {
//     try {
//       const configData = await fetchConfig();
//       return configData;
//     } catch (error) {
//       console.error("Failed to load config", error);
//       return {}; // Return an empty object if configuration fails
//     }
//   };

//   // const redirectUserByRole = (roles = []) => {
//   //   const role = roles.find(Boolean); // pick first matched role

//   //   switch (true) {
//   //     // --- IAM ROLES ---
//   //     case roles.includes("tbiam-admin"):
//   //     case roles.includes("tbiam-read-only-user"):
//   //     case roles.includes("tbiam-user"):
//   //       window.location.href = "/iam";
//   //       break;

//   //     // --- VA ROLES ---
//   //     case roles.includes("tbva-admin"):
//   //     case roles.includes("tbva-read-only-user"):
//   //     case roles.includes("tbva-user"):
//   //       window.location.href = "/va";
//   //       break;

//   //     // --- PAM ROLES ---
//   //     case roles.includes("tbpamadmin"):
//   //       window.location.href = "/pam";
//   //       break;

//   //     case roles.includes("tbpamauditer"):
//   //       window.location.href = "/pam/session-list";
//   //       break;

//   //     case roles.includes("tbpamuser"):
//   //       window.location.href = "/pam/workbench";
//   //       break;

//   //     // --- DEFAULT ---
//   //     default:
//   //       window.location.href = "/siem";
//   //       break;
//   //   }
//   // };



//   // PAM LOGIN
//   // const pamLogin = async (
//   //   login,
//   //   password,
//   //   setIsLoading,
//   //   setError,
//   //   captchaValue,
//   //   inputCaptcha
//   // ) => {
//   //   setError(false);
//   //   setIsLoading(true);

//   //   // CAPTCHA CHECK
//   //   if (captchaValue !== inputCaptcha) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title: "Enter correct captcha value",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   if (!login || !password) {
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   try {
//   //     const res = await pamUserLogin({ username: login, password });

//   //     // Only proceed if authToken exists
//   //     if (!res?.data?.authToken) {
//   //       throw new Error("Auth token not found");
//   //     }

//   //     // Replicate old userInfo structure so app doesn’t break
//   //     const pamUser = {
//   //       user_id: "pam-user",
//   //       user_name: login,
//   //       user_email: `${login}@pam.local`,
//   //       user_active_status: true,
//   //       groups: [],
//   //       roles: ["tbpamadmin"],   // hardcoded role
//   //       iam_roles: []
//   //     };

//   //     // ---- LocalStorage (same pattern as normal login) ----
//   //     localStorage.setItem("access_token", res.data.authToken);
//   //     localStorage.setItem("pam_token", res.data.authToken);
//   //     localStorage.setItem("refresh_token", "");
//   //     localStorage.setItem("user_info", JSON.stringify(pamUser));
//   //     localStorage.setItem("userRole", "tbpamadmin");
//   //     localStorage.setItem("isAdmin", true);
//   //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

//   //     // ---- State updates (same pattern as login) ----
//   //     setError(null);
//   //     setIsLoading(false);
//   //     setIsAuthenticated(true);
//   //     setIsAdmin(true);
//   //     setUserInfo(pamUser);
//   //     setUser(pamUser);

//   //     // ---- Redirect ----
//   //     window.location.replace("/pam");
//   //   } catch (error) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title:
//   //         error?.response?.data?.error?.message ||
//   //         "Something went wrong! Please try again.",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });

//   //     setError(true);
//   //     setIsLoading(false);
//   //   }
//   // };

//   // PAM LOGIN
//   // const pamLogin = async (
//   //   login,
//   //   password,
//   //   setIsLoading,
//   //   setError,
//   //   captchaValue,
//   //   inputCaptcha
//   // ) => {
//   //   setError(false);
//   //   setIsLoading(true);

//   //   // CAPTCHA CHECK
//   //   if (captchaValue !== inputCaptcha) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title: "Enter correct captcha value",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   if (!login || !password) {
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   try {
//   //     const res = await pamUserLogin({ username: login, password });

//   //     // Only proceed if authToken exists
//   //     if (!res?.data?.authToken) {
//   //       throw new Error("Auth token not found");
//   //     }

//   //     // Replicate old userInfo structure so app doesn’t break
//   //     const pamUser = {
//   //       user_id: "pam-user",
//   //       user_name: login,
//   //       user_email: `${login}@pam.local`,
//   //       user_active_status: true,
//   //       groups: [],
//   //       roles: ["tbpamadmin"],   // hardcoded role
//   //       iam_roles: []
//   //     };

//   //     // ---- LocalStorage (same pattern as normal login) ----
//   //     localStorage.setItem("access_token", res.data.authToken);
//   //     localStorage.setItem("pam_token", res.data.authToken);
//   //     localStorage.setItem("refresh_token", "");
//   //     localStorage.setItem("user_info", JSON.stringify(pamUser));
//   //     localStorage.setItem("userRole", "tbpamadmin");
//   //     localStorage.setItem("isAdmin", true);
//   //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

//   //     // ---- State updates (same pattern as login) ----
//   //     setError(null);
//   //     setIsLoading(false);
//   //     setIsAuthenticated(true);
//   //     setIsAdmin(true);
//   //     setUserInfo(pamUser);
//   //     setUser(pamUser);

//   //     // ---- Redirect ----
//   //     window.location.replace("/pam");
//   //   } catch (error) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title:
//   //         error?.response?.data?.error?.message ||
//   //         "Something went wrong! Please try again.",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });

//   //     setError(true);
//   //     setIsLoading(false);
//   //   }
//   // };


//   const login = async (
//     login,
//     password,
//     history,
//     setIsLoading,
//     setError,
//     captchaValue,
//     inputCaptcha,
//     localIP,
//     setErrorMessage,
//     totpCode,
//     useLdap
//   ) => {
//     setError(false);
//     setIsLoading(true);

//     // --- CAPTCHA CHECK ---
//     if (captchaValue !== inputCaptcha) {
//       Swal.fire({
//         ...TOAST_ERROR_CONFIG,
//         icon: "error",
//         title: "Enter correct captcha value",
//         iconColor: "#ef4444",
//         color: "#1f2937",
//       });
//       setError(true);
//       setIsLoading(false);
//       return;
//     }

//     if (!login || !password) {
//       setIsAuthenticated(false);
//       setError(true);
//       setIsLoading(false);
//       return;
//     }
//     let res;
//     try {
//       const loginPayload = {
//         username: login,
//         password,
//         ...(useLdap ? { useLdap: true } : {}),
//       };
//       if (totpCode) {
//         res = enabled
//           ? await pamUserLogin({ username: login, password, totpCode }, localIP)
//           : await userLogin(loginPayload);
//       } else {
//         res = enabled
//           ? await pamUserLogin({ username: login, password }, localIP)
//           : await userLogin(loginPayload);
//       }
//       setErrorMessage(res);
//       if ((!enabled && res.status !== 200) || (enabled && !res.data.authToken)) {
//         const error = new Error("Login failed");
//         error.response = res; // 🔥 keep backend response
//         throw error;
//       }

//       const { data } = res;

//       if (enabled) {
//         // --- PAM LOGIN ---
//         if (!data?.authToken) throw new Error("Auth token not found");

//         const pamUser = {
//           username: data.username,
//           roles: [],
//           iam_roles: ["tbpamadmin"], // so this condition becomes true
//         };


//         localStorage.setItem("access_token", data.authToken);
//         localStorage.setItem("isAdmin", "true");
//         // localStorage.setItem("user_role", "tbpamadmin");

//         setUser(pamUser);
//         setUserInfo(pamUser);
//         setUserProfile(null);
//         setIsAuthenticated(true);
//         setIsAdmin(true);

//         // --- REDIRECT ---
//         window.location.href = "/pam";
//         return; // stop further execution

//       }


//       if (!data?.user) throw new Error("User details unavailable");

//       localStorage.setItem("access_token", data.token);
//       localStorage.setItem("pam_token", data?.tbpamresponse?.authToken);
//       localStorage.setItem("refresh_token", data.refreshToken);

//       applyAuthSession(data);

//       setError(null);
//       setIsLoading(false);

//       // redirectByTbiamRoles(data.user);

//     } catch (error) {
//       const errData = error?.response?.data?.data;

//       // 🔥 Let UI handle TOTP modal
//       if (
//         errData?.translatableMessage?.key ===
//         "TOTP.INFO_ENROLL_REQUIRED"
//       ) {
//         setIsLoading(false)
//         throw error;
//       }
//       Swal.fire({
//         ...TOAST_ERROR_CONFIG,
//         icon: "error",
//         title:
//           error?.response?.data?.error?.message ||
//           error?.response?.data?.message ||
//           error?.response?.data?.data?.message ||
//           "Something went wrong!",
//       });

//       setError(true);
//       setIsLoading(false);

//       throw error;
//     }
//   };

//   const loginROPC = async (
//     username,
//     password,
//     history,
//     setIsLoading,
//     setError
//   ) => {
//     setError(false);
//     setIsLoading(true);

//     if (!!username && !!password) {
//       try {
//         const res = await userROPC({
//           username: username,
//           password: password,
//         });

//         const { data } = res;
//         if (res.status === 200) {
//           if (!data.user) {
//             throw new Error("user details unavailable");
//           }
//           // Store all tokens from ROPC response
//           localStorage.setItem("access_token", data?.token);
//           localStorage.setItem("pam_token", data?.tbpamresponse?.authToken || "");
//           localStorage.setItem("refresh_token", data?.refreshToken);
//           localStorage.setItem(
//             "keycloakAccessToken",
//             data?.keycloakAccessToken || ""
//           );
//           localStorage.setItem(
//             "keycloakRefreshToken",
//             data?.keycloakRefreshToken || ""
//           );
//           applyAuthSession(data);

//           setError(null);
//           setIsLoading(false);

//           // redirectByTbiamRoles(data?.user);
//         }

//         if (data.code === -1) {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: data.message,
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//           setError(true);
//           setIsLoading(false);
//           return;
//         }
//       } catch (error) {
//         const statusCode = error?.response?.status;
//         localStorage.removeItem("BACKEND_URL");
//         localStorage.removeItem("PAM_LUNA_URL");

//         if (statusCode == 401) {
//           console.log("ROPC 401 error");
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: "Invalid username or password",
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//         } else if (statusCode == 400) {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: "Invalid request. Please check your credentials.",
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//         } else {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: error.message || "ROPC login failed",
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//         }
//         setError(true);
//         setIsLoading(false);
//       }
//     } else {
//       setIsAuthenticated(false);
//       setError(true);
//       setIsLoading(false);
//     }
//   };

//   const signUp = async (data, history) => {
//     if (data) {
//       try {
//         const res = await userSignup(data);
//         if (res.status === 201) {
//           const { data } = res;
//           localStorage.setItem("access_token", data?.token);
//           applyAuthSession(data);
//           window.location.href = "/siem";
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "success",
//             title: res.data.message,
//             iconColor: "#10b981",
//             color: "#1f2937",
//           });
//         } else {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "warning",
//             title: res.data.message,
//             iconColor: "#f59e0b",
//             color: "#1f2937",
//           });
//         }
//       } catch (res) {
//         Swal.fire({
//           ...TOAST_ERROR_CONFIG,
//           icon: "error",
//           title: res,
//           iconColor: "#ef4444",
//           color: "#1f2937",
//         });
//       }
//     } else {
//       Swal.fire({
//         ...TOAST_ERROR_CONFIG,
//         icon: "error",
//         title: "Something went wrong",
//         iconColor: "#ef4444",
//         color: "#1f2937",
//       });
//     }
//   };

//   const signOut = async (history) => {
//     const userId = user?.user_id ?? user_info?.user_id ?? null;
//     const configuration = await fetchConfiguration();

//     const keycloakRefreshToken = localStorage.getItem("keycloakRefreshToken");
//     const idTokenHint = localStorage.getItem("keycloak_id_token");
//     const postLogoutRedirect = `${window.location.origin}/login`;

//     const ssoBase =
//       resolveSsoBackendUrl(configuration) || configuration?.BACKEND_URL;

//     const accessToken = localStorage.getItem("access_token");
//     const tbiamRealm = localStorage.getItem("tbiam_realm");

//     if (ssoBase && (keycloakRefreshToken || idTokenHint)) {
//       try {
//         await axios.post(
//           `${ssoBase}/api/auth/sso/tbiam/logout`,
//           {
//             refreshToken: keycloakRefreshToken || undefined,
//             idTokenHint: idTokenHint || undefined,
//             realm: tbiamRealm || undefined,
//           },
//           {
//             headers: accessToken
//               ? { Authorization: `Bearer ${accessToken}` }
//               : {},
//             timeout: 8000,
//           }
//         );
//       } catch (error) {
//         console.error("SSO logout (revoke) failed:", error);
//       }
//     }

//     if (userId) {
//       try {
//         await axios.post(
//           `${configuration?.BACKEND_URL}/v1/tbnac/create_user_activity`,
//           {
//             user_id: userId,
//             event_type: "logout",
//           },
//           {
//             timeout: 8000,
//           }
//         );
//       } catch (error) {
//         console.error("Error logging user activity:", error);
//       }
//     }

//     try {
//       await axios.post(
//         `${configuration?.BACKEND_URL}/api/auth/logout`,
//         {},
//         {
//           headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
//           timeout: 8000,
//         }
//       );
//     } catch (error) {
//       console.error("api/auth/logout failed:", error);
//     }

//     let oidcLogoutUrl = null;
//     if (idTokenHint && ssoBase) {
//       try {
//         oidcLogoutUrl = await getTbiamLogoutUrl(
//           postLogoutRedirect,
//           idTokenHint,
//           tbiamRealm || undefined
//         );
//       } catch (error) {
//         console.error("TB IAM logout-url failed:", error);
//       }
//     }

//     clearPersistedAuthState();
//     clearInMemoryAuthState();

//     if (oidcLogoutUrl) {
//       window.location.href = oidcLogoutUrl;
//       return;
//     }

//     if (history?.push) {
//       history.push("/login");
//       return;
//     }
//     window.location.assign("/login");
//   };

//   const logout = async (history) => {
//     await signOut(history);
//   };

//   useIdleSessionTimeout({
//     enabled: isAuthenticated && !loading,
//     onIdleLogout: () => signOut(null),
//   });

//   return (
//     <UserContext.Provider
//       value={{
//         user,
//         loading,
//         isAuthenticated,
//         isAdmin,
//         user_info,
//         licenseAlerts,
//         userProfile,
//         setLicenseAlerts,
//         siemEps,
//         setSiemEps,
//         login,
//         loginROPC,
//         logout,
//         signUp,
//         signOut,
//         setUserProfile
//       }}
//     >
//       {loading && <SessionHydrationOverlay />}
//       {!loading && children}
//     </UserContext.Provider>
//   );
// };
import React, { createContext, useContext, useState, useEffect } from "react";
import axios from "axios";
import {
  pamUserLogin,
  userLogin,
  userSignup,
  userROPC,
} from "../../../api/users/usersApi";
import {
  getTbiamLogoutUrl,
  redirectByTbiamRoles,
} from "../../../api/users/tbiamSsoApi";
import { resolveSsoBackendUrl } from "../../../api/users/authIntegration";
import Swal from "sweetalert2";
import { TOAST_ERROR_CONFIG } from "../../../config/Config";
import { fetchConfig, parseConfiguration } from "../../../config";
import { useIdleSessionTimeout } from "../../../hooks/useIdleSessionTimeout";
import { resolvePamTokenFromLogin } from "../../../helper/pamLoginToken";

const UserContext = createContext();

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};

export const UserProvider = ({ children }) => {
  const [enabled, setEnabled] = useState(false)
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [licenseAlerts, setLicenseAlerts] = useState([])
  const [siemEps, setSiemEps] = useState(null)
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem("access_token") &&
    !!localStorage.getItem("user_info")
  );
  const [isAdmin, setIsAdmin] = useState(
    localStorage.getItem("isAdmin") === "true" || false
  );
  const [user_info, setUserInfo] = useState(() => {
    try {
      const raw = localStorage.getItem("user_info");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [userMappedProfile, setUserMappedProfile] = useState(() => {
    try {
      const raw = localStorage.getItem("mapped_profile");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [userProfile, setUserProfile] = useState(() => {
    try {
      const raw = localStorage.getItem("user_profile");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const clearInMemoryAuthState = () => {
    setIsAuthenticated(false);
    setIsAdmin(false);
    setUserInfo(null);
    setUserProfile(null);
    setUserMappedProfile(null);
    setUser(null);
    setSiemEps(null);
  };

  const clearPersistedAuthState = () => {
    const authKeys = [
      "access_token",
      "userJWT",
      "refresh_token",
      "pam_token",
      "BACKEND_URL",
      "PAM_LUNA_URL",
      "isAdmin",
      "mapped_profile",
      "user_info",
      "user_profile",
      "board",
      "keycloakAccessToken",
      "keycloakRefreshToken",
      "keycloak_id_token",
    ];
    try {
      authKeys.forEach((key) => localStorage.removeItem(key));
    } catch (_) { }
    try {
      sessionStorage.clear();
    } catch (_) { }
  };

  useEffect(() => {
    const enablePam = async () => {
      try {
        const res = await fetchConfig();
        const arr = parseConfiguration(res, []);
        const isPamEnabled = Array.isArray(arr) && arr.some((item) => {
          item.pam === '1'

        }
        );
        localStorage.setItem('isPam', isPamEnabled);
        setEnabled(isPamEnabled);
      } catch (error) {
        console.error('Failed to load PAM configuration:', error);
        localStorage.setItem('isPam', false);
        setEnabled(false);
      }
    };
    enablePam();
  }, []);


  // useEffect(() => {
  //   const checkAuth = async () => {
  //     try {
  //       const hasToken = !!localStorage.getItem("access_token");
  //       const storedUserInfo = localStorage.getItem("user_info");
  //       const hasUserInfo = !!storedUserInfo;

  //       if (hasToken && hasUserInfo) {
  //         const parsed = JSON.parse(storedUserInfo);
  //         setUser(parsed);
  //         setUserInfo(parsed);
  //         setIsAuthenticated(true);
  //       } else if (hasToken) {
  //         // Token exists but no user info – inconsistent; clear session (calls API once)
  //         // logout();
  //       }
  //       // If no token: already logged out, do not call logout() again (avoids multiple api/auth/logout)
  //     } catch (error) {
  //       console.error("Authentication check failed:", error);
  //       if (localStorage.getItem("access_token")) // logout();
  //     } finally {
  //       setLoading(false);
  //     }
  //   };
  //   checkAuth();
  // }, []);


  useEffect(() => {
    const checkAuth = async () => {
      try {
        const hasToken = localStorage.getItem("access_token");
        const storedUserInfo = localStorage.getItem("user_info");
        const storedUserProfileRaw = localStorage.getItem('user_profile');
        const storedUserProfile = storedUserProfileRaw
          ? JSON.parse(storedUserProfileRaw)
          : null;
        const hasUserInfo = !!storedUserInfo;

        if (hasToken && hasUserInfo) {
          const parsed = JSON.parse(storedUserInfo);
          setUser(parsed);
          setUserInfo(parsed);
          setIsAuthenticated(true);
          setUserProfile(storedUserProfile)
        } else if (hasToken) {
          const ssoPending = new URLSearchParams(window.location.search).get(
            "sso_pending"
          );
          if (ssoPending) {
            // Browser SSO handshake is finishing; tokens/user_info are applied in App.js
            return;
          }
          // Token exists but no user info – inconsistent; clear session (calls API once)
          logout();
        }
        // If no token: already logged out, do not call logout() again (avoids multiple api/auth/logout)
      } catch (error) {
        console.error("Authentication check failed:", error);

        // Invalid JSON or corrupted storage
        localStorage.clear();
        sessionStorage.clear();

        clearInMemoryAuthState();
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  useEffect(() => {
    const onForcedLogout = () => {
      clearPersistedAuthState();
      clearInMemoryAuthState();
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    };
    window.addEventListener("tb:force-logout", onForcedLogout);
    return () => {
      window.removeEventListener("tb:force-logout", onForcedLogout);
    };
  }, []);

  const fetchConfiguration = async () => {
    try {
      const configData = await fetchConfig();
      return configData;
    } catch (error) {
      console.error("Failed to load config", error);
      return {}; // Return an empty object if configuration fails
    }
  };

  // const redirectUserByRole = (roles = []) => {
  //   const role = roles.find(Boolean); // pick first matched role

  //   switch (true) {
  //     // --- IAM ROLES ---
  //     case roles.includes("tbiam-admin"):
  //     case roles.includes("tbiam-read-only-user"):
  //     case roles.includes("tbiam-user"):
  //       window.location.href = "/iam";
  //       break;

  //     // --- VA ROLES ---
  //     case roles.includes("tbva-admin"):
  //     case roles.includes("tbva-read-only-user"):
  //     case roles.includes("tbva-user"):
  //       window.location.href = "/va";
  //       break;

  //     // --- PAM ROLES ---
  //     case roles.includes("tbpamadmin"):
  //       window.location.href = "/pam";
  //       break;

  //     case roles.includes("tbpamauditer"):
  //       window.location.href = "/pam/session-list";
  //       break;

  //     case roles.includes("tbpamuser"):
  //       window.location.href = "/pam/workbench";
  //       break;

  //     // --- DEFAULT ---
  //     default:
  //       window.location.href = "/siem";
  //       break;
  //   }
  // };



  // PAM LOGIN
  // const pamLogin = async (
  //   login,
  //   password,
  //   setIsLoading,
  //   setError,
  //   captchaValue,
  //   inputCaptcha
  // ) => {
  //   setError(false);
  //   setIsLoading(true);

  //   // CAPTCHA CHECK
  //   if (captchaValue !== inputCaptcha) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title: "Enter correct captcha value",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   if (!login || !password) {
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   try {
  //     const res = await pamUserLogin({ username: login, password });

  //     // Only proceed if authToken exists
  //     if (!res?.data?.authToken) {
  //       throw new Error("Auth token not found");
  //     }

  //     // Replicate old userInfo structure so app doesn’t break
  //     const pamUser = {
  //       user_id: "pam-user",
  //       user_name: login,
  //       user_email: `${login}@pam.local`,
  //       user_active_status: true,
  //       groups: [],
  //       roles: ["tbpamadmin"],   // hardcoded role
  //       iam_roles: []
  //     };

  //     // ---- LocalStorage (same pattern as normal login) ----
  //     localStorage.setItem("access_token", res.data.authToken);
  //     localStorage.setItem("pam_token", res.data.authToken);
  //     localStorage.setItem("refresh_token", "");
  //     localStorage.setItem("user_info", JSON.stringify(pamUser));
  //     localStorage.setItem("userRole", "tbpamadmin");
  //     localStorage.setItem("isAdmin", true);
  //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

  //     // ---- State updates (same pattern as login) ----
  //     setError(null);
  //     setIsLoading(false);
  //     setIsAuthenticated(true);
  //     setIsAdmin(true);
  //     setUserInfo(pamUser);
  //     setUser(pamUser);

  //     // ---- Redirect ----
  //     window.location.replace("/pam");
  //   } catch (error) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title:
  //         error?.response?.data?.error?.message ||
  //         "Something went wrong! Please try again.",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });

  //     setError(true);
  //     setIsLoading(false);
  //   }
  // };

  // PAM LOGIN
  // const pamLogin = async (
  //   login,
  //   password,
  //   setIsLoading,
  //   setError,
  //   captchaValue,
  //   inputCaptcha
  // ) => {
  //   setError(false);
  //   setIsLoading(true);

  //   // CAPTCHA CHECK
  //   if (captchaValue !== inputCaptcha) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title: "Enter correct captcha value",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   if (!login || !password) {
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   try {
  //     const res = await pamUserLogin({ username: login, password });

  //     // Only proceed if authToken exists
  //     if (!res?.data?.authToken) {
  //       throw new Error("Auth token not found");
  //     }

  //     // Replicate old userInfo structure so app doesn’t break
  //     const pamUser = {
  //       user_id: "pam-user",
  //       user_name: login,
  //       user_email: `${login}@pam.local`,
  //       user_active_status: true,
  //       groups: [],
  //       roles: ["tbpamadmin"],   // hardcoded role
  //       iam_roles: []
  //     };

  //     // ---- LocalStorage (same pattern as normal login) ----
  //     localStorage.setItem("access_token", res.data.authToken);
  //     localStorage.setItem("pam_token", res.data.authToken);
  //     localStorage.setItem("refresh_token", "");
  //     localStorage.setItem("user_info", JSON.stringify(pamUser));
  //     localStorage.setItem("userRole", "tbpamadmin");
  //     localStorage.setItem("isAdmin", true);
  //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

  //     // ---- State updates (same pattern as login) ----
  //     setError(null);
  //     setIsLoading(false);
  //     setIsAuthenticated(true);
  //     setIsAdmin(true);
  //     setUserInfo(pamUser);
  //     setUser(pamUser);

  //     // ---- Redirect ----
  //     window.location.replace("/pam");
  //   } catch (error) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title:
  //         error?.response?.data?.error?.message ||
  //         "Something went wrong! Please try again.",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });

  //     setError(true);
  //     setIsLoading(false);
  //   }
  // };


  const applyCyberSioLoginSession = (data) => {
    if (!data?.user) {
      throw new Error('User details unavailable');
    }

    localStorage.setItem('access_token', data.token);
    localStorage.setItem('pam_token', resolvePamTokenFromLogin(data));
    localStorage.setItem('refresh_token', data.refreshToken);
    localStorage.setItem('isAdmin', data.user.roles?.includes('admin'));
    localStorage.setItem('user_info', JSON.stringify(data.user));
    localStorage.setItem(
      'user_profile',
      JSON.stringify(data.rbacCatalogExternalUserProfile || null)
    );
    localStorage.setItem(
      'mapped_profile',
      JSON.stringify(data.user_profiles ?? null)
    );

    setIsAuthenticated(true);
    setIsAdmin(data.user.roles?.includes('admin'));
    setUserInfo(data.user);
    setUserProfile(data.rbacCatalogExternalUserProfile ?? null);
    setUser(data.user);
    setUserMappedProfile(data.user_profiles ?? null);
  };

  const login = async (
    login,
    password,
    history,
    setIsLoading,
    setError,
    captchaValue,
    inputCaptcha,
    localIP,
    setErrorMessage,
    totpCode,
    useLdap,
    ldapProviderId
  ) => {
    setError(false);
    setIsLoading(true);

    // --- CAPTCHA CHECK ---
    if (captchaValue !== inputCaptcha) {
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: "Enter correct captcha value",
        iconColor: "#ef4444",
        color: "#1f2937",
      });
      setError(true);
      setIsLoading(false);
      return;
    }

    if (!login || !password) {
      setIsAuthenticated(false);
      setError(true);
      setIsLoading(false);
      return;
    }
    let res;
    try {
      const loginPayload = {
        username: login,
        password,
        ...(useLdap ? { useLdap: true, ldapProviderId } : {}),
      };
      if (totpCode) {
        res = enabled ? await pamUserLogin({ username: login, password, totpCode }, localIP) : await userLogin(loginPayload);
      }
      else {
        res = enabled ? await pamUserLogin({ username: login, password }, localIP) : await userLogin(loginPayload);
      }
      setErrorMessage(res);
      if ((!enabled && res.status !== 200) || (enabled && !res.data.authToken)) {
        const error = new Error("Login failed");
        error.response = res; // 🔥 keep backend response
        throw error;
      }

      const { data } = res;

      if (enabled) {
        // --- PAM LOGIN ---
        if (!data?.authToken) throw new Error("Auth token not found");

        const pamUser = {
          username: data.username,
          roles: [],
          iam_roles: ["tbpamadmin"], // so this condition becomes true
        };


        localStorage.setItem("access_token", data.authToken);
        localStorage.setItem("user_info", JSON.stringify(pamUser));
        localStorage.setItem("isAdmin", true);
        localStorage.setItem("user_role", "tbpamadmin");
        localStorage.setItem("mapped_profile", JSON.stringify(null));

        // --- STATE UPDATES ---
        setUser(pamUser);
        setUserInfo(pamUser);
        setIsAuthenticated(true);
        setIsAdmin(true);

        // --- REDIRECT ---
        window.location.href = "/pam";
        return; // stop further execution

      }


      if (!data?.user) {
        if (data?.mfaEnrollmentRequired || data?.mfaRequired) {
          const mfaErr = new Error('MFA_REQUIRED');
          mfaErr.mfa = data;
          setIsLoading(false);
          throw mfaErr;
        }
        throw new Error('User details unavailable');
      }

      // --- TOKEN STORAGE ---
      applyCyberSioLoginSession(data);
      setIsLoading(false);

      // redirectByTbiamRoles(data.user);

    } catch (error) {
      if (error?.message === 'MFA_REQUIRED' && error?.mfa) {
        setIsLoading(false);
        throw error;
      }
      const errData = error?.response?.data?.data;

      // 🔥 Let UI handle TOTP modal
      if (
        errData?.translatableMessage?.key ===
        "TOTP.INFO_ENROLL_REQUIRED"
      ) {
        setIsLoading(false)
        throw error;
      }
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title:
          error?.response?.data?.error?.message ||
          error?.response?.data?.message ||
          error?.response?.data?.data?.message ||
          "Something went wrong!",
      });

      setError(true);
      setIsLoading(false);

      throw error;
    }
  };

  const loginROPC = async (
    username,
    password,
    history,
    setIsLoading,
    setError
  ) => {
    setError(false);
    setIsLoading(true);

    if (!!username && !!password) {
      try {
        const res = await userROPC({
          username: username,
          password: password,
        });

        const { data } = res;
        if (res.status === 200) {
          if (!data.user) {
            throw new Error("user details unavailable");
          }
          // Store all tokens from ROPC response
          localStorage.setItem("access_token", data?.token);
          localStorage.setItem("pam_token", resolvePamTokenFromLogin(data));
          localStorage.setItem("refresh_token", data?.refreshToken);
          localStorage.setItem(
            "keycloakAccessToken",
            data?.keycloakAccessToken || ""
          );
          localStorage.setItem(
            "keycloakRefreshToken",
            data?.keycloakRefreshToken || ""
          );
          localStorage.setItem("isAdmin", data?.user?.roles?.includes("admin"));
          localStorage.setItem("user_info", JSON.stringify(data?.user));
          // localStorage.setItem("board", data?.board);

          setError(null);
          setIsLoading(false);

          // Update state
          setIsAuthenticated(true);
          setIsAdmin(data?.user?.roles?.includes("admin"));
          setUserInfo(data?.user);
          setUserProfile(data.rbacCatalogExternalUserProfile)
          setUser(data?.user);

          // redirectByTbiamRoles(data?.user);
        }

        if (data.code === -1) {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: data.message,
            iconColor: "#ef4444",
            color: "#1f2937",
          });
          setError(true);
          setIsLoading(false);
          return;
        }
      } catch (error) {
        const statusCode = error?.response?.status;
        localStorage.removeItem("BACKEND_URL");
        localStorage.removeItem("PAM_LUNA_URL");

        if (statusCode == 401) {
          console.log("ROPC 401 error");
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: "Invalid username or password",
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        } else if (statusCode == 400) {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: "Invalid request. Please check your credentials.",
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        } else {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: error.message || "ROPC login failed",
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        }
        setError(true);
        setIsLoading(false);
      }
    } else {
      setIsAuthenticated(false);
      setError(true);
      setIsLoading(false);
    }
  };

  const signUp = async (data, history) => {
    if (data) {
      try {
        const res = await userSignup(data);
        if (res.status === 201) {
          const { data } = res;
          localStorage.setItem("access_token", data?.token);
          localStorage.setItem("isAdmin", data?.user?.roles?.includes("admin"));
          localStorage.setItem("user_info", JSON.stringify(data?.user));
          setIsAuthenticated(true);
          setIsAdmin(data?.user?.roles?.includes("admin"));
          setUserInfo(data?.user);
          setUser(data?.user);
          window.location.href = "/siem";
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "success",
            title: res.data.message,
            iconColor: "#10b981",
            color: "#1f2937",
          });
        } else {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "warning",
            title: res.data.message,
            iconColor: "#f59e0b",
            color: "#1f2937",
          });
        }
      } catch (res) {
        Swal.fire({
          ...TOAST_ERROR_CONFIG,
          icon: "error",
          title: res,
          iconColor: "#ef4444",
          color: "#1f2937",
        });
      }
    } else {
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: "Something went wrong",
        iconColor: "#ef4444",
        color: "#1f2937",
      });
    }
  };

  const signOut = async (history) => {
    let userInfo = null;
    try {
      userInfo = JSON.parse(localStorage.getItem("user_info") || "null");
    } catch {
      userInfo = null;
    }
    const userId = userInfo ? userInfo?.user_details?.user_id : null;
    const configuration = await fetchConfiguration();

    const keycloakRefreshToken = localStorage.getItem("keycloakRefreshToken");
    const idTokenHint = localStorage.getItem("keycloak_id_token");
    const postLogoutRedirect =
      configuration?.SSO_POST_LOGOUT_REDIRECT_URI ||
      `${window.location.origin}/login`;

    const ssoBase =
      resolveSsoBackendUrl(configuration) || configuration?.BACKEND_URL;

    if (keycloakRefreshToken && ssoBase) {
      try {
        await axios.post(
          `${ssoBase}/api/auth/sso/tbiam/logout`,
          { refreshToken: keycloakRefreshToken },
          {
            headers: { access_token: token },
            timeout: 8000,
          }
        );
      } catch (error) {
        console.error("SSO logout (revoke) failed:", error);
      }
    }

    if (userId) {
      try {
        await axios.post(
          `${configuration?.BACKEND_URL}/v1/tbnac/create_user_activity`,
          {
            user_id: userId,
            event_type: "logout",
          },
          {
            timeout: 8000,
          }
        );
      } catch (error) {
        console.error("Error logging user activity:", error);
      }
    }

    try {
      const accessToken = localStorage.getItem("access_token");
      await axios.post(
        `${configuration?.BACKEND_URL}/api/auth/logout`,
        {},
        {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          timeout: 8000,
        }
      );
      const pamToken = localStorage.getItem("pam_token");
      if (pamToken) {
        await axios.delete(
          `${configuration?.BACKEND_URL}/v1/tbpam/logout`,
          {
            headers: { access_token: `${pamToken}` },
          }
        );
      }
    } catch (error) {
      console.error("api/auth/logout failed:", error);
    }

    let oidcLogoutUrl = null;
    if (idTokenHint && ssoBase) {
      try {
        oidcLogoutUrl = await getTbiamLogoutUrl(postLogoutRedirect, idTokenHint);
      } catch (error) {
        console.error("TB IAM logout-url failed:", error);
      }
    }

    clearPersistedAuthState();
    clearInMemoryAuthState();

    if (oidcLogoutUrl) {
      window.location.href = oidcLogoutUrl;
      return;
    }

    if (history?.push) {
      history.push("/login");
      return;
    }
    window.location.assign("/login");
  };

  const logout = async (history) => {
    await signOut(history);
  };

  useIdleSessionTimeout({
    enabled: isAuthenticated && !loading,
    onIdleLogout: () => signOut(null),
  });

  return (
    <UserContext.Provider
      value={{
        user,
        loading,
        isAuthenticated,
        isAdmin,
        user_info,
        licenseAlerts,
        userProfile,
        setLicenseAlerts,
        siemEps,
        setSiemEps,
        login,
        loginROPC,
        logout,
        signUp,
        signOut,
        setUserProfile,
        userMappedProfile,
        setUserMappedProfile,
        applyCyberSioLoginSession,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};