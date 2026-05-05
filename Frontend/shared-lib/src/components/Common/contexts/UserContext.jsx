import React, { createContext, useContext, useState, useEffect } from "react";
import axios from "axios";
import {
  pamUserLogin,
  userLogin,
  userSignup,
  userROPC,
  ssoLogout,
} from "../../../api/users/usersApi";
import Swal from "sweetalert2";
import { TOAST_ERROR_CONFIG } from "../../../config/Config";
import { fetchConfig } from "../../../config";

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
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem("access_token") &&
    !!localStorage.getItem("user_info")
  );
  const [isAdmin, setIsAdmin] = useState(
    localStorage.getItem("isAdmin") === "true" || false
  );
  const [user_info, setUserInfo] = useState(
    JSON.parse(localStorage.getItem("user_info"))
  );

  useEffect(() => {
    const enablePam = async () => {
      const res = await fetchConfig()
      const arr = JSON.parse(res?.Configuration)
      const isPamEnabled = arr.some(item => item.pam === '1');
      localStorage.setItem("isPam", isPamEnabled)
      setEnabled(isPamEnabled)
    }
    enablePam()
  }, [])

  console.log("isPamEnabled____________________", enabled)

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // Check if user is already authenticated from localStorage
        if (isAuthenticated && user_info) {
          setUser(user_info);
        } else {
          // logout();
        }
      } catch (error) {
        console.error("Authentication check failed:", error);
        // logout();
      } finally {
        setLoading(false);
      }
    };
    checkAuth();
  }, [isAuthenticated, user_info]);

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

  const redirectUser = async () => {
    try {
      const configData = await fetchConfiguration();
      const configList = configData?.Configuration;

      // Safety check
      if (!Array.isArray(configList)) {
        window.location.href = "/login";
        return;
      }

      for (const item of configList) {

        // ---------- SIEM ----------
        if (item.siem) {
          const { syslog, dashboard, comprehensive } = item.siem;

          if (
            syslog === "1" ||
            dashboard === "1" ||
            comprehensive === "1"
          ) {
            window.location.href = "/siem";
            return;
          }
        }

        // ---------- VA ----------
        if (item.va === "1") {
          window.location.href = "/va";
          return;
        }

        // ---------- PATCH ----------
        if (item.patch === "1") {
          window.location.href = "/patch";
          return;
        }

        // ---------- NAC ----------
        if (item.nac === "1") {
          window.location.href = "/nac";
          return;
        }

        // ---------- IAM ----------
        if (item.iam === "1") {
          window.location.href = "/iam";
          return;
        }

        // ---------- UEBA ----------
        if (item.ueba === "1") {
          window.location.href = "/ueba";
          return;
        }

        // ---------- PAM ----------
        if (item.pam === "1") {
          window.location.href = "/pam";
          return;
        }

        // ---------- SOAR ----------
        if (item.soar === "1") {
          window.location.href = "/soar";
          return;
        }

        // // ---------- LOGS ----------
        // if (item.logs === "1") {
        //   window.location.href = "/logs";
        //   return;
        // }

        // // ---------- TACACS ----------
        // if (item.tacacs === "1") {
        //   window.location.href = "/tacacs";
        //   return;
        // }
      }

      // If nothing is enabled
      window.location.href = "/login";

    } catch (error) {
      console.error("Redirect failed:", error);
      window.location.href = "/login";
    }
  };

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
    totpCode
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
      if (totpCode)
      {
        res=  enabled ? await pamUserLogin({ username: login, password,totpCode },localIP) : await userLogin({ username: login, password });
      }
      else {
        res = enabled ? await pamUserLogin({ username: login, password },localIP) : await userLogin({ username: login, password });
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

        // --- STATE UPDATES ---
        setUser(pamUser);
        setUserInfo(pamUser);
        setIsAuthenticated(true);
        setIsAdmin(true);
      
        // --- REDIRECT ---
        window.location.href = "/pam";
        return; // stop further execution
      
      }

  
      if (!data?.user) throw new Error("User details unavailable");

      // --- TOKEN STORAGE ---
      localStorage.setItem("access_token", data.token);
      localStorage.setItem("pam_token", data.tbpamToken);
      localStorage.setItem("refresh_token", data.refreshToken);
      localStorage.setItem("isAdmin", data.user.roles?.includes("admin"));
      localStorage.setItem("user_info", JSON.stringify(data.user));

      // --- STATE UPDATES ---
      setError(null);
      setIsLoading(false);
      setIsAuthenticated(true);
      setIsAdmin(data.user.roles?.includes("admin"));
      setUserInfo(data.user);
      setUser(data.user);

      // --- ROLE-BASED REDIRECT ---
      // redirectUserByRole(data.user.roles);
      // console.log("redirect user", redirectUser());

      // redirectUser();

    } catch (error) {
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
          localStorage.setItem("pam_token", data?.tbpamToken || "");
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
          setUser(data?.user);

          // Role-based redirection
          if (data?.user?.roles?.includes("tbpamadmin")) {
            window.location.href = "/pam";
          } else if (data?.user?.roles?.includes("tbpamauditer")) {
            window.location.href = "/pam/session-list";
          } else if (data?.user?.roles?.includes("tbpamuser")) {
            window.location.href = "/pam/workbench";
          } else {
            window.location.href = "/siem/dashboard";
          }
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
    const configuration = await fetchConfiguration()

    try {
      // 🔹 PAM logout flow (KEEP THIS)
      if (enabled) {
        const token = localStorage.getItem("access_token")

        await axios.delete(
          `${configuration?.BACKEND_URL}/v1/tbpam/logout`,
          {
            headers: {
              access_token: token,
            },
          }
        )
      } else {
        // 🔹 Existing SSO flow (unchanged logic)
        const keycloakRefreshToken =
          localStorage.getItem("keycloakRefreshToken")

        if (keycloakRefreshToken) {
          await axios.post(
            `${configuration?.BACKEND_URL}/api/auth/sso/tbiam/logout`,
            { refreshToken: keycloakRefreshToken },
            { headers: { "Content-Type": "application/json" } }
          )
        }
      }
    } catch (error) {
      console.error("Logout API failed:", error)
      // ❗ Intentionally ignored → local logout must still happen
    } finally {
      // 🔥 ALWAYS clear local state (for 204 or any response)
      localStorage.removeItem("access_token")
      localStorage.removeItem("refresh_token")
      localStorage.removeItem("BACKEND_URL")
      localStorage.removeItem("PAM_LUNA_URL")
      localStorage.removeItem("pam_token")
      localStorage.removeItem("isAdmin")
      localStorage.removeItem("user_info")
      localStorage.removeItem("board")
      localStorage.removeItem("keycloakAccessToken")
      localStorage.removeItem("keycloakRefreshToken")

      // Clear session storage (e.g. userSystemPermissions in PAM)
      sessionStorage.clear()

      setIsAuthenticated(false)
      setIsAdmin(false)
      setUserInfo(null)
      setUser(null)

      // 🔁 Redirect user
      history?.push("/login")
    }
  }


  const logout = () => {
    signOut();
  };

  return (
    <UserContext.Provider
      value={{
        user,
        loading,
        isAuthenticated,
        isAdmin,
        user_info,
        // pamLogin,
        login,
        loginROPC,
        logout,
        signUp,
        signOut,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
