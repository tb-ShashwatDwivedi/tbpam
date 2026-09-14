import React, { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";

// pages
import Login from "./pages/login/Login";
import Signup from "./pages/login/Signup";
import AuthCallback from "./pages/login/AuthCallback";

// context
import {
  useSharedUser,
  fetchConfig,
  completeTbiamSso,
  persistTbiamLoginResponse,
  redirectByTbiamRoles,
  getCyberSioLandingPathFromProfile,
  readStoredUserProfile,
} from "@tb/cybersio-platform-shared";

export default function App() {
  const { isAuthenticated, loading: authLoading } = useSharedUser();
  const [redirectPath, setRedirectPath] = useState(null);
  const [ssoHandshake, setSsoHandshake] = useState(() =>
    new URLSearchParams(window.location.search).get("sso_pending") ? "pending" : "idle"
  );

  // Finish TB IAM browser SSO: backend redirects here with ?sso_pending=…
  useEffect(() => {
    if (ssoHandshake !== "pending") return undefined;
    let cancelled = false;
    (async () => {
      try {
        const pending = new URLSearchParams(window.location.search).get(
          "sso_pending"
        );
        if (!pending) {
          if (!cancelled) setSsoHandshake("idle");
          return;
        }
        const configuration = await fetchConfig();
        localStorage.setItem("BACKEND_URL", configuration?.BACKEND_URL || "");
        localStorage.setItem(
          "PAM_LUNA_URL",
          configuration?.TB_PAM_LUNA_URL || ""
        );
        if (configuration?.IAM_POST_LOGIN_REDIRECT) {
          localStorage.setItem(
            "IAM_POST_LOGIN_REDIRECT",
            configuration.IAM_POST_LOGIN_REDIRECT
          );
        }
        if (configuration?.SSO_OAUTH_REDIRECT_URI || configuration?.IAM_REDIRECT_URI) {
          localStorage.setItem(
            "SSO_OAUTH_REDIRECT_URI",
            configuration.SSO_OAUTH_REDIRECT_URI ||
            configuration.IAM_REDIRECT_URI ||
            ""
          );
        }
        const res = await completeTbiamSso(pending);
        persistTbiamLoginResponse(res.data);
        window.location.href = getCyberSioLandingPathFromProfile(
          readStoredUserProfile(),
        );
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("TB IAM SSO complete failed:", e);
        if (!cancelled) {
          setSsoHandshake("error");
          window.location.replace(
            `${window.location.origin}/login?sso_error=1`
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ssoHandshake]);

  useEffect(() => {
    if (ssoHandshake === "pending" || authLoading) return;

    if (!isAuthenticated) {
      setRedirectPath("/login");
      return;
    }

    setRedirectPath(
      getCyberSioLandingPathFromProfile(readStoredUserProfile()),
    );
  }, [isAuthenticated, ssoHandshake, authLoading]);

  if (ssoHandshake === "pending" || authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-100">
        <div className="text-center space-y-3">
          <div className="inline-block h-10 w-10 border-2 border-slate-500 border-t-blue-400 rounded-full animate-spin" />
          <p className="text-sm">Completing sign-in…</p>
          <p className="text-xs text-slate-400">Please wait while we verify your session.</p>
        </div>
      </div>
    );
  }

  if (redirectPath === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-100">
        <div className="text-center space-y-3">
          <div className="inline-block h-10 w-10 border-2 border-slate-500 border-t-blue-400 rounded-full animate-spin" />
          <p className="text-sm">Loading CyberSIO…</p>
          <p className="text-xs text-slate-400">Preparing your workspace.</p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Default route redirect */}
        <Route path="/" element={<Navigate to={redirectPath} replace />} />

        {/* SSO CALLBACK ROUTE */}
        <Route path="/auth/callback" element={<AuthCallback />} />

        {/* Login route */}
        <Route
          path="/login"
          element={
            isAuthenticated ? (
              <Navigate to={redirectPath} replace />
            ) : (
              <Login />
            )
          }
        />

        {/* Signup route */}
        <Route
          path="/signup"
          element={
            isAuthenticated ? (
              <Navigate to={redirectPath} replace />
            ) : (
              <Signup />
            )
          }
        />

        {/* Catch-all redirect to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
